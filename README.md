# NekoMusic

Windows 11 için Türkçe arayüzlü, yerel müzik dosyalarını çalan masaüstü uygulaması.

## Amaç

NekoMusic, kullanıcıların bilgisayarlarındaki MP3 dosyalarını basit ve hızlı bir arayüzle çalmasını sağlayan yerel bir masaüstü uygulamasıdır. Geliştirme Vibe Work ve Vibe Code ile, derleme ve sürümleme GitHub Actions ile yapılır.

## Mevcut Durum

**v0.5.0 ile MP3 içindeki JPEG/PNG kapaklar çevrimdışı olarak alt player, kuyruk ve koleksiyon satırlarında gösterilir; kapak yoksa veya decode hatası olursa mevcut nota ve koleksiyon ikonları korunur. Kapaklar restart sonrasında MP3 byte'larından yeniden üretilir. Alt player yüzeyine tıklayınca aynı oynatıcı uygulama içi tam ekran Şimdi Çalınıyor görünümüne genişler; ikinci tık, Kapat veya Escape kompakt çubuğa döner. Transport, seek, ses, favori ve İstatistik kontrolleri görünümü değiştirmez, native Şimdi kur / Sonra onayı korunur.**

**v0.4.1 ile kullanıcı tarafından sağlanan neko ve müzik notası görseli uygulama logosu, pencere ikonu ve Windows masaüstü/kısayol ikonu olarak eklendi. Logo ve ikon varlıkları derleme öncesinde doğrulanır; mevcut playback, kitaplık, kuyruk, ayarlar ve native güncelleme onayı korunur.**

**v0.4.0 ile AMOLED siyah taban ve beş accent renk, Kuyruk/Listeler/Favoriler üç sekmesi ile alt çalma çubuğu ve Ayarlar içinden manuel güncelleme kontrolü eklendi. Mevcut ortak kitaplık, aktif kuyruk, favori/liste üyelikleri, MP3 kalıcılığı ve native kurulum onayı korunur.**

**v0.3.0 ile Kuyruk yeniden tasarlandı: önceki arama, sıralama, favori/liste filtreleri ve satır koleksiyon düğmeleri kaldırıldı. Çalma Akışı yalnızca aktif parçaları önceki/şimdi/sıradaki etiketleriyle gösterir; ok düğmeleri manuel sırayı değiştirir ve kuyruktan çıkarma kaydı silmez.**

**Ortak kitaplık eklendi: aktif kuyruk ile kitaplıkta kalan kayıtlar aynı koleksiyonda tutulur. `inQueue: false` kaydı aktif akıştan çıkarır ancak başlığı, içerik kimliği, koleksiyon üyelikleri ve MP3 kopyasını korur. Eski kayıtlarda alanın bulunmaması aktif anlamındadır.**

**Üç sekme ve alt çalma çubuğu eklendi: Kuyruk, Listeler ve Favoriler üstte yan yana durur; şarkı alanı ortada kendi içinde kayar ve oynatma kontrolleri en altta kalır. Favoriler sekmesi doğrudan favori detayını açar. Listeler’deki Tüm şarkılar, Favoriler kısayolu ve çalma listesi kartları mevcut koleksiyon akışını korur; tek parça Çal, Tümünü çal, Kuyruğa ekle ve üyelik araçları kullanılabilir.**

**Dinleme istatistikleri eklendi: gerçek playback olaylarından şarkı bazında çalma sayısı, dinleme süresi ve son çalma zamanı ölçülür ve yerel olarak korunur.**

**Kuyruk ve ses ayarları kalıcıdır: uygulama tamamen kapatılıp açıldığında şarkılar, current seçim, sıralama, ses düzeyi ve sessize alma durumu geri yüklenir; current şarkı otomatik çalmadan hazırlanır.**

**AMOLED accent paketi eklendi: yedi ayrı tema kaldırıldı; arayüz artık tek AMOLED siyah taban üzerinde Mor, Mavi, Pembe, Kırmızı ve Yeşil accent seçeneklerini kullanır. Renk seçimi semantik CSS değişkenleriyle uygulanır ve diğer ayarlarla birlikte uygulama yeniden başlatıldıktan sonra da korunur.**

**Minimal oynatma kontrolleri alt çubuğa taşındı: sol tarafta küçük kapak, şarkı ve favori; ortada ikonlu transport ile 4 px seek ve süreler; sağ tarafta ses ve istatistik bulunur. Oynat düğmesi 46×46, mod düğmeleri 36×36 ve ses satırı en fazla 180 px’tir. Tutamaç hover veya klavye odağında görünür; Tek modu ikon üzerindeki `1` rozetiyle gösterilir.**

**Sade geniş ekran yerleşimi tek kayan içerik ve kalıcı alt çubuk olarak güncellendi: pixel boş durum dekorları ve eski iki sütunlu panel düzeni kaldırıldı. Header ve içerik akışkan genişlikte varsayılan 16 px kenar boşluğu kullanır; player bar viewport’un en altını kaplar. Kuyruk boş durum ikonu 64 px olarak korunur.**

**Ayarlar ve görünüm paketi eklendi: Header’daki Ayarlar diyaloğu accent rengi, Rahat/Kompakt yoğunluk, Akışkan/Ortalanmış yerleşim ve Sistem/Azaltılmış hareket seçeneklerini sunar. Varsayılanlar mevcut akışkan 16 px yerleşimi korur; tercihler diğer ayarlarla birlikte kalıcıdır.**

**Klavye kısayolları eklendi: Space oynat/duraklat, Sol/Sağ 5 saniye sarma, Yukarı/Aşağı yüzde 5 ses, M sessize alma, F favori, N/P sonraki/önceki parça.**

**Türkçe Yardım eklendi: kullanım rehberi, kısayol tablosu, kalıcılık/gizlilik ve sorun giderme içerikleri erişilebilir bir diyalogda çalışır.**

**Accent dalga göstergesi eklendi: beş dekoratif çubuk yalnızca gerçek çalma sırasında hareket eder, duraklatınca statik kalır ve azaltılmış hareket tercihine uyar.**

