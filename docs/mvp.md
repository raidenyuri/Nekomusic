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
6. **Yardım içeriği:** **Bu PR'ın kapsamıdır.** Türkçe başlangıç, oynatma, kısayol, favori/liste/tema/istatistik, kalıcılık/gizlilik ve sorun giderme içerikleri erişilebilir diyalogda sunulur. Açılış odağı, Tab tuzağı, Escape/arka plan/Kapat kapatma ve odak geri verme zorunludur. Yardım açıkken çalma sürer ancak global kısayollar engellenir. Üç temayla uyumlu responsive stil, birim/App testleri ve gerçek Electron ekran görüntüsü/taşma kabul testleri zorunludur.
7. **Dalga animasyonu / görselleştirici:** yalnızca çalarken hareket eden, duraklatınca duran ve azaltılmış hareket tercihine uyan mor dalga çubukları.
8. **Ek oynatma modları:** karışık çalma ve tekrar.
9. **Windows portable exe:** tüm özellik stage'lerinden sonra, Windows CI artifact'ı olarak. Release veya tag ayrıca açık istek gerektirir.

Kullanıcı ekstra ses formatlarını (FLAC, OGG, WAV), LRC söz desteğini ve ekolayzeri bu planın dışında bıraktı.

## Geliştirme Süreci Kuralı

Her stage kendi içinde tek odaklı, ayrı bir PR ile ilerler. Bir stage'in kapsamı dışındaki özellikler o PR'a eklenmez. Her özellik için test ve kabul kriteri tanımlanır; CI'daki hiçbir adım bypass edilmez.
