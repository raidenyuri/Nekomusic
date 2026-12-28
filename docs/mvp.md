# NekoMusic MVP Planı

## Hedef Platform

- Windows 11 x64

## v0.1 Kapsamı

- MP3 oynatma
- Oynat/duraklat
- Önceki/sonraki parça
- Sarma (ileri/geri)
- Ses seviyesi kontrolü ve sessize alma
- Dosya ve klasör ekleme
- Sürükle-bırak ile ekleme
- Çalma kuyruğu (görüntüleme, arama, sıralama, çıkarma)
- Yerel kalıcılık (kuyruk ve ayarlar)
- Üç tema
- Klavye kısayolları
- Hata yönetimi (bozuk dosya, erişilemeyen dosya vb.)

## Tasarım Referansı

- Koyu antrasit zemin
- Mor vurgular
- Yuvarlatılmış paneller
- Solda oynatıcı, sağda çalma kuyruğu

## Onaylanan Dokuz Aşamalık Plan

Favoriler PR #6, çalma listeleri PR #7 ve dinleme istatistikleri PR #8 ile main dalına eklendi. Kullanıcı kalan işi dokuz ayrı stage ve PR olarak onayladı. Sıra şöyledir:

1. **Çalma listeleri:** oluşturma, yeniden adlandırma, onaylı silme, içerik kimliğiyle şarkı ekleme/çıkarma, yerel kalıcılık ve ayrı görünüm filtresi. **Tamamlandı, PR #7.**
2. **Dinleme istatistikleri:** oynatma olaylarından şarkı bazında çalma sayısı, dinleme süresi ve son çalma zamanı. **Tamamlandı, PR #8.** Pause/resume yeni çalma sayılmaz, süre gerçek currentTime ilerlemesinden ölçülür ve büyük seek sıçramaları eklenmez.
3. **Kuyruk ve ayar kalıcılığı:** Electron güvenlik modeli korunarak tam process restart sonrası kuyruk, current/sort, ses düzeyi ve sessize alma durumu. **Tamamlandı, PR #9.** MP3 kopyaları main process userData deposunda opak ID'lerle tutulur; renderer'a path açılmaz ve restore'da SHA-256 doğrulanır.
4. **Üç tema:** **Tamamlandı, PR #10.** Neko Koyu (`dark`), Gece Mavisi (`midnight`) ve Açık (`light`) gerçek semantik CSS değişkenleriyle uygulanır. Tema `nekomusic.settings.v1` içinde ses ayarlarıyla kalıcıdır; eski kayıtlar `dark` sayılır. Electron runtime testi her temayı 1280×720 ve 1024×768'de kontrol eder ve alternatif temaların process restart sonrası korunduğunu doğrular.
5. **Klavye kısayolları:** **Tamamlandı, PR #11.** Space oynat/duraklat, Sol/Sağ 5 saniye sarma, Yukarı/Aşağı yüzde 5 ses, M sessize alma, F current favori, N/P sonraki/önceki parça. Düzenleme alanları, modifier'li tuşlar ve busy durumları yoksayılır; odaklı düğme/bağlantı Space davranışı korunur. Yalnızca sarma ve ses tuşları repeat kabul eder.
6. **Yardım içeriği:** **Tamamlandı, PR #12.** Türkçe kullanım rehberi erişilebilir diyalogda sunulur; açılış odağı, Tab tuzağı, Escape/arka plan/Kapat kapatma, odak geri verme ve Yardım açıkken global kısayol izolasyonu gerçek Electron testiyle doğrulanır.
7. **Dalga animasyonu / görselleştirici:** **Tamamlandı, PR #13.** Cover içindeki beş mor çubuk yalnızca engine'in gerçek `playing` durumunda hareket eder; ready, paused, ended ve error durumlarında statik kalır. `prefers-reduced-motion: reduce` açıkken animasyon tamamen kaldırılır. Gösterge dekoratiftir, ses frekansı analizörü gibi sunulmaz. Gerçek Electron'da computed style ile fiilî hareket, durma, azaltılmış hareket, ekran görüntüsü ve taşma kabul testleri çalışır.
8. **Ek oynatma modları:** **Tamamlandı, PR #14.** Karışık çalma current parçayı ilk tutarak Fisher-Yates ile ayrı bir oynatma sırası üretir; görünür kuyruk sırası değişmez. Düğmeler, N/P kısayolları ve otomatik `ended` aynı sırayı izler. Tekrar `off → all → one → off` döngüsüdür; Tümü iki yönde sarar, Tek yalnız doğal `ended` sonrası aynı kaydı autoplay ile yeniler ve manuel geçişlerde normal sınırları korur. Shuffle/repeat `nekomusic.settings.v1` içinde kalıcıdır, eski kayıtlar kapalı/off sayılır. Birim/App testleri ile gerçek Electron'da deterministik shuffle, repeat-all, reload kalıcılığı, repeat-one doğal ended, ekran görüntüsü ve taşma kabul testleri zorunludur.
9. **Windows portable exe:** **Tamamlandı, PR #15.** `electron-builder` 26.18.1 exact pin ve üretilmiş lockfile ile Windows x64 NSIS portable target eklendi. `asInvoker` kullanılır, native rebuild kapatılır, ASAR ve mevcut Electron güvenlik modeli korunur. CI; tek exe, en az 25 MiB boyut, SHA-256 ve `.sha256` dosyası ile gerçek NSIS wrapper + paketlenmiş ASAR smoke testini zorunlu kılar. Test; APPDATA/LOCALAPPDATA/TEMP çevre değişkenlerini ve Electron’un `--user-data-dir` anahtarını izole geçici köke yönlendirir. Windows known-folder `appData` değerinin değiştiğini varsaymaz; `userData`, `sessionData`, `app.isPackaged`, ASAR yolu ve `PORTABLE_EXECUTABLE_FILE`/`PORTABLE_EXECUTABLE_DIR` doğrulaması olmadan temizlik yapmaz veya unpacked uygulamayı portable saymaz. Gerçek sentetik MP3 ile metadata, currentTime, mor dalga, pause, istatistik, favori, shuffle/repeat ve reload kalıcılığı ile 1280×720 ekran görüntüsü kabul kriteridir. Başarılı artifact `nekomusic-windows-portable` adıyla exe + checksum içerir. Exe imzasızdır ve SmartScreen uyarısı olabilir; bit-for-bit deterministic binary vaat edilmez. `--publish never` kullanılır, release veya tag ayrıca açık istek gerektirir.

