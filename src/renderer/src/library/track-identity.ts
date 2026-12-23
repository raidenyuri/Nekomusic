/**
 * Dosya içeriğinden kalıcı ve opak bir şarkı kimliği üretir.
 * Aynı byte'lar dialog veya sürükle-bırak ile eklense de aynı kimliği verir;
 * dosya yolu renderer'a hiçbir zaman dahil edilmez.
 */
export async function createTrackIdentity(bytes: Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle
  if (!subtle) {
    throw new Error('Güvenli şarkı kimliği oluşturucu kullanılamıyor.')
  }

  // Uint8Array bir view olabilir; yalnızca kendi byte aralığını hash'lemek
  // için ArrayBuffer boyutunda bağımsız bir kopya oluşturulur.
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const digest = await subtle.digest('SHA-256', copy.buffer)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
