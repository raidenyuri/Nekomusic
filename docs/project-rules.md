# Proje Kuralları

## Geliştirme Süreci

- Her stage için tek odaklı bir PR açılır; bir PR'a birden fazla stage'in kapsamı eklenmez.
- `main` branch'ine doğrudan push yapılmaz; tüm değişiklikler PR üzerinden gider.
- Force push yapılmaz.

## Kalite

- Çalışmayan kontrol veya tamamlanmış gibi görünen sahte özellik eklenmez.
- Her özellik için test ve kabul kriteri tanımlanır.
- CI'daki hiçbir adım görmezden gelinmez; workflow her zaman başarılı görünecek şekilde değiştirilmez.

## Güvenlik

- Electron güvenlik varsayılanları zayıflatılmaz:
  - `nodeIntegration: false`
  - `contextIsolation: true`
  - `sandbox: true`
  - `webSecurity` kapatılmaz
  - Uzak URL'den uygulama kodu yüklenmez
  - Yeni pencere açma ve uygulama dışına navigasyon varsayılan olarak engellenir
  - Production için uygun Content Security Policy korunur
- Preload yalnızca minimal, ihtiyaç tabanlı API expose eder.

## Bağımlılıklar

- Bağımlılık ve Node sürümleri kontrolsüzce ("latest" ile) yükseltilmez.
- `package.json` içindeki sürümler sabittir ve `package-lock.json` commit edilir.
- Node sürümü `.nvmrc` dosyasında tanımlıdır ve CI aynı sürümü kullanır.

## Sürüm Yayınlama

- Release, tag veya Windows exe yayınlama yalnızca ayrı ve açık bir istek (prompt) ile yapılır.
- Hiçbir aşamada otomatik olarak release/tag oluşturulmaz.
