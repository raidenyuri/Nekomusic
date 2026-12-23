# NekoMusic

Windows 11 için Türkçe arayüzlü, yerel müzik dosyalarını çalan masaüstü uygulaması.

## Amaç

NekoMusic, kullanıcıların bilgisayarlarındaki MP3 dosyalarını basit ve hızlı bir arayüzle çalmasını sağlayan yerel bir masaüstü uygulamasıdır. Geliştirme Vibe Code Web ve GLM ile, derleme ve sürümleme GitHub Actions ile yapılır.

## Mevcut Durum

**Yalnızca Stage 1 proje iskeleti tamamlandı. MP3 oynatma henüz uygulanmadı.**

Uygulama bu aşamada yalnızca "NekoMusic" ve "Stage 1: Proje iskeleti hazır" yazan bir smoke screen gösterir.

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

`.github/workflows/ci.yml`, her pull request'te ve `main` branch'ine yapılan push'larda çalışır. `.nvmrc` dosyasındaki Node sürümüyle `npm ci`, lint, typecheck, test ve build adımlarını sırayla çalıştırır. Windows portable exe derlemesi Stage 6'da eklenecektir.

## Dokümantasyon

- [docs/mvp.md](docs/mvp.md) — ürün kapsamı ve tasarım referansı
- [docs/project-rules.md](docs/project-rules.md) — geliştirme kuralları