## Ek Windows Kurulum Paketi

**Tamamlandı, PR #16.** Dokuz aşamalık plana ek olarak mevcut portable target korunarak ayrı Windows x64 NSIS setup target eklendi; `electron-builder` 26.18.1 exact pin değişmedi. `oneClick: true` ve `perMachine: false` ile yönetici hakları gerektirmeyen kullanıcı bazlı kurulum, masaüstü ve Başlat Menüsü `NekoMusic` kısayolları oluşturur. Uninstaller kurulum dosyalarını ve iki kısayolu kaldırır; `deleteAppDataOnUninstall: false` uygulama verilerini korur.

Dört CI işi (`check`, `runtime-smoke`, `portable`, `installer`) aynı head üzerinde yeşil olmalıdır. Installer işi tam olarak bir setup exe, en az 25 MiB boyut, SHA-256, `.sha256` ve Authenticode raporu zorunlu kılar. Gerçek setup `/S /currentuser /D=...` ile benzersiz geçici köke kurulur; kurulu exe, ASAR, tek uninstaller ve kısayol hedefleri doğrulanır. Paketlenmiş uygulama izole `--user-data-dir` ile gerçek sentetik MP3, metadata/currentTime, mor dalga, pause, istatistik ve favori akışından geçer. Uygulama kapatıldıktan sonra kurulumun kaldığı, sessiz uninstaller sonrasında ise kurulum klasörü ve iki kısayolun temizlendiği kontrol edilir. 1280×720 ekran görüntüsü ve `installation-facts.json` kanıtı `nekomusic-installer-smoke-screenshots` artifact'ına, setup exe + checksum `nekomusic-windows-installer` artifact'ına yüklenir. Exe imzasızdır ve SmartScreen uyarısı olabilir; deterministic binary vaat edilmez. `--publish never` kullanılır, release veya tag ayrıca açık istek gerektirir.

## Otomatik Güncelleme ve İmzalı Release

**PR #17 ile 0.2.0 altyapısı.** Kurulu NSIS uygulaması, güvenli update metadata'sı varsa açılıştan 10 saniye sonra ve ardından 6 saatte bir GitHub Releases'ı tarar. `electron-updater` 6.8.12 exact pin ile yeni stable sürümün tam NSIS setup dosyasını otomatik indirir; prerelease, downgrade, differential download ve web installer kapalıdır. İndirme sonrası native **Şimdi kur / Sonra** diyaloğu gösterilir. `autoInstallOnAppQuit: false` normal kapatmada sessiz kurulumu önler; Sonra seçeneği kurmaz ve aynı oturumda bir sonraki periyotta yeniden sorar. Development, portable, imzasız CI paketleri ve CI smoke testleri tarama başlatmaz.

Pinned electron-builder 26.18.1 kaynağına göre `verifyUpdateCodeSignature: true` değeri `app-update.yml` içine yazılmaz; bu sürümde `publisherName` varlığı indirilen setup'in Authenticode doğrulamasını aktive eder ve publisherName yoksa electron-updater 6.8.12 doğrulamayı atlar. Bu nedenle başlatma kapısı dolu top-level publisherName ister; nested, yinelenen/boş değerleri ve açık `verifyUpdateCodeSignature: false` değerini reddeder. Provider-only imzasız CI config'i updater'ı açamaz. PR #17 başlangıçta renderer/preload API'sini genişletmemişti; sonraki uygulama içi kontrol akışı yalnızca validated update DTO'su ve sınırlı komutlar ekler. Electron sandbox, context isolation, CSP ve navigation korumaları değişmez.

Manuel `Windows Release` workflow yalnızca main üzerinde açık dispatch ile çalışır ve `CSC_LINK` ile `CSC_KEY_PASSWORD` ister. `forceCodeSigning: true`, lint/typecheck/test/build kapısı, setup ve iç exe için Valid Authenticode ile aynı certificate thumbprint, güvenli `app-update.yml`, `latest.yml` sürüm/dosya/SHA-512 kontrolleri ve imzalı installer smoke testi geçmeden tag veya release oluşturmaz. Mevcut 0.1.0'da updater olmadığı için ilk updater'lı imzalı 0.2.0 bir kez elle kurulur; sonraki imzalı sürümler otomatik indirme ve kullanıcı onayı akışını kullanabilir.

Kabul testi; zamanlayıcı, çakışan tarama önleme, indirme politikası, onay/red, hata sonrası yeniden deneme, listener/timer temizliği ve güvenli config birim testlerini; gerçek NSIS kurulum/kaldırma testinde `secureUpdateConfigPresent` kanıtını kapsar. **Sertifika secret'ları henüz olmadığı için imzalı release workflow'u ve iki sürümle gerçek feed → indirme → imza doğrulama → kurulum E2E testi çalıştırılmadı.** Bu sınır kapanmadan uçtan uca otomatik güncellemenin çalıştığı iddia edilmez ve imzalı release yayınlanmaz.

Kullanıcı ekstra ses formatlarını (FLAC, OGG, WAV), LRC söz desteğini ve ekolayzeri bu planın dışında bıraktı.

## Ayrı İmzasız Auto-Update Release Yolu

İmzalı release altyapısı ve normal CI güvenlik kapısı korunur. `electron-builder.unsigned.yml` yalnızca NSIS x64 hedefli ayrı bir pakettir ve `release-unsigned/` çıktısını kullanır. Buna bağlı `scripts/unsigned-after-pack.cjs`, builder 26.18.1 sistem `afterPack` yazımından sonra app-update.yml içine tek top-level `verifyUpdateCodeSignature: false` ekler. Doğru GitHub provider/owner/repo, tek false işareti ve publisherName yokluğu birlikte olmadıkça runtime modu `disabled` kalır. Normal CI config'i hook içermez ve provider-only paket `disabled`, dolu publisher içeren paket `signed` modda değerlendirilir.

