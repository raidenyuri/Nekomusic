import { describe, expect, it } from 'vitest'
import { isNavigationAllowed } from '../src/main/navigation-policy'

describe('isNavigationAllowed', () => {
  const options = { devOrigin: 'http://localhost:5173' }

  it('geçerli geliştirme adresine izin verir', () => {
    expect(isNavigationAllowed('http://localhost:5173/', options)).toBe(true)
    expect(isNavigationAllowed('http://localhost:5173/index.html', options)).toBe(true)
  })

  it('protocol, hostname veya port farklıysa reddeder', () => {
    expect(isNavigationAllowed('http://localhost:5174/', options)).toBe(false)
    expect(isNavigationAllowed('https://localhost:5173/', options)).toBe(false)
    expect(isNavigationAllowed('http://127.0.0.1:5173/', options)).toBe(false)
  })

  it('prefix benzeri saldırgan adresini reddeder', () => {
    expect(isNavigationAllowed('http://localhost:5173.attacker.example/', options)).toBe(false)
  })

  it('harici HTTP/HTTPS adreslerini reddeder', () => {
    expect(isNavigationAllowed('https://attacker.example/', options)).toBe(false)
    expect(isNavigationAllowed('http://attacker.example/', options)).toBe(false)
  })

  it('rastgele file:// adreslerini reddeder', () => {
    expect(isNavigationAllowed('file:///C:/Users/public/attacker.html', options)).toBe(false)
  })

  it('devOrigin yoksa (production) tüm navigasyonları reddeder', () => {
    expect(isNavigationAllowed('http://localhost:5173/', { devOrigin: null })).toBe(false)
    expect(isNavigationAllowed('file:///C:/Users/public/attacker.html', { devOrigin: null })).toBe(false)
  })

  it('geçersiz URL değerlerinde çökmez ve reddeder', () => {
    expect(isNavigationAllowed('', options)).toBe(false)
    expect(isNavigationAllowed('not a url', options)).toBe(false)
    expect(isNavigationAllowed('::invalid::', options)).toBe(false)
    expect(isNavigationAllowed('http://localhost:5173', { devOrigin: 'not a url' })).toBe(false)
  })
})
