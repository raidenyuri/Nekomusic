param(
  [string]$OutputDir = 'release-unsigned',
  [string]$ExpectedVersion = ''
)

$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($ExpectedVersion)) {
  $package = Get-Content -Path 'package.json' -Raw | ConvertFrom-Json
  $ExpectedVersion = [string]$package.version
}
if ($ExpectedVersion -notmatch '^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$') {
  throw 'Sürüm X.Y.Z biçiminde olmalıdır.'
}

$setups = @(Get-ChildItem -Path $OutputDir -Filter '*-setup.exe' -File)
if ($setups.Count -ne 1) {
  throw "Tam olarak bir setup exe bekleniyordu; bulunan: $($setups.Count)"
}
$setup = $setups[0]
if ($setup.Length -lt 25MB) {
  throw "Setup exe beklenenden küçük: $($setup.Length) bayt"
}

function Assert-NotSigned([string]$Path, [string]$Label) {
  if (-not (Test-Path -Path $Path -PathType Leaf)) {
    throw "$Label bulunamadı: $Path"
  }
  $signature = Get-AuthenticodeSignature -FilePath $Path
  if ($signature.Status -ne 'NotSigned' -or $null -ne $signature.SignerCertificate) {
    throw "$Label beklenen imzasız durumda değil: $($signature.Status)"
  }
}

Assert-NotSigned -Path $setup.FullName -Label 'Setup exe'
$innerExe = Join-Path $OutputDir 'win-unpacked/NekoMusic.exe'
Assert-NotSigned -Path $innerExe -Label 'Uygulama exe'

$appUpdatePath = Join-Path $OutputDir 'win-unpacked/resources/app-update.yml'
if (-not (Test-Path -Path $appUpdatePath -PathType Leaf)) {
  throw 'app-update.yml üretilmedi; otomatik güncelleme aktif olamaz.'
}
$appUpdate = Get-Content -Path $appUpdatePath -Raw
$requiredPatterns = @(
  '(?m)^provider:\s*github\s*$',
  '(?m)^owner:\s*raidenyuri\s*$',
  '(?m)^repo:\s*Nekomusic\s*$',
  '(?m)^verifyUpdateCodeSignature:\s*false\s*$'
)
foreach ($pattern in $requiredPatterns) {
  $valueMatches = [regex]::Matches($appUpdate, $pattern)
  if ($valueMatches.Count -ne 1) {
    throw "app-update.yml gerekli tek değeri içermiyor: $pattern"
  }
}
foreach ($key in @('provider', 'owner', 'repo', 'verifyUpdateCodeSignature')) {
  $keyLines = [regex]::Matches($appUpdate, "(?m)^${key}:.*$")
  if ($keyLines.Count -ne 1) {
    throw "app-update.yml içinde top-level $key anahtarı tam olarak bir kez olmalı."
  }
}
if ([regex]::IsMatch($appUpdate, '(?m)^publisherName:')) {
  throw 'İmzasız app-update.yml içinde publisherName bulunamaz.'
}

$latestPath = Join-Path $OutputDir 'latest.yml'
if (-not (Test-Path -Path $latestPath -PathType Leaf)) {
  throw 'latest.yml üretilmedi.'
}
$latest = Get-Content -Path $latestPath -Raw
if (-not [regex]::IsMatch($latest, [regex]::Escape($setup.Name))) {
  throw 'latest.yml setup exe dosyasını içermiyor.'
}
$setupPathPattern = '(?m)^path:\s*' + [regex]::Escape($setup.Name) + '\s*$'
if ($latest -notmatch $setupPathPattern) {
  throw 'latest.yml top-level path değeri setup exe ile eşleşmiyor.'
}
if ($latest -notmatch 'sha512:\s*\S+') {
  throw 'latest.yml SHA-512 değerini içermiyor.'
}
$versionPattern = '(?m)^version:\s*' + [regex]::Escape($ExpectedVersion) + '\s*$'
if ($latest -notmatch $versionPattern) {
  throw "latest.yml sürümü $ExpectedVersion ile eşleşmiyor."
}

$hash = (Get-FileHash -Algorithm SHA256 -Path $setup.FullName).Hash.ToLowerInvariant()
$checksumPath = "$($setup.FullName).sha256"
"$hash  $($setup.Name)" | Set-Content -Path $checksumPath -Encoding ascii

if ($env:GITHUB_OUTPUT) {
  "setup_path=$($setup.FullName)" | Add-Content -Path $env:GITHUB_OUTPUT
  "setup_name=$($setup.Name)" | Add-Content -Path $env:GITHUB_OUTPUT
  "sha256=$hash" | Add-Content -Path $env:GITHUB_OUTPUT
}
if ($env:GITHUB_STEP_SUMMARY) {
  @(
    '## İMZASIZ NekoMusic paketi',
    '',
    '- Setup ve uygulama exe: **NotSigned**',
    '- app-update.yml: GitHub provider, tek `verifyUpdateCodeSignature: false`, publisherName yok',
    "- latest.yml: $ExpectedVersion, setup dosyası ve SHA-512 doğrulandı",
    "- Setup: $($setup.Name)",
    "- SHA-256: $hash",
    '',
    '> Authenticode yayıncı doğrulaması kapalıdır. SHA-256 bütünlük kontrolü kimlik doğrulaması yerine geçmez.'
  ) | Add-Content -Path $env:GITHUB_STEP_SUMMARY
}
