# NekoMusic marka varlıkları

Bu klasör, kullanıcı tarafından sağlanan 1254 × 1254 neko ve müzik notası görselinden üretilen optimize varlıkların base64 metin temsilini saklar.

- `nekomusic-logo.png.base64`: 256 × 256 RGB PNG. SHA-256: `0dcfa6f893bf30def107724d779542c9dd91b33d67ab40fd9f77c81dee30c1b9`
- `nekomusic-icon.ico.base64`: 16, 24, 32, 48, 64, 128 ve 256 piksel içeren Windows ICO. SHA-256: `319ebbada3bc1a0dadae416282fffbb2d122f81173391a2df6b2385ac85f4b5e`

`npm run dev` ve `npm run build` komutlarından önce `scripts/prepare-branding.mjs` çalışır. Script base64 verisinin kanonik olduğunu, PNG boyutunu, ICO girdi aralıklarını ve ICO içindeki 256 piksellik PNG'nin uygulama logosuyla aynı olduğunu doğrular; ardından dosyaları git ignorelı `build/branding/` altına yazar.

Görsel değiştirildiğinde iki base64 varlığı, buradaki hash değerleri ve `tests/branding-assets.test.ts` içindeki beklenen hash değerleri birlikte güncellenmelidir.
