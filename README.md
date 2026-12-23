# NekoMusic

Windows 11 için Türkçe arayüzlü, yerel müzik dosyalarını çalan masaüstü uygulaması.

## Amaç

NekoMusic, kullanıcıların bilgisayarlarındaki MP3 dosyalarını basit ve hızlı bir arayüzle çalmasını sağlayan yerel bir masaüstü uygulamasıdır. Geliştirme Vibe Work ve Vibe Code ile, derleme ve sürümleme GitHub Actions ile yapılır.

## Mevcut Durum

**Stage 4 (dosya erişimi ve çalma kuyruğu) tamamlandı: MP3 dosya/klasör seçme, sürükle-bırak, kuyruk (arama, sıralama, çıkarma), önceki/sonraki ve parça bitince otomatik geçiş çalışır durumda.**

**Favoriler eklendi: kuyruk satırından veya Şimdi Çalınan panelinden favori ekleme/çıkarma, Favoriler filtresi ve uygulama yeniden yüklendiğinde içerik kimliğiyle kalıcı favori durumu çalışır.**

**Çalma listeleri eklendi: liste oluşturma, yeniden adlandırma, onaylı silme, içerik kimliğiyle şarkı ekleme/çıkarma ve ayrı liste filtresi çalışır.**

**Dinleme istatistikleri eklendi: gerçek playback olaylarından şarkı bazında çalma sayısı, dinleme süresi ve son çalma zamanı ölçülür ve yerel olarak korunur.**

- Dosya ve klasör seçimi native Electron dialog ile main process'te yapılır. Main, seçim başına allowlist'li bir kayıt tutar; renderer yalnızca `selectionId + fileId` çifti ile **seçilmiş** dosyaların byte'larını dosya bazlı okuyabilir; keyfi path ile okuma yapılamaz. Klasör taraması recursive, deterministic sıralı ve symlink takipsizdir.
- Sürükle-bırak dosya ve klasör destekler; renderer web dosya API'si (webkitGetAsEntry + File.arrayBuffer) ile okur, IPC gerektirmez.
- Favoriler `nekomusic.favorites.v1` yerel depolama anahtarında tutulur. Kalıcı şarkı kimliği dosya yolundan değil, byte içeriğinin SHA-256 hash'inden üretilir; aynı içerik dialog veya sürükle-bırak ile eklense de aynı favoriyi kullanır ve dosya yolu renderer'a sızmaz.
- Favoriler filtresi yalnızca görünür satırları değiştirir; kuyruğu, current track'i veya oynatma sırasını değiştirmez. Şarkı kuyruktan çıkarılsa favori kaydı silinmez.
- Çalma listeleri `nekomusic.playlists.v1` yerel depolama anahtarında tutulur. Liste adları, opak SHA-256 şarkı kimlikleri, başlıklar ve zamanlar saklanır; dosya yolu veya ham ses byte'ları yazılmaz. Aynı içerik bir listeye iki kez eklenemez.
- Liste seçimi filtreyi otomatik açmaz; satırlardaki liste düğmesiyle şarkı ekleme/çıkarma yapılır. Ayrı filtre yalnızca görünür satırları değiştirir. Favori ve liste filtreleri birbirini kapatır, arama her ikisiyle birlikte çalışır. Şarkının kuyruktan çıkarılması liste üyeliğini silmez.
- Dinleme istatistikleri `nekomusic.statistics.v1` anahtarında opak SHA-256 içerik kimliği, başlık, çalma sayısı, milisaniye ve son çalma zamanı olarak saklanır; dosya yolu veya ham ses verisi yazılmaz. Süre yalnızca ardışık `playing` durumlarındaki gerçek `currentTime` ilerlemesinden ölçülür. Duraklatma sayılmaz, büyük seek sıçramaları eklenmez, pause/resume yeni çalma sayılmaz, ended sonrası tekrar çalma sayılır.
- İstatistik yazmaları 5 saniyeye seyreltilir; oynatma başlangıcı, segment sonu, `pagehide` ve unmount sırasında son kayıt yazılır. Şimdi Çalınan panelindeki açılır bölüm toplamları ve şarkı bazında kayıtları gösterir.
- **Kuyruk henüz kalıcı değildir.** Uygulama yeniden başlatıldığında favori, çalma listesi ve dinleme istatistikleri korunur; şarkıları listeleyip çalmak için dosyaların tekrar eklenmesi gerekir. Arayüz bu sınırı ilgili boş durumlarda açıkça gösterir.
- Medya kaynağı Blob/object URL'dir (`src/renderer/src/queue/object-urls.ts` registry). Her URL bir kuyruk girdisine aittir; girdi kuyruktan çıktığında (current ise önce engine `clear()` ile ayrıştırılarak) tam olarak bir kez revoke edilir; unmount'ta önce engine temizlenir sonra tüm URL'ler revoke edilir.
- Preload API'si minimal ve typed'dır (`window.neko.files`: selectFiles/selectFolder/readFile/releaseSelection; `version: 'stage-4'`). Electron güvenlik varsayılanları (`sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`) ve merkezi navigation/window-open korumaları değişmedi.
- CSP: production `index.html` ve development CSP'de yalnızca `media-src`'ye `blob:` eklendi; `script-src`, `style-src`, `connect-src` gevşetilmedi. `blob:` medya kaynağı gerçek playback ile CI'da doğrulanır.
- Favoriler, çalma listeleri ve dinleme istatistiklerinin kendi yerel kayıtları uygulanmıştır; kuyruk/ayar kalıcılığı, temalar, klavye kısayolları ve Yardım içeriği henüz uygulanmadı. Ek oynatma modları ve dalga animasyonu onaylanmış sonraki ayrı stage'lerdir. Windows exe derlemesi dokuz aşamalık planın en sonundadır.