Pinned electron-updater 6.8.12 false alanını doğrudan okumaz; publisherName yoksa Authenticode doğrulamasını atlar. Bu ayrı mod bilinçli olarak yayıncı doğrulaması yapmaz. Kurulum onayında imzasız/Authenticode yok uyarısı gösterilir ve varsayılan düğme Sonra olur. SHA-256/SHA-512 bütünlük kontrolleri yayıncı kimliği kanıtı olarak sunulmaz. Sandbox, context isolation, CSP ve navigation politikaları korunur; preload yalnızca validated update durumu ve native onaya bağlı sınırlı komutları expose eder.

Manuel `Windows Unsigned Release` workflow yalnızca main üzerinde açık dispatch ve `confirm_unsigned: true` risk onayıyla çalışır. Package/workflow sürüm eşitliği, lint/typecheck/test/build, setup ve iç exe için NotSigned, update metadata, latest.yml sürüm/dosya/SHA-512, gerçek installer smoke testi ve SHA-256 geçmeden tag veya release oluşturmaz. PR merge olmak bu workflow'u tetiklemez. Mevcut provider-only 0.2.0 binary'si updater'ı başlatamadığı için yeni imzasız setup bir kez elle kurulur; sonraki otomatik indirme için daha yeni bir release gereklidir.

Kabul kriterleri: birim testleri disabled/signed/unsigned ayrımını, yanlış provider ve çelişkili config reddini, afterPack işaretinin tekilliğini ve imzasız uyarının varsayılan Sonra davranışını kapsar. Dört CI işinden `installer` işi normal setup için gerçek kurulum içinde `disabled`, ayrı imzasız setup için `unsigned` modunu; NotSigned exe durumunu, metadata değerlerini, kısayolları, paketlenmiş uygulamayı ve temiz kaldırmayı doğrular. **İki farklı release ile gerçek feed → indirme → kurulum E2E testi henüz çalıştırılmadı.** Manuel bootstrap ve sonraki daha yeni release olmadan uçtan uca otomatik güncelleme başarısı iddia edilmez.

## Uygulama İçi Güncelleme Kontrolü

Ayarlar diyaloğundaki **Güncelleme** bölümü mevcut background updater'ı ikinci bir updater eklemeden kullanır. **Güncellemeleri kontrol et** komutu main process'teki aynı zamanlanmış denetleyiciyi manuel tetikler; açılıştaki 10 saniye ve 6 saatlik taramalar korunur. `disabled | idle | checking | downloading | downloaded | error` durumu, current/target sürüm, 0 ile 100 arasındaki progress, Türkçe mesaj ve native prompt'un açık olup olmadığı validated bir DTO ile renderer'a taşınır.

İndirme sırasında Ayarlar canlı yüzde ve durum gösterir. İndirilen sürüm için **Kurulum onayını aç** düğmesi native **Şimdi kur / Sonra** penceresini yeniden açar; renderer doğrudan kurulum başlatamaz ve `autoInstallOnAppQuit: false` politikası değişmez. Native onay hata verirse indirilen sürüm korunur ve kullanıcı aynı düğmeyle yeniden deneyebilir. Development, portable, normal CI ve updater config'i olmayan paketlerde state `disabled`, manuel komutlar etkisiz ve düğme devre dışıdır; imzasız modda Authenticode uyarısı görünür.

Preload yalnızca `getState`, `checkForUpdates`, `installUpdate` ve validated state `subscribe` API'sini expose eder. Direct `autoUpdater`, keyfi IPC kanalı, dosya yolu veya kabuk komutu açılmaz; Electron sandbox, context isolation, CSP ve navigation politikaları korunur.

Kabul kriterleri: `tests/update-controller.test.ts` manuel progress, no-update/error, çakışan komut, native onay kilidi ve prompt hatasında retry davranışını; `tests/update-ipc.test.ts` kanal allowlist'ini ve destroyed pencere temizliğini; `tests/update-settings.test.tsx` disabled açıklamasını, progress ve imzasız uyarıyı, IPC hatasında kullanılabilir retry düğmesini ve install-confirmation akışını kapsar. Runtime testleri development/CI paketinde preload DTO'sunun `disabled` döndüğünü doğrular. Bu kriterler ilgili `check`, `runtime-smoke`, `portable` ve `installer` işleri başarılı olmadan doğrulanmış sayılmaz. İki farklı release ile gerçek feed → indirme → native onay → kurulum E2E testi ayrıca gerekir; bu PR yalnız kod ve CI kanıtı üretir, release veya tag oluşturmaz.

## Ek Tema: Gece

v0.1 kapsamındaki üç tema ve PR #10 kaydı değiştirilmez. `night` ID'li **Gece** teması, mevcut `dark`, `midnight` ve `light` ID'leriyle kayıtlı ayarları koruyarak ayrı bir semantik CSS paleti ekler. Paletin ana renkleri `#12111A` arka plan, `#1D1B27` yüzey, `#F4F1FA` birincil metin ve `#B79CFF` vurgudur.

Ek tema kabul kriterleri: tema seçicisi ve Yardım içeriği Gece'yi listeler; App/settings testleri `night` değerini, koyu `color-scheme` davranışını ve kalıcılığını kapsar; gerçek Electron runtime testi dört temayı 1280×720 ve 1024×768'de (sekiz ekran görüntüsü) kontrol eder ve Gece dahil alternatif temaların process restart sonrası korunduğunu doğrular.

## Ek Tema: Sakura

Gece'nin ayrı PR geçmişi korunur. `sakura` ID'li **Sakura** teması, mevcut `dark`, `midnight`, `light` ve `night` ID'leriyle kayıtlı ayarları koruyarak ayrı bir semantik CSS paleti ekler. Paletin ana renkleri `#FFF5F7` arka plan, `#FFFFFF` yüzey, `#3A2730` birincil metin ve `#D96C8A` Sakura vurgusudur. Açık zeminde normal metin ve kontroller için `#A03F5B` koyu pembe kullanılır. `THEME_COLOR_SCHEMES` haritası `sakura` için `light` değerini App ve Electron runtime testi ile paylaşır; böylece açık temalar koyu sistem kontrolleriyle açılmaz.

