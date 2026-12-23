/**
 * Sentetik MP3 fixture üretimi.
 *
 * Üretim yöntemi: MPEG-1 Layer III frame başlığı
 * (0xFF 0xFB 0x90 0x64 = 128 kbps, 44.1 kHz, no padding) + sıfır dolgulu
 * 417 baytlık frame gövdesi. Her frame ~26.12 ms sessizlik üretir.
 * Frame sayısı ile süre deterministik olarak kontrol edilir:
 * duration ≈ frameCount × 26.12 ms.
 *
 * Bu dosyalar tamamen sentetiktir; kullanıcının müzik dosyaları kullanılmaz.
 */
export const MP3_FRAME_SIZE = 417

export function generateSilentMp3(frameCount: number): Uint8Array {
  const out = new Uint8Array(MP3_FRAME_SIZE * frameCount)
  for (let frame = 0; frame < frameCount; frame += 1) {
    const offset = frame * MP3_FRAME_SIZE
    out[offset] = 0xff
    out[offset + 1] = 0xfb
    out[offset + 2] = 0x90
    out[offset + 3] = 0x64
    // Geri kalan baytlar sıfır (sessizlik).
  }
  return out
}

export function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary)
}
