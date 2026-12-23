export interface NavigationPolicyOptions {
  /**
   * Geliştirme sunucusunun tam origin'i (ör. http://localhost:5173).
   * null ise tüm navigasyonlar engellenir.
   */
  devOrigin: string | null
}

/**
 * Navigasyon kuralı: yalnızca geliştirme sunucusunun tam origin'ine
 * (protocol + hostname + port) izin verilir. Karşılaştırma URL parser ile
 * yapılır; prefix/startsWith kontrolü kullanılmaz. Geçersiz URL'ler
 * uygulamanın çökmesini engellemek için sessizce reddedilir.
 */
export function isNavigationAllowed(rawUrl: string, options: NavigationPolicyOptions): boolean {
  const { devOrigin } = options

  if (!devOrigin) {
    return false
  }

  let target: URL
  let dev: URL
  try {
    target = new URL(rawUrl)
    dev = new URL(devOrigin)
  } catch {
    return false
  }

  if (target.protocol !== dev.protocol) {
    return false
  }
  if (target.hostname !== dev.hostname) {
    return false
  }
  if (target.port !== dev.port) {
    return false
  }

  return target.origin === dev.origin
}