Ek tema kabul kriterleri: tema seçicisi ve Yardım içeriği Sakura'yı listeler; App testleri `sakura` değerini, açık `color-scheme` davranışını ve yeniden mount kalıcılığını kapsar; settings testleri `THEME_IDS` üzerinden `sakura` kaydını otomatik olarak kapsar. Gerçek Electron runtime testi beş temayı 1280×720 ve 1024×768'de (on ekran görüntüsü) kontrol eder ve Sakura dahil alternatif temaların process restart sonrası korunduğunu doğrular.

## Ek Tema: Matcha

Sakura'nın ayrı PR geçmişi korunur. `matcha` ID'li **Matcha** teması, mevcut `dark`, `midnight`, `light`, `night` ve `sakura` ID'leriyle kayıtlı ayarları koruyarak ayrı bir semantik CSS paleti ekler. Paletin ana renkleri `#F3F8F1` arka plan, `#FFFFFF` yüzey, `#24332A` birincil metin ve `#4F7D5D` Matcha vurgusudur. Açık yeşil zeminlerde normal metin ve vurgu için `#3F6B4C` koyu yeşil kullanılır; `#4F7D5D` logo gradyanında ve beyaz simgeli oynat düğmesinde korunur. Mevcut `THEME_COLOR_SCHEMES` haritasına `matcha` için `light` değeri eklenir.

Ek tema kabul kriterleri: tema seçicisi ve Yardım içeriği Matcha'yı listeler; App testleri `matcha` değerini, açık `color-scheme` davranışını ve yeniden mount kalıcılığını kapsar; settings testleri `THEME_IDS` üzerinden `matcha` kaydını otomatik olarak kapsar. Gerçek Electron runtime testi altı temayı 1280×720 ve 1024×768'de (on iki ekran görüntüsü) kontrol eder ve Matcha dahil alternatif temaların process restart sonrası korunduğunu doğrular.

## Ek Tema: Karamel

Matcha'nın ayrı PR geçmişi korunur. `karamel` ID'li **Karamel** teması, mevcut `dark`, `midnight`, `light`, `night`, `sakura` ve `matcha` ID'leriyle kayıtlı ayarları koruyarak ayrı bir semantik CSS paleti ekler. Paletin ana renkleri `#FFF8EC` arka plan, `#FFFFFF` yüzey, `#3B2D20` birincil metin ve `#B96B2C` Karamel vurgusudur. Açık zeminlerde normal metin ve vurgu için `#8A4B1F` koyu karamel kullanılır; `#B96B2C` logo gradyanının koyu ucunda ve koyu simgeli oynat düğmesinde korunur. Mevcut `THEME_COLOR_SCHEMES` haritasına `karamel` için `light` değeri eklenir.

Ek tema kabul kriterleri: tema seçicisi ve Yardım içeriği Karamel'i listeler; App testleri `karamel` değerini, açık `color-scheme` davranışını ve yeniden mount kalıcılığını kapsar; settings testleri `THEME_IDS` üzerinden `karamel` kaydını otomatik olarak kapsar. Gerçek Electron runtime testi yedi temayı 1280×720 ve 1024×768'de (on dört ekran görüntüsü) kontrol eder ve Karamel dahil alternatif temaların process restart sonrası korunduğunu doğrular.

## Minimal Oynatma Kontrolleri

Karamel dahil yedi temanın ve mevcut oynatma davranışının ayrı PR geçmişi korunur. İlerleme çubuğu sürelerin üzerine alınır; çizgi 4 px, input'un tıklama yüksekliği 20 px olur. Tutamaç varsayılan olarak gizlenir, hover ve klavye odağında görünür. Karışık ve tekrar kontrolleri görünür metin olmadan mevcut erişilebilir adlarını, durum niteliklerini ve callback'lerini korur. Tek tekrar modu CSS ile oluşturulan gerçek bir `1` rozeti taşır. Ses etiketi ekran okuyucuya açık kalır, yüzde değeri görünür ve ses satırı en fazla 420 px genişler. İşlevsiz hız veya görselleştirici düğmeleri eklenmez.

Kabul kriterleri: birim testi ilerleme/süre DOM sırasını, ikonlu mod düğmelerinin erişilebilir adlarını, `sr-only` ses etiketini ve yüzde değerini kapsar. Gerçek Electron testi 1280×720 ve 1024×768'de 20 px input yüksekliğini, sürelerin altta olmasını, 42×42 ikon düğmelerini, 62×62 oynat düğmesini, 4 px çizgi değişkenini, gizli/hover tutamaç durumunu, en fazla 420 px ses satırını ve yatay taşma olmamasını kontrol eder. Hover öncesi/sonrası gerçek element görüntüleri karşılaştırılır. Tekrar modu testi `::after` rozetinin computed content değerinin `"1"` olduğunu doğrular; mevcut shuffle, repeat ve sınır davranışları değişmez.

## Sade Geniş Ekran Yerleşimi

Pixel boş durum dekorları ve bunlara ait component ile testler kaldırılır. Header için 1264 px, içerik için 1320 px olan genişlik sınırları kaldırılır; iki kapsayıcı da `max-width: none` ve ortak `--page-gutter: 16px` değerini kullanır. 1100 px ve üzerindeki iki sütunlu düzen ile daha küçük ekrandaki tek sütunlu düzen korunur. Kuyruk boş durumunun normal 64 px ikonu kalır; oynatma davranışı ve panel içeriği değişmez.

Kabul kriterleri: `tests/now-playing-panel.test.tsx` ve `tests/ui-shell.test.tsx` pixel dekoru bulunmadığını doğrular. `tests-runtime/electron-smoke.spec.ts` gerçek Electron'da 1600×900 viewport için header, brand, actions ve panellerin sağ ile solda 16 px boşlukla hizalandığını, genişlik sınırlarının `none` olduğunu ve yatay taşma bulunmadığını kontrol eder. 1280×720 ve 1024×768 için mevcut yerleşim, erişilebilir kontrol ve taşma kontrolleri korunur; üç viewport'ta da `.pixel-decor` sayısı sıfırdır.

## Ayarlar ve Görünüm Paketi