**Kanıt notları:** Windows CI'da sentetik MP3 fixture'ları ile gerçek Electron + gerçek HTMLAudioElement üzerinden metadata duration, currentTime ilerlemesi, pause ve önceki/sonraki akışı doğrulanır (fixture üretim yöntemi `tests-runtime/fixtures.ts` içinde belgeli; tamamen sentetiktir). **Duyulabilir speaker çıktısı doğrulanmadı**, bu doğrulama laptop kabul testine aittir. Native dosya dialog'ları da gerçek Windows laptop'ta manuel kabul testiyle ayrıca doğrulanacaktır (CI'da otomasyon kilitlenmesin diye native dialog otomasyon testi çalıştırılmaz). Favori filtresi ve renderer reload'u sonrası kalıcılık ayrıca gerçek Electron runtime testiyle doğrulanır. Çalma listesi oluşturma, üyelik, filtre, reload sonrası tekrar dosya ekleme ve üyelikten çıkarma akışı da ayrı bir gerçek Electron runtime testiyle doğrulanır. Dinleme istatistikleri için gerçek audio ilerlemesi, pause sırasında süreyi dondurma, resume sonrası çalma sayısını koruma ve reload kalıcılığı ayrı runtime testiyle doğrulanır.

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
├── main/       # Electron main süreci: pencere yönetimi, güvenlik politikaları,
│               #   native dosya/klasör dialog'ları ve scoped seçim registry'si
├── preload/    # contextBridge ile renderer'a güvenli, minimal files API köprüsü
└── renderer/   # React arayüzü (Vite ile derlenir)
    └── src/
        ├── playback/  # Oynatma motoru: engine, HTML audio adapter, React hook
        ├── queue/     # Kuyruk mantığı, object URL registry, sürükle-bırak
        ├── library/   # Dosya içeriğinden kalıcı şarkı kimliği
        ├── favorites/  # Favori veri modeli ve yerel depolama
        ├── playlists/  # Çalma listesi veri modeli ve yerel depolama
        └── statistics/ # Playback örneklerinden dinleme istatistikleri
```

- **main**: Pencere oluşturma ve uygulama yaşam döngüsü. Güvenlik varsayılanları: `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity` açık. Yeni pencere açma ve uygulama dışına navigasyon varsayılan olarak engellenir. Production içeriği için `index.html` içinde bir Content Security Policy tanımlıdır. Ayrıca native dosya/klasör dialog'larını açar, recursive klasör taraması yapar ve seçim başına allowlist'li bir kayıt tutar; renderer yalnızca seçilmiş dosyaların byte'larını `selectionId + fileId` ile okuyabilir ve seçim bittiğinde release eder (`src/main/files.ts`).
- **preload**: `window.neko` üzerinden minimal ve typed API expose eder: `version` ve `files` (`selectFiles`, `selectFolder`, `readFile`, `releaseSelection`). Dosya sistemi path'i, kabuk komutu veya doğrudan `ipcRenderer` erişimi yoktur.
- **renderer**: React bileşenleri. Yalnızca preload üzerinden expose edilen API'ye erişebilir. Medya kaynağı Blob/object URL'dir ve kuyruk girdilerine ait URL'ler exactly-once revoke edilir. Favoriler, çalma listeleri ve dinleme istatistikleri yalnızca opak içerik hash'i, şarkı başlığı ve gerekli ölçüm/zaman meta verisini saklar; dosya yolu veya ham ses byte'ları yerel depolamaya yazılmaz.

## CI

`.github/workflows/ci.yml`, her pull request'te ve `main` branch'ine yapılan push'larda çalışır:

- **check (ubuntu-latest):** `.nvmrc` dosyasındaki Node sürümüyle `npm ci`, lint, typecheck, test ve build adımlarını sırayla çalıştırır.
- **runtime-smoke (windows-latest):** build sonrası `npm run test:runtime` ile gerçek Electron uygulamasını başlatır, arayüz kabuğunu, preload API'sini, 1280×720 ve 1024×768 çözünürlüklerinde yatay taşma olmadığını doğrular ve ekran görüntülerini `nekomusic-screenshots` adlı artifact olarak yükler.

Windows portable exe derlemesi onaylanan dokuz aşamalık planın son aşamasında eklenecektir.

## Dokümantasyon

- [docs/mvp.md](docs/mvp.md) — ürün kapsamı ve tasarım referansı
- [docs/project-rules.md](docs/project-rules.md) — geliştirme kuralları