**UI hareket paketi eklendi: sekme, panel, form ve dialog geçişleri 160 veya 180 ms sürer; yeni kuyruk satırları yumuşakça belirir. Kuyruk ekleme ve silmeyen çıkarma işlemleri anında, erişilebilir bir status mesajıyla geri bildirim verir. Kart ve düğmelerde hover yükselmesi ile press küçülmesi, cover notasında yalnız playing sırasında hafif hareket bulunur. Sistem veya uygulama içi Azaltılmış hareket tercihi bütün animasyon ve geçişleri kapatır.**

**Karışık çalma ve tekrar modları eklendi: shuffle görünür kuyruğu değiştirmeden ayrı bir oynatma sırası kullanır; tekrar Kapalı → Tümü → Tek döngüsünü izler ve iki mod da yeniden açılışta korunur.**

**Windows x64 portable exe eklendi (PR #15): electron-builder 26.18.1 sabitlendi; CI, gerçek NSIS wrapper ve paketlenmiş ASAR uygulamasını sentetik MP3 ile test ettikten sonra exe ve SHA-256 artifact'ı üretir.**

**Windows x64 NSIS setup exe eklendi (PR #16): kullanıcı bazlı tek tıklamalı kurulum masaüstü ve Başlat Menüsü kısayolları oluşturur; uninstaller kurulum dosyalarını ve kısayolları kaldırır, uygulama verilerini korur.**

**Otomatik güncelleme altyapısı eklendi (PR #17): kurulu ve imzalı NSIS uygulaması açılışta ve 6 saatte bir GitHub Releases'ı tarar, yeni stable sürümün tam setup dosyasını indirir ve kurulum öncesi Şimdi kur / Sonra onayı ister. İmzasız CI paketlerinde updater kapalıdır; imzalı iki sürümle uçtan uca güncelleme testi sertifika sonrası kalan doğrulamadır.**

**Ayrı imzasız otomatik güncelleme release yolu eklendi: normal CI paketlerinde updater kapalı kalır, yalnızca ayrılmış imzasız NSIS setup GitHub Releases'ı tarayabilir. Kurulum öncesinde açık imzasız uyarısı gösterilir ve varsayılan seçenek Sonra olur. Mevcut kurulum için bir kez elle bootstrap kurulumu, otomatik indirmeyi görmek için sonrasında daha yeni bir release gerekir.**

**Uygulama içi güncelleme kontrolü:** Ayarlar → Güncelleme bölümündeki **Güncellemeleri kontrol et** düğmesi mevcut updater'ı manuel tetikler. Tarama, indirme yüzdesi, hata ve indirilen sürüm durumu aynı diyalogda izlenir. **Kurulum onayını aç** düğmesi native **Şimdi kur / Sonra** penceresini yeniden açar; kurulum onaysız başlamaz. Portable, development ve updater'sız paketlerde düğme devre dışıdır ve nedeni gösterilir.

- Dosya ve klasör seçimi native Electron dialog ile main process'te yapılır. Main, seçim başına allowlist'li bir kayıt tutar; renderer yalnızca `selectionId + fileId` çifti ile **seçilmiş** dosyaların byte'larını dosya bazlı okuyabilir; keyfi path ile okuma yapılamaz. Klasör taraması recursive, deterministic sıralı ve symlink takipsizdir.
- Sürükle-bırak dosya ve klasör destekler; dosya okuması renderer web API'siyle (webkitGetAsEntry + File.arrayBuffer) yapılır. Ortak kitaplık ve aktif kuyruk yazması aynı typed queue IPC akışını kullanır.
- Favoriler `nekomusic.favorites.v1` yerel depolama anahtarında tutulur. Kalıcı şarkı kimliği dosya yolundan değil, byte içeriğinin SHA-256 hash'inden üretilir; aynı içerik dialog veya sürükle-bırak ile eklense de aynı favoriyi kullanır ve dosya yolu renderer'a sızmaz.
- Favoriler artık Kuyruk filtresi değil, üstteki ayrı Favoriler sekmesinin koleksiyon detayını yönetir; Listeler’deki Favoriler kartı aynı detayın kısayolu olarak korunur. Favori üyeliği aktif kuyruktan ve current seçimden bağımsızdır. Şarkı kuyruktan çıkarılsa favori kaydı ve MP3 kopyası silinmez.
- Çalma listeleri `nekomusic.playlists.v1` yerel depolama anahtarında tutulur. Liste adları, opak SHA-256 şarkı kimlikleri, başlıklar ve zamanlar saklanır; dosya yolu veya ham ses byte'ları yazılmaz. Aynı içerik bir listeye iki kez eklenemez.
- Çalma listesi kartı, liste detayını Listeler içinde açar. Üyelik ekleme/çıkarma, yeniden adlandırma ve onaylı silme burada yapılır. Tek parça Çal, Tümünü çal ve Kuyruğa ekle işlemleri içerik kimliğini kullanır; şarkının aktif kuyruktan çıkarılması liste üyeliğini silmez.
- Listeler sekmesi Tüm şarkılar, Favoriler kısayolu ve çalma listelerini 44 px ikonlu kartlar, şarkı sayıları ve + Yeni liste düğmesiyle gösterir. Kuyruk/Listeler/Favoriler sekmeleri ok, Home ve End tuşlarıyla gezinilebilir; sekme okları global seek kısayolunu tetiklemez. Kart koleksiyon detayı Listeler içinde açılır. Ayrı Favoriler sekmesi doğrudan favori detayını açar; Listelere dön düğmesi kartları geri getirir ve odağı Listeler sekmesine verir.
- Çalma Akışı listesindeki dekoratif dikey kuyruk çizgisi kaldırılmıştır; satır işaretleri ve kuyruk davranışı korunur. Tüm şarkılar kartı, koleksiyon başlığı ve kitaplık satırları 20 px çift nota simgesi kullanır, 44 px kart ikon çerçevesi değişmez.
- Dinleme istatistikleri `nekomusic.statistics.v1` anahtarında opak SHA-256 içerik kimliği, başlık, çalma sayısı, milisaniye ve son çalma zamanı olarak saklanır; dosya yolu veya ham ses verisi yazılmaz. Süre yalnızca ardışık `playing` durumlarındaki gerçek `currentTime` ilerlemesinden ölçülür. Duraklatma sayılmaz, büyük seek sıçramaları eklenmez, pause/resume yeni çalma sayılmaz, ended sonrası tekrar çalma sayılır.
- İstatistik yazmaları 5 saniyeye seyreltilir; oynatma başlangıcı, segment sonu, `pagehide` ve unmount sırasında son kayıt yazılır. Alt çalma çubuğundaki kompakt İstatistik açılır bölümü toplamları ve şarkı bazında kayıtları çubuğun üzerinde gösterir.
- **Ortak kitaplık ve aktif kuyruk kalıcılığı main process'teki `QueueStore` ile sağlanır.** Birleşik kayıt meta verisi ve her kitaplık kaydının MP3 kopyası Electron `userData` altındaki `queue-v1` klasöründe tutulur. Bu, orijinal dosyaların değişmesinden bağımsız bir anlık görüntüdür; aynı içerik ayrı kayıtlarda tekrar eklendiyse her kayıt için ayrı kopya bulunur. Kuyruktan çıkarmak yalnızca `inQueue: false` yazar, kaydı ve kopyayı silmez. Depolama alanı kullanımı bu nedenle aktif kuyrukta olmayan kitaplık şarkılarını da kapsar.
- Renderer'a orijinal veya önbellek dosya yolu verilmez. Preload yalnızca opak kuyruk ID'siyle `load/read/sync/clear` işlemlerine izin verir; main rastgele dosya adları, allowlist, sıkı DTO doğrulaması, sıralı işlemler ve atomik metadata yazımı kullanır. Restore sırasında her MP3'ün SHA-256 içeriği yeniden doğrulanır; okunamayan veya hash uyuşmayan kayıt atlanır ve Türkçe uyarı gösterilir.
- Ses düzeyi, sessize alma, accent, yoğunluk, yerleşim, hareket, karışık çalma ve tekrar modu `nekomusic.settings.v1` altında, ortak kitaplık kayıtları, aktif kuyruk sırası ve current ise main deposunda korunur. Accent, mod ve görünüm alanlarından önceki kayıtlar geriye dönük uyumlulukla Mor accent, shuffle kapalı, repeat `off`, Rahat yoğunluk, Akışkan yerleşim ve Sistem hareket tercihi sayılır. Tek AMOLED siyah taban yüzey, kontrol ve metin renklerini sabit tutar; Mor, Mavi, Pembe, Kırmızı ve Yeşil yalnızca accent değişkenlerini değiştirir. Eski tema kayıtları okuma sırasında accent’e eşlenir ve sonraki yazmada `theme` alanı kaldırılır; CSS invert/filter kullanılmaz. Açık koleksiyon ve seçili sekme oturuma özgüdür. Eski title sıralamaları restore'da manuel `added` sırasına normalize edilir; mevcut `added` dizi sırası korunur, böylece ok ile yapılan manuel sıralama restart sonrasında da kalır. Yeniden açılışta current şarkının çalma konumu sıfırdır ve otomatik oynatma yapılmaz. Kalıcı yazma hatası durumunda oturum içi çalma ve ayar değiştirme sürer ancak uyarı bunun yeniden açıldığında geri gelmeyebileceğini açıkça belirtir.
- **Karışık çalma** yalnızca aktif kuyruk kayıtlarını kullanır ve current parçayı ilk tutarak diğer aktif ID'ler için Fisher-Yates sırası üretir; Çalma Akışı'nın manuel sırası, current seçim veya çalma durumu bu işlemle değişmez. Sonraki/önceki düğmeleri, N/P kısayolları ve otomatik `ended` geçişi aynı gizli sırayı kullanır. Elle parça seçimi mevcut sıra içindeki konumu taşır; aktif kuyruk içeriği değişince veya shuffle yeniden açılınca sıra kurulur. Kitaplıkta kalan inactive kayıtlar oynatma ve navigasyona girmez.
- **Tekrar modu** `off → all → one → off` döngüsüdür. Tümü sonraki ve önceki yönde, tek parçalık kuyruk dahil, başa/sona sarar. Tek yalnızca gerçek `ended` olayında aynı kuyruk kaydını baştan ve autoplay ile yükler; manuel sonraki/önceki düğmeleri ve N/P kısayolları bu modda normal sınırları korur. Kontroller şarkı veya callback yokken disabled kalır; shuffle `aria-pressed`, repeat dinamik Türkçe etiketi ve `data-repeat` ile durumunu açıklar.
- **Minimal oynatıcı kontrolleri** yalnızca sunumu değiştirir. Seek input'u sürelerden önce gelir, 4 px çizgi 20 px hit area içinde kalır ve tutamaç hover/focus ile belirir. Karışık/tekrar düğmeleri ikonludur; erişilebilir adlar, `aria-pressed`, `data-repeat`, title ve callback'ler korunur. Tek modundaki `1` rozeti CSS `::after` içeriğidir. Ses etiketi `sr-only` kalır, gerçek yüzde değeri görünür ve satır 180 px ile sınırlanır. Varsayılan ikincil düğmeler 36 px, oynat düğmesi 46 px olur; 480 px altındaki ekranda bunlar sırasıyla 34 px ve 42 px'e iner.
- Klavye kısayolları `input`, `textarea`, `select` ve contenteditable alanlarında, değiştirici tuşlarla ve dialog/geri yükleme meşgulken çalışmaz. Odaklı `button`, bağlantı, `summary` veya `role="button"` üzerindeki Space doğal davranışını korur, böylece çift aktivasyon olmaz. Yalnızca sarma ve ses komutları tuş tekrarını kabul eder. Parça komutları current şarkı ve kuyruk sınırlarına göre uygulanır; ses ve sessize alma ayarları şarkı yokken de değiştirilebilir.
- Yardım diyaloğu Türkçe başlangıç, oynatma modları/dalga, kısayol, favori/liste/renk/istatistik, kalıcılık/gizlilik ve sorun giderme içerikleri sunar. Açılışta Kapat düğmesine odaklanır, Tab odağını içinde tutar, Escape/arka plan/Kapat ile kapanır ve önceki odağı geri verir. Yardım açıkken müzik çalmaya devam eder ancak arkadaki global kısayollar engellenir. Diyalog AMOLED tabanı ve seçili accent’in semantik renklerini kullanır ve küçük ekranda kendi içinde kayar.
- Ayarlar diyaloğu accent’i Header’daki hızlı Renk seçiciyle eşitler; Rahat/Kompakt yoğunluk yalnızca aralık değişkenlerini, Akışkan/Ortalanmış yerleşim yalnızca genişlik ve kenar boşluğu değişkenlerini değiştirir. Sistem hareket tercihi mevcut `prefers-reduced-motion` kuralını izler, açık Azaltılmış hareket seçimi sistemden bağımsız olarak dalga, panel, bildirim, kapak ve press animasyonları ile geçişlerin tümünü kapatır. Güncelleme bölümü manuel tarama, canlı indirme durumu ve native kurulum onayı akışını sunar. Dialog açılışta Kapat düğmesine odaklanır, Tab odağını içinde tutar, Escape/arka plan/Kapat ile kapanır ve önceki odağı geri verir. Ayarlar açıkken müzik çalmaya devam eder ancak arkadaki global kısayollar engellenir; yazma hatası diyalog içinde gösterilir.
- Cover alanındaki beş accent renkli çubuk dekoratif bir çalma göstergesidir, ses frekansı ölçmez. Yalnızca playback engine durumu `playing` iken CSS animasyonu çalışır; ready, paused, ended ve error durumlarında çubuklar statik desenlerine döner. `prefers-reduced-motion: reduce` tercihinde aktif durumda bile animasyon uygulanmaz. Gösterge `aria-hidden` olduğu için aynı durumu metin olarak sunan oynatma arayüzüne gereksiz tekrar eklemez.
- Medya kaynağı Blob/object URL'dir (`src/renderer/src/queue/object-urls.ts` registry). Her URL bir ortak kitaplık kaydına aittir. Kayıdın aktif kuyruktan çıkarılması URL'yi revoke etmez; current kayıt çıkarılırsa önce engine `clear()` ile eski kaynaktan ayrılır. Kitaplıkta kalan kayıt Listeler üzerinden yeniden çalınabilir. Unmount'ta önce engine temizlenir, sonra aktif ve inactive bütün kayıtların URL'leri tam olarak bir kez revoke edilir.
- Preload API'si minimal ve typed'dır (`window.neko.files`: selectFiles/selectFolder/readFile/releaseSelection; `window.neko.queue`: load/read/sync/clear; `window.neko.update`: getState/checkForUpdates/installUpdate/subscribe; `version: 'stage-5'`). Update köprüsü yalnızca doğrulanmış durum DTO'sunu ve sınırlı komutları taşır; doğrudan `autoUpdater` veya dosya yolu expose etmez. Electron güvenlik varsayılanları (`sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`) ve merkezi navigation/window-open korumaları değişmedi.
- CSP: production `index.html` ve development CSP'de yalnızca `media-src`'ye `blob:` eklendi; `script-src`, `style-src`, `connect-src` gevşetilmedi. `blob:` medya kaynağı gerçek playback ile CI'da doğrulanır.
- Favoriler, çalma listeleri, dinleme istatistikleri, kuyruk/ayar kalıcılığı, tek AMOLED taban ve beş accent renk, klavye kısayolları, Türkçe Yardım, accent dalga göstergesi ve ek oynatma modları uygulanmıştır. Dokuz aşamalık planın tüm maddeleri PR #15 ile tamamlanmıştır; Windows portable exe derlemesi de gerçek paketlenmiş uygulama testinden geçmiştir.

**Kanıt notları:** v0.5.0 kabul kriterleri birim, App, gerçek Electron ve tam process restart testlerinde tanımlıdır; merge öncesi `check`, `runtime-smoke`, `portable` ve `installer` CI işlerinin başarılı olması zorunludur. Testler sentetik MP3 fixture'ları ve gerçek HTMLAudioElement kullanır. **Duyulabilir speaker çıktısı doğrulanmadı**, bu doğrulama laptop kabul testine aittir. Native dosya dialog'ları da gerçek Windows laptop'ta manuel kabul testiyle ayrıca doğrulanacaktır; CI'da native dialog otomasyonu çalıştırılmaz. Önceki sürümlerin ayarlar, klavye, Yardım, dalga, oynatma modu, portable ve installer kanıtları ilgili bölümlerde korunur.

**AMOLED accent kabul kriterleri:** beş accent’in root dataset, hesaplanan CSS rengi, siyah `body` arka planı, kalıcılığı ve process restart davranışı birim, App ve Electron testlerinde tanımlıdır; 1280×720 ve 1024×768 taşma kontrolleri ile eski tema kaydı eşlemeleri de kapsamdadır. Merge öncesi ilgili CI işlerinin başarılı olması gerekir.

**Minimal kontrol kabul testi:** `tests/now-playing-panel.test.tsx` sürelerin seek input'undan sonra geldiğini, mod düğmelerinin görünür metin yerine erişilebilir ad taşıdığını, ses etiketinin `sr-only` olduğunu ve yüzde değerinin korunduğunu kontrol eder. `tests-runtime/electron-playback.spec.ts` gerçek Electron'da 1280×720 ve 1024×768 için DOM geometrisini, computed CSS değişkenleriyle 4 px çizgiyi ve gizli/hover tutamaç durumlarını, ikon ve oynat düğmesi boyutlarını, 180 px ses satırı sınırını, hover öncesi/sonrası gerçek element görüntülerinin farkını ve yatay taşma olmamasını doğrular. `tests-runtime/electron-smoke.spec.ts` iki slider'ın görünür ve erişilebilir adlandırılmış olduğunu ayrıca `sr-only` etiketlerini kontrol eder. `tests-runtime/electron-playback-modes.spec.ts` Tek modundaki CSS rozetinin computed content değerini `"1"` olarak doğrular; mevcut oynatma modu ve sınır testleri korunur.

**Üç sekme ve alt çalma çubuğu kabul testi:** `tests/player-layout.test.tsx` ayrı Favoriler sekmesini, Listeler detayından geri dönüşü, üç sekmenin ok/Home/End gezinmesini ve alt player bölgelerini kontrol eder. `tests/app.test.tsx` player'ın `main` dışında ve içerik sonrası konumlandığını, sekme değişiminde aynı player örneğinin korunduğunu doğrular. `tests-runtime/electron-player-layout.spec.ts` gerçek Electron'da sentetik MP3'lerle kuyruğun kendi içinde kaymasını, 1280×720 ve 1024×768'de player'ın viewport altında sabit kalmasını, üç sekmeyi, Favoriler akışını ve İstatistik popup geometrisini ekran görüntüleriyle doğrular. `tests-runtime/electron-smoke.spec.ts` tam genişlikli alt player ve içerik/player geometrisini; mevcut taşma kontrollerini korur. Bu kriterler CI'da çalıştırılmadan doğrulanmış sayılmaz.

**Ayarlar kabul testi:** `tests/settings.test.ts` eski v1 kayıtlarının Rahat/Akışkan/Sistem varsayılanlarıyla okunmasını ve geçersiz görünüm değerlerinin reddini kapsar. `tests/settings-dialog.test.tsx` ve `tests/app-settings.test.tsx` kontrolleri, patch üretimini, odak tuzağını, Escape/Kapat/arka plan davranışını, global kısayol izolasyonunu, yazma hatasını ve yeniden mount kalıcılığını doğrular. `tests-runtime/electron-settings.spec.ts` gerçek Electron’da varsayılan akışkan geometriyi, 1600×900’de Ortalanmış 1320 px içeriği ve 1264 px header’ı, Kompakt computed aralıklarını, sistemden bağımsız azaltılmış hareketi, 1280×720/1024×768 diyalog taşma kontrollerini ve tam process restart sonrası kalıcılığı kapsar; üç ekran görüntüsü üretir.

**UI hareket kabul testi:** `tests/queue-feedback.test.ts` aktif üyelik farkını, current/sıra/metadata sessizliğini ve Türkçe mesajları kapsar. `tests/app-stage4.test.tsx` ekleme ve çıkarma bildiriminin anında görünmesini, satırın hemen kalkmasını ve ortak kitaplık kaydının korunduğunu doğrular. `tests/playback-wave.test.tsx` ve `tests/ui-shell.test.tsx` playing/pause durum eşlemesini ve erişilebilir status işaretini kapsar. `tests-runtime/electron-wave.spec.ts` gerçek Electron’da panel, satır ve bildirim animasyonlarını, cover ve dalga hareketini, pause sonrasında transform değerinin sabit kaldığını, silmeyen çıkarmayı ve sistem reduced-motion altında bütün animasyonların `none` olmasını ölçer. `electron-library-cards.spec.ts` 180 ms panel geçişlerini ve kart ve düğme hover/press computed transform değerlerini; `electron-settings.spec.ts` dialog geçişini ve uygulama içi reduce seçiminin sistem tercihinden bağımsız olarak bütün animasyonları kapattığını doğrular.

**Görsel sadeleştirme kabul testi:** `tests/ui-shell.test.tsx` tek şarkılı listenin yalnız `queue-list` sınıfını taşıdığını; `tests/playlists-panel.test.tsx` çift nota SVG yolunu, iki circle öğesini, viewBox değerini ve `aria-hidden` durumunu doğrular. `tests-runtime/electron-wave.spec.ts` gerçek Electron’da tek şarkılı listede computed `::before.content` değerinin `none` olduğunu ölçer. `tests-runtime/electron-library-cards.spec.ts` 44×44 kart ikon çerçevesini, 20×20 SVG geometrisini, iki circle öğesini ve dekoratif erişilebilirlik işaretini doğrular.

**Ortak kitaplık ve Çalma Akışı kabul testi:** `tests/queue.test.ts` aktif/inactive ayrımını, silmeyen çıkarmayı, yeniden etkinleştirmeyi, koleksiyon ekleme/değiştirme ve aktif kayıtlar arasında navigasyonu kapsar. `tests/queue-persistence.test.ts` ve `tests/queue-store.test.ts` eski kayıt uyumluluğunu, strict DTO doğrulamasını ve inactive MP3 byte'larının restart sonrası korunduğunu kapsar. `tests/favorites-panel.test.tsx`, `tests/playlists-panel.test.tsx` ve `tests/ui-shell.test.tsx` kart detaylarını, Listeler içinde kalmayı, eksik ses davranışını, içerik kimliğini ve kaldırılan Kuyruk kontrollerini kapsar. `tests/app-stage4.test.tsx` ve `tests/app-persistence.test.tsx` gerçek App durumunda koleksiyon çalma, kuyruk bağımsızlığı, object URL korunumu, legacy sıralama normalizasyonu ve yeniden mount kalıcılığını kapsar.

**Gerçek Electron kabul testi:** `tests-runtime/electron-library-cards.spec.ts` Tüm şarkılar/Favoriler/liste kartlarını ve detay kapsamasını; `electron-favorites.spec.ts` silmeyen çıkarmayı, reload sonrası üyeliği ve kitaplıkta kalan byte'ın gerçek playback'ini; `electron-playlists.spec.ts` üyelik ile Kuyruğa ekle/Tümünü çal sıra farkını; `electron-persistence.spec.ts` üç Electron process'i boyunca ortak kitaplık, aktif current, ayarlar, MP3 byte'ları ve gerçek çalmayı kapsar. 1280×720 ve 1024×768 ekran görüntüleri ile yatay taşma kontrolleri de acceptance kapsamındadır.

**Portable kabul testi:** `tests-runtime/electron-portable.portable.ts`, üretilen exe’yi doğrudan başlatır ve NSIS wrapper’ın açtığı iç Electron process’ine Chromium ile Node inspector CDP bağlantıları kurar. `_electron.launch` dış wrapper’a bağlandığı için kullanılmaz; unpacked uygulama portable gibi kabul edilmez. `app.isPackaged`, ASAR uygulama yolu, iç Electron process'i ve NSIS'in `PORTABLE_EXECUTABLE_FILE`/`PORTABLE_EXECUTABLE_DIR` değerleri birlikte zorunludur. APPDATA, LOCALAPPDATA ve TEMP çevre değişkenleri testin geçici köküne yönlendirilir; Electron’un desteklenen `--user-data-dir` anahtarıyla userData ve sessionData da aynı köke izole edilir. Windows known-folder `appData` değerinin değiştiği varsayılmaz. userData, sessionData ve paket açılımı doğrulanmadan hiçbir kuyruk veya localStorage temizliği yapılmaz. Test ayrıca preload, gerçek MP3 metadata ve currentTime ilerlemesi, çalarken accent dalga animasyonu, pause, dinleme istatistiği, favori, shuffle/repeat, reload kalıcılığı, 1280×720 ekran görüntüsü ve renderer hatası olmamasını kontrol eder. Kapanışta wrapper’ın çıkması ve geçici paket klasörünü silmesi de doğrulanır. Duyulabilir speaker çıktısı yine kapsam dışındadır.

**Installer kabul testi:** `tests-runtime/electron-installer.installer.ts`, gerçek setup exe’yi `/S /currentuser /D=...` ile temiz Windows CI kullanıcısına kurar. Kurulu `NekoMusic.exe`, `resources/app.asar`, tek uninstaller ve masaüstü ile Başlat Menüsü kısayollarının hedefleri doğrulanır. Paketlenmiş uygulama izole `--user-data-dir` ile açılır; gerçek sentetik MP3 metadata/currentTime, accent dalga, pause, istatistik ve favori akışı ile 1280×720 ekran görüntüsü kontrol edilir. Uygulama kapatıldıktan sonra kurulu dosyaların ve kısayolların kaldığı, sessiz uninstaller sonrasında kurulum klasörü ile iki kısayolun silindiği doğrulanır. `installation-facts.json` kurulum yollarını, kısayol hedeflerini, `secureUpdateConfigPresent` değerini ve kaldırma sonuçlarını artifact kanıtı olarak kaydeder. Test yalnızca benzersiz geçici kurulum ve profil köklerini kullanır; temizlik yalnızca doğrulanmış test yollarını kapsar. Duyulabilir speaker çıktısı kapsam dışındadır.

## Otomatik Güncelleme

- Güncelleme denetleyicisi yalnızca paketlenmiş, portable olmayan Windows NSIS kurulumunda `signed` veya ayrılmış `unsigned` config moduyla başlar. Development, portable, normal CI paketleri ve CI smoke testleri GitHub Releases'a istek atmaz.
- İlk tarama uygulamanın hazır olmasından 10 saniye sonra, sonraki taramalar uygulama açıkken 6 saatte bir yapılır. Yalnızca stable ve daha yeni sürümler kabul edilir; prerelease ve downgrade kapalıdır.
- Ayarlar → Güncelleme → **Güncellemeleri kontrol et** aynı denetleyiciyi manuel çağırır; arka plan zamanlaması korunur. Main process `disabled | idle | checking | downloading | downloaded | error` durumunu, sürümü, ilerlemeyi ve native onay penceresinin açık olup olmadığını validated DTO ile yayınlar. Renderer yalnızca bu durumu gösterir ve sınırlı komutları çağırır.
- İndirme tamamlandığında Ayarlar'da **Kurulum onayını aç** düğmesi görünür. Bu düğme dosyayı doğrudan çalıştırmaz; mevcut native **Şimdi kur / Sonra** security prompt'unu yeniden açar. Native onay hata verirse indirilen sürüm korunur ve onay yeniden denenebilir. Updater'sız paketlerde manuel komutlar da etkisizdir.
- `electron-updater` yeni sürümün **tam NSIS setup exe** dosyasını otomatik indirir. Differential download ve web installer kapalıdır. İndirme tamamlanınca native **Şimdi kur / Sonra** diyaloğu açılır. `autoInstallOnAppQuit: false` olduğu için uygulamanın normal kapatılması sessiz kurulum yapmaz. Sonra seçeneği kurulum başlatmaz ve aynı oturumda indirilen sürüm için onay bir sonraki periyotta yeniden istenir.
- İmzalı mod önceki güvenlik kapısını korur. Pinned `electron-builder` 26.18.1, `verifyUpdateCodeSignature: true` değerini `app-update.yml` içine yazmaz; indirilen setup'in Authenticode doğrulamasını aktive eden metadata dolu top-level `publisherName` değeridir. Nested, yinelenen veya boş publisher değerleri reddedilir.
- İmzasız mod yalnızca `electron-builder.unsigned.yml` ve ona bağlı `scripts/unsigned-after-pack.cjs` ile üretilen pakette açılır. Builder 26.18.1 false değerini kendiliğinden yazmadığı için hook, sistem `afterPack` yazımından sonra tek top-level `verifyUpdateCodeSignature: false` ekler. Doğru GitHub provider/owner/repo ve publisherName yokluğu birlikte zorunludur. Normal CI config'i bu hook'u içermez ve provider-only config `disabled` modda kalır.
- Pinned `electron-updater` 6.8.12 false alanını doğrudan okumaz; `publisherName` yoksa imza doğrulamasını atlar. Bu nedenle imzasız mod yayıncı doğrulaması **yapmaz**. İndirme onayında açık Authenticode uyarısı gösterilir, varsayılan düğme **Sonra** olur. SHA-256 ve SHA-512 değerleri bütünlük kontrolüdür, yayıncı kimliği kanıtı değildir.
- Manuel `.github/workflows/windows-release.yml` akışı imzalı yolu değiştirmez; main üzerinde açık dispatch, sertifika secret'ları, geçerli Authenticode, güvenli metadata ve imzalı installer testi olmadan tag veya release oluşturmaz.
- Ayrı `.github/workflows/windows-unsigned-release.yml` akışı yalnızca elle dispatch ile çalışır ve her çalıştırmada `confirm_unsigned: true` risk onayı ister. Main, package/workflow sürüm eşitliği, lint/typecheck/test/build, setup ve iç exe için `NotSigned`, imzasız update metadata, `latest.yml`, gerçek installer smoke testi ve SHA-256 kontrolleri geçmeden tag veya GitHub Release oluşturmaz. PR merge olmak bu workflow'u çalıştırmaz.
- Mevcut 0.2.0 kurulumunun provider-only config'i eski binary içinde updater'ı başlatmaz. Yeni ayrılmış imzasız setup **bir kez elle kurulmalıdır**. Sonraki otomatik indirmeyi görmek için `package.json` sürümü yükseltilmiş daha yeni bir release yayınlanmalı ve kurulum yine kullanıcı onayına bağlı kalmalıdır.

**Doğrulama sınırı:** Birim testleri zamanlama, tarama politikası, Şimdi kur/Sonra davranışı, config modları, afterPack işaretinin tekilliği ve imzasız onay uyarısını kapsar. Installer CI işi normal setup'in `disabled`, ayrı imzasız setup'in kurulum içinde `unsigned` modda olduğunu gerçek Windows kurulum/kaldırma akışıyla kontrol eder. Henüz iki farklı release ile gerçek feed → indirme → kurulum uçtan uca testi çalıştırılmadı; önce manuel bootstrap, sonra daha yeni bir release gerekir. Sertifika secret'ları olmadığı için imzalı iki sürüm E2E testi de ayrıca tamamlanmamıştır.

**Uygulama içi güncelleme kabul kriterleri:** `tests/update-controller.test.ts` manuel ilerleme, güncel/hata durumu, native onay kilidi ve onay hatası sonrası yeniden denemeyi; `tests/update-ipc.test.ts` sınırlı kanalları ve yaşayan pencere yayınını; `tests/update-settings.test.tsx` disabled paketi, progress UI'ı, IPC hatasında retry'yi ve imzasız kurulum onayını kapsar. `tests-runtime/electron-settings.spec.ts` ve `electron-installer.installer.ts` development/CI paketinde preload üzerinden güvenli `disabled` DTO döndüğünü kontrol eder. Bu kriterler ilgili CI işleri başarılı olmadan doğrulanmış sayılmaz; gerçek feed → indirme → kurulum E2E sınırı yukarıdaki gibi devam eder.

## Teknolojiler

- **Electron** — masaüstü kabuğu
- **React** — arayüz (renderer)
- **TypeScript** (strict mod) — tüm katmanlar
- **electron-vite** — main, preload ve renderer derlemesi
- **electron-builder 26.18.1** — Windows x64 portable ve kalıcı NSIS setup paketlemesi (exact pin)
- **electron-updater 6.8.12** (exact pin): GitHub Releases taraması, tam setup indirme, imzalı modda Authenticode doğrulaması ve açık imzasız mod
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
| `npm run build:portable` | Build sonrası Windows x64 portable exe’yi `release/` altında üretir; publish yapmaz |
| `npm run build:installer` | Build sonrası kullanıcı bazlı Windows x64 NSIS setup exe’yi `release/` altında üretir; publish yapmaz |
| `npm run build:release` | Yalnızca manuel imzalı release akışında `electron-builder.release.yml` ile setup ve update metadata üretir; publish yapmaz |
| `npm run build:unsigned-release` | Ayrı `electron-builder.unsigned.yml` ile imzasız auto-update setup ve metadata üretir (`release-unsigned/`); publish yapmaz |
| `npm run typecheck` | TypeScript tip kontrolü yapar |
| `npm run lint` | ESLint kontrolü yapar |
| `npm run test` | Vitest testlerini çalıştırır |
| `npm run test:runtime` | Playwright ile gerçek Electron runtime smoke testini çalıştırır |
| `npm run test:portable` | Ayrı config ile yalnızca CI’da, `NEKOMUSIC_PORTABLE_EXE` verilen gerçek portable exe’yi test eder |
| `npm run test:installer` | Ayrı config ile yalnızca CI’da, `NEKOMUSIC_INSTALLER_EXE` verilen setup exe’yi kurar, çalıştırır ve kaldırır |
| `npm run check` | lint + typecheck + test + build'i sırayla çalıştırır |

Node sürümü `.nvmrc` dosyasında tanımlıdır (v22 LTS). Windows x64 üzerinde `npm run build:portable` portable, `npm run build:installer` normal setup, `npm run build:unsigned-release` ise ayrı imzasız auto-update setup exe üretir; üçü de önce `npm ci` ister. `test:portable` ve `test:installer` bilerek yalnız temiz CI runner'da çalışır; sırasıyla `NEKOMUSIC_PORTABLE_EXE` ve `NEKOMUSIC_INSTALLER_EXE` zorunludur, geliştirme bilgisayarındaki gerçek uygulama verisine ve kısayollarına dokunmaz.

CI'da üretilen portable ve normal setup exe dosyaları imzasızdır; normal setup paketindeki updater provider-only config nedeniyle `disabled` modda kapalıdır. Ayrı `nekomusic-unsigned-auto-update-installer` artifact'ı ise açık imzasız updater modunu içerir ve Windows SmartScreen uyarısı gösterebilir. Artifact ile birlikte verilen `.sha256` dosyası indirilen dosyanın bütünlüğünü kontrol eder, yayıncı kimliğini kanıtlamaz. Bit-for-bit deterministic binary vaat edilmez; bağımlılıklar exact pin ve lockfile ile sabitlenir. İmzalı setup yalnızca manuel imzalı release akışında, sertifika ve tüm kontroller sağlandığında üretilir.

## Mimari

Proje, Electron'un üç süreç katmanına ayrılır:

```
src/
├── main/       # Pencere/güvenlik, native dialog'lar, scoped seçim registry'si,
│               #   QueueStore kalıcı kuyruk, MP3 önbelleği ve update denetleyicisi
├── preload/    # contextBridge ile typed files, queue ve update API köprüleri
├── shared/     # Main/preload/renderer arasında kuyruk/update DTO'ları ve doğrulama
└── renderer/   # React arayüzü (Vite ile derlenir)
    └── src/
        ├── playback/  # Oynatma motoru: engine, HTML audio adapter, React hook
        ├── queue/     # Kuyruk mantığı, object URL registry, sürükle-bırak
        ├── library/   # Dosya içeriğinden kalıcı şarkı kimliği
        ├── favorites/  # Favori veri modeli ve yerel depolama
        ├── playlists/  # Çalma listesi veri modeli ve yerel depolama
        ├── statistics/ # Playback örneklerinden dinleme istatistikleri
        ├── settings/  # Ses, accent, görünüm, shuffle/repeat ve update durumu
        └── shortcuts/ # Saf klavye komutu çözümleyici
```

- **main**: Pencere oluşturma ve uygulama yaşam döngüsü. Güvenlik varsayılanları: `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity` açık. Yeni pencere açma ve uygulama dışına navigasyon varsayılan olarak engellenir. Production içeriği için `index.html` içinde bir Content Security Policy tanımlıdır. Native dosya/klasör dialog'ları ve recursive tarama `selectionId + fileId` allowlist'i kullanır (`src/main/files.ts`). `QueueStore` ise kuyruk meta verisini atomik yazar, MP3 kopyalarını yalnızca kendi `userData/queue-v1/items` klasöründeki rastgele adlarla tutar ve renderer'a path açmaz (`src/main/queue-store.ts`). `src/main/update-controller.ts` güncelleme zamanlamasını, durum makinesini ve kullanıcı onayını main process'te tutar. `src/main/update-ipc.ts` yalnızca validated durum DTO'sunu ve `getState`, `checkForUpdates`, `installUpdate` komutlarını açar; kurulum yine native onaydan geçer.
- **preload**: `window.neko` üzerinden minimal ve typed API expose eder: `version`, `files` (`selectFiles`, `selectFolder`, `readFile`, `releaseSelection`), `queue` (`load`, `read`, `sync`, `clear`) ve `update` (`getState`, `checkForUpdates`, `installUpdate`, `subscribe`). Dosya sistemi path'i, kabuk komutu, doğrudan `autoUpdater` veya doğrudan `ipcRenderer` erişimi yoktur.
- **renderer**: React bileşenleri. Yalnızca preload üzerinden expose edilen API'ye erişebilir. Medya kaynağı Blob/object URL'dir ve kuyruk girdilerine ait URL'ler exactly-once revoke edilir. Favoriler, çalma listeleri, dinleme istatistikleri ve ses ayarları localStorage'da yalnızca gerekli meta veriyi saklar; orijinal dosya yolu yazılmaz. Ham MP3 kopyaları localStorage'da değil, main process'in kuyruk deposundadır.

## CI

`.github/workflows/ci.yml`, her pull request'te ve `main` branch'ine yapılan push'larda çalışır:

- **check (ubuntu-latest):** `.nvmrc` dosyasındaki Node sürümüyle `npm ci`, lint, typecheck, test ve build adımlarını sırayla çalıştırır.
- **runtime-smoke (windows-latest):** build sonrası `npm run test:runtime` ile gerçek Electron uygulamasını başlatır, arayüz kabuğunu, preload API'sini, özellikleri ve 1280×720 ile 1024×768 çözünürlüklerinde yatay taşma olmadığını doğrular. Ekran görüntülerini `nekomusic-runtime-screenshots` artifact'ı olarak yükler.
- **portable (windows-latest):** `npm ci` ve `npm run build:portable` ile Windows x64 NSIS portable exe üretir. Tam olarak bir exe ve en az 25 MiB boyut zorunludur; SHA-256 hesaplanıp `.sha256` dosyası yazılır. Ardından `npm run test:portable` gerçek NSIS wrapper ve paketlenmiş ASAR uygulamasını izole kullanıcı verisiyle test eder. Başarılı iş `nekomusic-windows-portable` artifact'ında exe + checksum, `nekomusic-portable-smoke-screenshots` artifact'ında 1280×720 çalma ekran görüntüsü üretir. Test başarısızsa exe artifact'ı yüklenmez.

- **installer (windows-latest):** Önce `npm run build:installer` ile normal Windows x64 one-click, per-user NSIS setup üretir ve gerçek kurulum/kaldırma testinde `updateConfigMode: disabled` değerini zorunlu kılar. Ardından `npm run build:unsigned-release` ile ayrı paketi derler; setup ve iç exe'nin `NotSigned`, tek `verifyUpdateCodeSignature: false`, doğru GitHub provider'ı, publisherName yokluğu ve `latest.yml` değerlerini doğrular. İkinci gerçek kurulum testinde kurulum içindeki modun `unsigned` olmasını zorunlu kılar. Artifact'lar `nekomusic-windows-installer`, `nekomusic-unsigned-auto-update-installer` ve ilgili smoke ekran görüntüsü/kanıt paketleridir. İlgili test başarısızsa setup artifact'ı yüklenmez.

Portable ve installer job'lar `--publish never` kullanır. Herhangi bir release, tag veya otomatik yayın oluşturmaz. İmzalı ve imzasız yayın akışları bu CI'dan ayrıdır, yalnızca main üzerinde açık elle dispatch ve kendi doğrulama kapılarıyla çalışabilir. CI exe dosyaları imzasızdır; SmartScreen uyarısı beklenebilir. Portable exe **nekomusic-windows-portable**, normal kalıcı setup **nekomusic-windows-installer**, auto-update bootstrap kurulumu ise **nekomusic-unsigned-auto-update-installer** artifact'ından indirilir. Setup çalıştırıldığında kullanıcı bazlı kurulum masaüstü ve Başlat Menüsü kısayolları oluşturur. İndirilen dosyaların SHA-256 değerleri run özeti ve `.sha256` dosyasındaki değerlerle karşılaştırılmalıdır; bu karşılaştırma Authenticode yayıncı doğrulaması yerine geçmez.

Setup ile kurulan uygulamayı kaldırmak için Windows **Ayarlar → Uygulamalar → Yüklü uygulamalar → NekoMusic → Kaldır** akışı kullanılır. Uninstaller uygulama verilerini silmez.

## Dokümantasyon

- [docs/mvp.md](docs/mvp.md) — ürün kapsamı ve tasarım referansı
- [docs/project-rules.md](docs/project-rules.md) — geliştirme kuralları