Sade geniş yerleşimin varsayılan davranışı korunur. Header’a eklenen Ayarlar düğmesi; tema, Rahat/Kompakt yoğunluk, Akışkan/Ortalanmış yerleşim ve Sistem/Azaltılmış hareket seçeneklerini erişilebilir bir diyalogda sunar. Header’daki hızlı Tema seçicisi korunur ve diyalogdaki tema seçimiyle aynı kaydı kullanır.

`comfortable`, `fluid` ve `system` varsayılanları mevcut 20 px grid aralığını, 28 px panel dolgusunu, sınırsız içerik genişliğini ve 16 px sayfa kenar boşluğunu değiştirmez. `compact` yalnızca grid aralığını 12 px ve panel dolgusunu 18 px yapar. `centered` içerik için 1320 px, header iç kapsayıcısı için 1264 px ve geniş ekranda 28 px kenar boşluğu uygular. `reduce` sistem tercihinden bağımsız olarak dalga animasyonunu ve CSS geçişlerini kapatır; `system` mevcut `prefers-reduced-motion` davranışını izler. Oynatma motoru, kuyruk ve current seçim korunur; updater'a yalnızca Ayarlar'daki manuel durum ve native onaya bağlı komut akışı eklenir.

Yeni alanlar mevcut `nekomusic.settings.v1` kaydı içinde tutulur. Alanları içermeyen eski kayıtlar varsayılanlarla okunur; geçersiz yeni değerler diğer bozuk ayar kayıtlarıyla aynı Türkçe uyarı ve varsayılan fallback davranışını izler.

Kabul kriterleri: settings testleri geriye dönük okuma, geçerli tur ve geçersiz değerleri; SettingsDialog ve App testleri callback patch’lerini, başlangıç odağını, Tab tuzağını, Escape/arka plan/Kapat davranışını, önceki odak geri vermeyi, global kısayol izolasyonunu, yazma hatasını ve yeniden mount kalıcılığını kapsar. `tests-runtime/electron-settings.spec.ts` gerçek Electron’da varsayılan ve Ortalanmış geometriyi, Kompakt computed aralıklarını, açık sistem tercihine rağmen `reduce` davranışını, 1600×900/1280×720/1024×768 taşma kontrollerini ve tam process restart sonrası CSS ile kontrol değerlerinin geri yüklenmesini doğrular. Varsayılan akışkan yerleşimin mevcut smoke kabul kriterleri aynen korunur.

## Favoriler ve Listeler Kart Görünümü

Kuyruk panelinin üstüne yalnızca Kuyruk ve Listeler için erişilebilir bir sekme çubuğu eklenir; Sözler ve İstatistik kapsam dışıdır. Listeler görünümü Favoriler kartını, ÇALMA LİSTELERİM bölümünü, çalma listesi kartlarını, şarkı sayılarını ve + Yeni liste düğmesini kullanıcı referansındaki kompakt ikonlu satır stiliyle sunar. Kartlarda 44 px yuvarlak ikon kareleri ve semantik tema değişkenleri kullanılır; varsayılan akışkan yerleşim ve mevcut paletler korunur.

Favoriler kartı favori filtresini Kuyruk’ta açar. Çalma listesi kartı seçimi ve filtreyi atomik olarak birlikte açar, favori filtresi gerekiyorsa kapatır ve odağı Kuyruk sekmesine verir. Sekmeler ArrowLeft, ArrowRight, Home ve End tuşlarını destekler. Liste oluşturma formu kart görünümünde de çalışır; başarısız kayıtta girilen ad korunur. Yeniden adlandırma, onaylı silme, satır içi şarkı üyeliği ve ayrı filtre düğmesi mevcut Kuyruk araçlarında değişmeden kalır. Oynatma motoru, kuyruk depolama şeması ve updater altyapısı değişmez.

Kabul kriterleri: `tests/playlists-panel.test.tsx` kart içeriklerini ve sayılarını, iki kartın callback ve odak davranışını, ok tuşlarıyla sekme gezinmesini ve başarısız oluşturma form korumasını kapsar. `tests-runtime/electron-library-cards.spec.ts` gerçek Electron’da boş durumu, liste oluşturmayı, 44 px ikon geometrisini, kartla filtre açmayı, Favoriler kartını, reload kalıcılığını, renderer hatası olmamasını ve 1280×720/1024×768 ekran görüntüleriyle yatay taşma kontrollerini doğrular. Mevcut kuyruk, favori ve çalma listesi birim ve runtime testleri korunur.

## Favoriler Yalnızca Listeler Kartında

v0.2.5 ile Kuyruk başlığındaki kalıcı Favoriler düğmesi, favori sayacı ve ilgili CSS kaldırılır. Normal Kuyruk başlığında yalnızca şarkı sayısı kalır; Favoriler kartı ve favori sayısı Listeler görünümünde korunur. Satırlardaki ve Şimdi Çalınan panelindeki kalp düğmeleri, favori deposu ve içerik kimliği davranışı değişmez.

Favoriler kartı favori filtresini Kuyruk’ta açmaya devam eder. Filtre etkinken Kuyruk başlığında yalnızca **Tüm kuyruğu göster** düğmesi görünür ve filtreyi kapatır; filtre kapalıyken bu düğme de bulunmaz. Böylece kalıcı Favoriler kontrolü Kuyruk’tan kaldırılırken filtreden çıkış erişilebilir kalır. Oynatma motoru, kuyruk depolama şeması ve updater altyapısı değişmez.

Kabul kriterleri: `tests/favorites-panel.test.tsx` ve `tests/playlists-panel.test.tsx` normal başlıkta Favoriler veya filtre kapatma düğmesi bulunmadığını, kartla filtre açmayı ve aktif filtreyi kapatmayı doğrular. `tests/app-stage4.test.tsx` gerçek App durumunda kart → filtre → tüm kuyruk akışını kapsar. `tests-runtime/electron-library-cards.spec.ts` ve `tests-runtime/electron-favorites.spec.ts` gerçek Electron’da eski başlık düğmesinin ve sayacının bulunmadığını, Listeler kartındaki sayıları, filtreden çıkmayı ve reload sonrası favori kalıcılığını doğrular. Yardım içeriği yeni akışı açıklar.

## Ortak Kitaplık ve Yeniden Tasarlanan Çalma Akışı

