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

## v0.2 Onaylanan Kapsam

Kullanıcı bu üç özelliği istedi; her biri ayrı stage ve ayrı PR ile uygulanır:

- Favoriler: kuyruk satırı ve Şimdi Çalınan üzerinden ekleme/çıkarma, favori filtresi, içerik kimliğiyle yerel kalıcılık.
- Çalma listeleri: sonraki ayrı stage; favorilerin içerik kimliği altyapısını kullanacak.
- Dinleme istatistikleri: sonraki ayrı stage; oynatma olaylarından ölçülebilecek verileri kullanacak.

## v0.2 Adayları

Aşağıdaki özellikler henüz onaylanmamıştır; ayrı değerlendirilir:

- Ek ses formatları (FLAC, OGG, WAV vb.)
- LRC söz desteği
- Ekolayzer
- Görselleştirici
- Ek oynatma modları

## Geliştirme Süreci Kuralı

Her stage kendi içinde tek odaklı, ayrı bir PR ile ilerler. Bir stage'in kapsamı dışındaki özellikler o PR'a eklenmez.
