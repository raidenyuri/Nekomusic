# NekoMusic

Windows 11 için Türkçe arayüzlü, yerel müzik dosyalarını çalan masaüstü uygulaması.

## Amaç

NekoMusic, kullanıcıların bilgisayarlarındaki MP3 dosyalarını basit ve hızlı bir arayüzle çalmasını sağlayan yerel bir masaüstü uygulamasıdır. Geliştirme Vibe Code Web ve GLM ile, derleme ve sürümleme GitHub Actions ile yapılır.

## Mevcut Durum

**Stage 3 (oynatma motoru altyapısı) tamamlandı. Kullanıcıya açık dosya erişimi ve uçtan uca MP3 çalma henüz yok.**

- Arayüz kabuğu (Stage 2) kullanım hazır: üst başlık çubuğu, "Şimdi Çalınan" ve "Çalma Kuyruğu" panelleri.
- Renderer tarafında framework-bağımsız bir playback engine var (`src/renderer/src/playback/engine.ts`): idle/loading/ready/playing/paused/ended/error durumları, load/play/pause/togglePlay/seek/setVolume/setMuted/destroy. Engine, her `load` çağrısında per-track bir HTMLAudioElement adapter'ı oluşturur (adapter fabrikası modeli) ve aynı anda yalnızca tek bir aktif adapter tutar; track değişiminde eski adapter duraklatılır ve media kaynağı bırakılır. Engine, fake adapter ile birim testlerle doğrulandı; gerçek MP3 kod çözme ve ses çıkışı henüz doğrulanmadı (dosya erişimi eklenince laptop kabul testine ait).
- Uygulamada henüz track kaynağı olmadığı için arayüz dürüst boş durumunu gösterir ve kontroller disabled'dır; demo şarkı veya sahte çalıyor görünümü yok.

## Teknolojiler

- **Electron** — masaüstü kabuğu
- **React** — arayüz (renderer)
- **TypeScript** (strict mod) — tüm katmanlar
- **electron-vite** — main, preload ve renderer derlemesi
- **Vite** — renderer geliştirme sunucusu
- **Vitest** — birim/smoke testleri
- **ESLint** — kod kalitesi
- **GitHub Actions** — sürekli entegrasyon
- **npm** — paket yönetimi (package-lock.json commit edilir)

## Geliştirme Komutları

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Geliştirme modunda uygulamayı başlatır |
| `npm run build` | main, preload ve renderer çıktılarını derler (`out/`) |
| `npm run typecheck` | TypeScript tip kontrolü yapar |
| `npm run lint` | ESLint kontrolü yapar |
| `npm run test` | Vitest testlerini çalıştırır |
| `npm run test:runtime` | Playwright ile gerçek Electron runtime smoke testini çalıştırır |
| `npm run check` | lint + typecheck + test + build'i sırayla çalıştırır |

Node sürümü `.nvmrc` dosyasında tanımlıdır (v22 LTS).

## Mimari

Proje, Electron'un üç süreç katmanına ayrılır:

```
src/
├── main/       # Electron main süreci: pencere yönetimi, güvenlik politikaları
├── preload/    # contextBridge ile renderer'a güvenli, minimal API köprüsü
└── renderer/   # React arayüzü (Vite ile derlenir)
    └── src/playback/  # Oynatma motoru: engine, HTML audio adapter, React hook
```

- **main**: Pencere oluşturma ve uygulama yaşam döngüsü. Güvenlik varsayılanları: `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity` açık. Yeni pencere açma ve uygulama dışına navigasyon varsayılan olarak engellenir. Production içeriği için `index.html` içinde bir Content Security Policy tanımlıdır.
- **preload**: Şu an yalnızca minimal bir sürüm bilgisi expose eder; dosya sistemi veya kabuk komutu erişimi yoktur. İleride dosya seçici ve medya API'leri buradan güvenli şekilde eklenecektir.
- **renderer**: React bileşenleri. Yalnızca preload üzerinden expose edilen API'ye erişebilir.

## CI

`.github/workflows/ci.yml`, her pull request'te ve `main` branch'ine yapılan push'larda çalışır:

- **check (ubuntu-latest):** `.nvmrc` dosyasındaki Node sürümüyle `npm ci`, lint, typecheck, test ve build adımlarını sırayla çalıştırır.
- **runtime-smoke (windows-latest):** build sonrası `npm run test:runtime` ile gerçek Electron uygulamasını başlatır, arayüz kabuğunu, preload API'sini, 1280×720 ve 1024×768 çözünürlüklerinde yatay taşma olmadığını doğrular ve ekran görüntülerini `nekomusic-stage2-screenshots` adlı artifact olarak yükler.

Windows portable exe derlemesi Stage 6'da eklenecektir.

## Dokümantasyon

- [docs/mvp.md](docs/mvp.md) — ürün kapsamı ve tasarım referansı
- [docs/project-rules.md](docs/project-rules.md) — geliştirme kuralları