v0.3.0 önceki kart → Kuyruk filtresi akışını kaldırır. **Kuyruk** sekmesi artık **Çalma Akışı** başlığıyla yalnızca aktif kayıtları gösterir; arama, title sıralama seçicisi, favori/liste filtreleri, satır kalp düğmeleri ve satır liste üyeliği kontrolleri bulunmaz. Her satırda önceki/şimdi/sıradaki bilgisi, manuel yukarı/aşağı taşıma ve silmeyen **kuyruktan çıkar** işlemi vardır. Karışık çalma, tekrar, önceki/sonraki ve otomatik `ended` navigasyonu yalnız aktif kayıtları kullanır.

Ortak kitaplık, aktif kuyruk ve kitaplıkta kalan kayıtların birleşik koleksiyonudur. `inQueue?: boolean` geriye dönük uyumludur: `undefined` eski kayıtlar için aktif sayılır, `false` kaydı aktif akıştan çıkarır. Kuyruktan çıkarmak başlığı, içerik kimliğini, favori/liste üyeliklerini, object URL'yi ve main deposundaki MP3 byte'larını silmez. Aktif current çıkarılırsa engine önce eski kaynaktan ayrılır ve sıradaki aktif kayıt seçilir; hiç aktif kayıt kalmazsa current `null` olur.

**Listeler** sekmesi **Tüm şarkılar**, **Favoriler** ve çalma listesi kartlarını içerir. Kart detayı Kuyruk'a geçmeden yine Listeler içinde açılır; **Listelere dön** kartları geri getirir. Tek şarkının **Çal** işlemi onu aktif kuyruğa alıp hemen çalar. **Tümünü çal** aktif kuyruğu koleksiyonun çalınabilir içerik sırasıyla değiştirir. **Kuyruğa ekle** mevcut current ve aktif sırayı korur, yalnız inactive kayıtları sona ekler. Hiçbir işlem diğer kitaplık kayıtlarını silmez. Eksik ses dosyası olan favori/liste kaydı görünür ancak çalınamaz. Şimdi Çalınan kalp düğmesi ve içerik kimliğiyle favori kalıcılığı korunur.

Restore, inactive current kaydını reddeder. Eski `title-asc`/`title-desc` kayıtları `sortItems(..., 'added')` ile manuel eklenme sırasına normalize edilir; `added` kayıtların mevcut dizi sırası değiştirilmez, böylece ok ile yapılan sıralama restart sonrası korunur. `QueueStore` her birleşik kayıt için MP3 eşlemesini zorunlu tutar ve inactive byte'ları da korur. Updater altyapısı ve bağımlılıklar değişmez.

Kabul kriterleri: `tests/queue.test.ts`, `queue-persistence.test.ts` ve `queue-store.test.ts` aktif/inactive modelini, navigasyonu, koleksiyon işlemlerini, strict DTO'yu ve byte kalıcılığını kapsar. `tests/favorites-panel.test.tsx`, `playlists-panel.test.tsx`, `ui-shell.test.tsx`, `app-stage4.test.tsx` ve `app-persistence.test.tsx` Listeler detayını, eksik sesi, içerik kimliğini, silmeyen çıkarmayı, object URL korunumunu, koleksiyon playback sırasını ve legacy restore davranışını kapsar. `tests-runtime/electron-library-cards.spec.ts`, `electron-favorites.spec.ts`, `electron-playlists.spec.ts` ve üç process'li `electron-persistence.spec.ts` gerçek Electron'da kart kapsamasını, reload/restart kalıcılığını, retained MP3 byte'larıyla gerçek çalmayı, 1280×720/1024×768 ekran görüntülerini ve taşma kontrollerini kapsar. Merge öncesi bütün CI işleri başarılı olmalıdır; merge, tag ve release ayrı açık onay gerektirir.

## UI Motion Paketi

Bu odaklı paket mevcut ortak kitaplık ve Çalma Akışı davranışını koruyarak görsel geri bildirim ekler. Kuyruk ve Listeler görünümleri, koleksiyon detayı, liste formları, şarkı seçici, silme onayı ve dialoglar 160 veya 180 ms opacity/transform geçişi kullanır. Yeni aktif kuyruk satırı aynı sürede belirir. Kartlar, sekmeler, ikon ve transport düğmeleri ile birincil işlemlerde hover yükselmesi ve press küçülmesi vardır.

Kuyruk üyeliği değiştiğinde App, önceki ve yeni aktif ID kümelerini karşılaştırır ve erişilebilir `role="status"` mesajı üretir. Ekleme, silmeyen çıkarma ve karışık akış güncellemesi ayrı mesajlar kullanır. Current seçimi, manuel yeniden sıralama ve inactive metadata değişikliği bildirim üretmez. Çıkarma callback'i, state güncellemesi ve kalıcılık bekletilmez; satır hemen kalkar, mesaj 3,2 saniye sonra kaybolur. Bu nedenle gecikmeli remove veya ayrıca tıklanabilir exiting satır yoktur.

Cover notası ve beş çubuklu dalga yalnız engine durumu `playing` iken hareket eder. `ready`, `paused`, `ended` ve `error` durumunda animasyonları yoktur. `:root[data-motion='reduce']` ve `@media (prefers-reduced-motion: reduce)` kuralları bütün elementlerde keyframe animasyonlarını `none`, geçiş sürelerini `0.01ms` yapar. Oynatma motoru, aktif/inactive kuyruk modeli, koleksiyon üyelikleri, MP3 byte retention, object URL ömrü ve updater altyapısı değişmez.

Kabul kriterleri: `tests/queue-feedback.test.ts` üyelik farkını ve mesaj eşlemesini; `tests/app-stage4.test.tsx` anında bildirim, satır kaldırma ve kitaplık korunumunu; `tests/playback-wave.test.tsx` ile `tests/ui-shell.test.tsx` durum ve erişilebilirlik eşlemesini kapsar. `tests-runtime/electron-wave.spec.ts` gerçek Electron'da computed animasyon adlarını ve sürelerini, cover/dalga transform hareketini, pause sonrasında sabit transformu, silmeyen çıkarmayı ve sistem reduce altında bütün animasyonların `none` olmasını ölçer. `tests-runtime/electron-library-cards.spec.ts` panel geçişlerini ve kart ve düğme hover/press transform değerlerini; `tests-runtime/electron-settings.spec.ts` dialog geçişini ve uygulama içi reduce davranışını doğrular. Merge öncesi bütün CI işleri başarılı olmalıdır; merge, tag, release ve workflow dispatch ayrı açık onay gerektirir.

