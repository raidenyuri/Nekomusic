# NekoMusic

Windows 11 için Türkçe arayüzlü, yerel müzik dosyalarını çalan masaüstü uygulaması.

## Amaç

NekoMusic, kullanıcıların bilgisayarlarındaki MP3 dosyalarını basit ve hızlı bir arayüzle çalmasını sağlayan yerel bir masaüstü uygulamasıdır. Geliştirme Vibe Code Web ve GLM ile, derleme ve sürümleme GitHub Actions ile yapılır.

## Mevcut Durum

**Stage 2 (arayüz kabuğu) tamamlandı. MP3 oynatma ve dosya erişimi henüz uygulanmadı.**

Uygulama bu aşamada koyu antrasit zeminli, mor vurgulu görsel arayüz kabuğunu gösterir: üst başlık çubuğu, solda "Şimdi Çalınan" paneli, sağda "Çalma Kuyruğu" paneli. Oynatma, dosya/klasör açma, tema ve arama gibi tüm kontroller henüz uygulanmadıkları için `disabled` durumdadır.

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
