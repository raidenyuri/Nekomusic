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

Kullanıcı ekstra ses formatlarını (FLAC, OGG, WAV), LRC söz desteğini ve ekolayzeri bu planın dışında bıraktı.

## Geliştirme Süreci Kuralı

Her stage kendi içinde tek odaklı, ayrı bir PR ile ilerler. Bir stage'in kapsamı dışındaki özellikler o PR'a eklenmez. Her özellik için test ve kabul kriteri tanımlanır; CI'daki hiçbir adım bypass edilmez.