## Kuyruk Çizgisi ve Kitaplık Simge Sadeleştirmesi

Bu odaklı görsel paket UI Motion Paketi'nin animasyon davranışını değiştirmez. Çalma Akışı listesindeki `queue-timeline` sınıfı ile masaüstü ve mobil `::before` dikey çizgisi kaldırılır; tek şarkıda liste yüksekliği boyunca uzayan dekoratif çizgi oluşmaz. Satır işaretleri, manuel sıra, silmeyen çıkarma ve playback davranışı aynı kalır.

`LibraryIcon` açık kitap yerine 20×20, `viewBox="0 0 24 24"` çift nota SVG'si kullanır. Tüm şarkılar kartı, koleksiyon başlığı ve kitaplık satırları aynı simgeyi paylaşır. 44×44 kart ikon çerçevesi ve dekoratif simgenin `aria-hidden="true"` erişilebilirlik davranışı korunur.

Kabul kriterleri: `tests/ui-shell.test.tsx` tek şarkılı listenin yalnız `queue-list` sınıfını taşıdığını; `tests/playlists-panel.test.tsx` çift nota yolunu, iki circle öğesini, viewBox değerini ve `aria-hidden` durumunu doğrular. `tests-runtime/electron-wave.spec.ts` gerçek Electron'da tek şarkılı listede computed `::before.content` değerinin `none` olduğunu ölçer. `tests-runtime/electron-library-cards.spec.ts` 44×44 kart çerçevesini, 20×20 SVG geometrisini, iki circle öğesini ve dekoratif erişilebilirlik işaretini doğrular. Merge öncesi bütün CI işleri başarılı olmalıdır; merge, tag, release ve workflow dispatch ayrı açık onay gerektirir.

## Geliştirme Süreci Kuralı

Her stage kendi içinde tek odaklı, ayrı bir PR ile ilerler. Bir stage'in kapsamı dışındaki özellikler o PR'a eklenmez. Her özellik için test ve kabul kriteri tanımlanır; CI'daki hiçbir adım bypass edilmez.

## AMOLED Taban ve Beş Accent Renk

Önceki tema bölümleri PR geçmişi olarak korunur; mevcut arayüzü artık onlar tanımlamaz. Yedi ayrı tema ve tema seçicisi kaldırılır. Tek AMOLED siyah taban (`#000000`) üzerinde beş accent seçeneği bulunur: Mor (`purple`), Mavi (`blue`), Pembe (`pink`), Kırmızı (`red`) ve Yeşil (`green`). Zemin, yüzey ve metin renkleri accent değişiminde sabit kalır; yalnızca semantik accent değişkenleri değişir. Root `data-accent` niteliği ve `color-scheme: dark` bütün seçeneklerde korunur.

Eski `nekomusic.settings.v1` kayıtları okunabilir. `dark`, `light` ve `night` Mor; `midnight` Mavi; `sakura` Pembe; `matcha` Yeşil; `karamel` Kırmızı accent’e eşlenir. Geçerli yeni `accent` alanı eski `theme` alanına önceliklidir. Yeni yazmalar `theme` üretmez ve sonraki ayar yazması eski alanı kaldırır. Ses, kuyruk, favoriler, listeler ve diğer görünüm tercihleri bu dönüşümden etkilenmez.

Kabul kriterleri: `settings.test.ts` bütün eski eşlemeleri ve geçersiz kayıtları; `app-accent.test.tsx` beş seçeneği, yeniden mount kalıcılığını ve eski kaydın sonraki yazmada temizlenmesini; `electron-accent.spec.ts` gerçek hesaplanan CSS renklerini, siyah `body` arka planını, 1280×720 ve 1024×768 taşma kontrollerini ve process restart kalıcılığını kapsar. Merge öncesi `check` ve ilgili runtime CI işleri başarılı olmalıdır.

## Üç Sekme ve Alt Çalma Çubuğu

Önceki tema ve iki sütunlu yerleşim bölümleri PR geçmişi olarak korunur; mevcut arayüzü artık onlar tanımlamaz. İçerik tek dikey akışta üç bölgeye ayrılır: üstte **Kuyruk | Listeler | Favoriler** sekmeleri, ortada seçili görünümün şarkı/kart içeriği ve en altta Spotify/Deezer tarzı kalıcı çalma çubuğu. `NowPlayingPanel` component ve dosya adı korunur; root öğesi `panel now-playing-panel player-bar` olur ve App içinde `main` sonrasında render edilir. Oynatma motoru, prop callback'leri, seek/volume akışı ve mevcut kuyruk kalıcılığı değişmez.

Kuyruk ve Listeler içerikleri sayfanın tamamını uzatmak yerine kendi kapsayıcılarında kayar. Üç sekme ArrowLeft/ArrowRight, Home ve End tuşlarıyla döngüsel gezinir; sekme okları global seek kısayolunu tetiklemez. Ayrı **Favoriler** sekmesi doğrudan favori koleksiyon detayını açar. Eski **Listeler içindeki Favoriler kartı** aynı detayın kısayolu olarak bilinçli biçimde korunur; böylece mevcut koleksiyon ve kalıcılık akışları gereksiz yere değiştirilmez.

Alt çubuk solda küçük kapak, şarkı bilgisi ve favori kontrolünü; ortada transport düğmeleri ile seek/süre alanını; sağda ses ve kompakt **İstatistik** açılır bölümünü içerir. Transport seek'ten önce render edilir. Varsayılan birincil oynat düğmesi 46×46 px, mod düğmeleri 36×36 px, kapak 54 px ve ses satırı en fazla 180 px'tir. 900/720/480 px responsive kırılımları bulunur; 480 px altında birincil düğme 42 px, diğer transport düğmeleri 34 px, kapak 44 px ve ses satırı en fazla 110 px olur. İstatistik popup'ı player bar'ın üzerinde konumlanır.

Kabul kriterleri: `tests/player-layout.test.tsx` ayrı Favoriler sekmesini, detaydan geri dönüşü, üç sekmeli klavye gezinmesini ve player bölgelerini; `tests/app.test.tsx` player'ın `main` dışında ve içerik sonrası konumlandığını, sekme değişiminde aynı player örneğinin korunduğunu kapsar. `tests-runtime/electron-player-layout.spec.ts` sentetik MP3'lerle gerçek kuyruk scroll'unu, 1280×720 ve 1024×768 player sabitliğini, üç sekmeyi, Favoriler akışını ve İstatistik popup geometrisini ekran görüntüleriyle tanımlar. `tests-runtime/electron-smoke.spec.ts` tam genişlikli alt player ve içerik/player geometrisini kontrol eder. Bu kriterler ilgili birim, typecheck, lint, build ve gerçek Electron/CI işleri çalıştırılıp başarılı olmadan doğrulanmış sayılmaz; merge, tag, release ve uzak PR işlemleri ayrı açık onay gerektirir.

## Çevrimdışı MP3 Kapakları

Bu odaklı paket MP3 içindeki ID3v2.2 `PIC` ve ID3v2.3/v2.4 `APIC` frame'lerinden JPEG/PNG kapak okur; network kapak araması ve yeni bağımlılık eklemez. Front cover (`picture type 3`) tercih edilir, front cover yoksa geçerli ilk picture kullanılabilir. JPEG/PNG magic doğrulaması ve tek kapak için 8 MiB sınırı vardır. Tag-level unsynchronisation, compression/encryption, malformed veri ve desteklenmeyen formatlar güvenli fallback'e düşer.

Kapaklar yalnız runtime blob URL olarak tutulur. Ses object URL oluşturma sırası korunur ve kapaklar ayrı registry ile exactly-once revoke edilir. `persistQueue` runtime state'i strict DTO'ya indirgemeden IPC'ya göndermez; `coverUrl`, blob URL, base64 veya data URL `queue.json` ya da localStorage'a yazılmaz. Restore sırasında kapak MP3 byte'larından yeniden üretilir. CSP'ye yalnız `img-src` için `blob:` eklenir; uzak görüntü ve bağlantı açılmaz.

`TrackCover` alt player, kuyruk ve koleksiyon satırlarında ortaktır. Kapak yoksa, bozuksa veya image decode hata verirse mevcut neko notası, sıra numarası ve koleksiyon ikonu fallback olarak kalır. Playback, kuyruk üyeliği, native güncelleme onayı ve updater davranışı değişmez. Uygulama içi tam ekran Şimdi Çalınıyor görünümü bu PR'ın kapsamı dışındadır ve ayrı PR gerektirir.

Kabul kriterleri: `tests/id3-cover.test.ts` v2.2/v2.3/v2.4, syncsafe ve frame sınırlarını, UTF description terminator'larını, extended header'ı, frame-level unsynchronisation'ı, front-cover seçimini, magic ve boyut kontrollerini kapsar. `tests/cover-url-registry.test.ts` MIME ve exactly-once yaşam döngüsünü; `tests/track-cover.test.tsx` image, overlay, decode hatası ve fallback davranışını kapsar. `tests/app-persistence.test.tsx` player/kuyruk/koleksiyon gösterimini, ham `api.sync` argümanında `coverUrl` ve `blob:` bulunmadığını, restart sonrası yeniden üretimi ve URL revoke sayısını doğrular. `tests-runtime/electron-cover.spec.ts` gerçek 16×16 PNG decode'unu, blob CSP'yi, kapaksız fallback'ü, gerçek playback'i, kalıcı DTO temizliğini, process restart'ı, renderer/CSP hata kontrolünü ve 1280×720/1024×768 ekran görüntüleriyle taşma kontrollerini kapsar. Bu kriterler ilgili CI işleri başarılı olmadan doğrulanmış sayılmaz; merge, tag, release ve workflow dispatch ayrı açık onay gerektirir.

## Uygulama İçi Tam Ekran Şimdi Çalınıyor

Bu ayrı odaklı paket aynı `NowPlayingPanel` örneğini uygulama penceresi içinde genişletir; işletim sistemi fullscreen moduna geçmez, yeni pencere açmaz ve playback motorunu çoğaltmaz. Kompakt kök sınıfları korunur, genişletilmiş durumda `player-bar--fullscreen` eklenir. Şarkı bilgisi, kapak yüzeyi veya büyült düğmesi görünümü açar; yüzeye ikinci tık, **Kapat** veya **Escape** kompakt çubuğa döner. Şarkı kalmadığında genişletilmiş durum kapanır; genişletilmiş durum restart sonrasında geri yüklenmez.

Transport, seek, volume, mute, favori ve İstatistik kontrolleri aynı callback'leri kullanır ve yüzey toggle'ını tetiklemez. Genişletilmiş kök `dialog` ve `aria-modal` semantiği kazanır; başlangıç odağı Kapat düğmesine taşınır, Tab odağı player içinde tutulur ve kapatınca önceki odak restore edilir. Büyük kapak mevcut runtime `coverUrl` akışını kullanır, kapaksız nota fallback'ü korunur. Animasyon mevcut uygulama ve sistem reduced motion kurallarına dahildir. Native updater ve **Şimdi kur / Sonra** onayı değişmez.

Kabul kriterleri: `tests/fullscreen-player.test.tsx` yüzey ve düğme açılışını, ikinci tık/Escape/Kapat kapanışını, kontrol tıklamalarının toggle'dan ayrılmasını, büyük kapak propagasyonunu, dialog semantiğini ve odak yönetimini kapsar. `tests-runtime/electron-fullscreen.spec.ts` gerçek MP3 ve PNG decode'u ile 1280×720/1024×768 tam ekran geometrisini, taşma kontrollerini, gerçek playback ve favori akışını, seek/volume/İstatistik tıklamalarını, odak dönüşünü, reduced motion'ı, renderer hata kontrolünü ve ekran görüntülerini kapsar. Bu kriterler ilgili CI işleri başarılı olmadan doğrulanmış sayılmaz; merge, tag, release ve workflow dispatch ayrı açık onay gerektirir.
