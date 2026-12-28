import { useEffect, useRef, type JSX } from 'react'

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(', ')

export interface HelpDialogProps {
  onClose: () => void
}

export default function HelpDialog({ onClose }: HelpDialogProps): JSX.Element {
  const dialogRef = useRef<HTMLElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
    closeButtonRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onClose()
        return
      }
      if (event.key !== 'Tab') {
        return
      }

      const dialog = dialogRef.current
      if (!dialog) {
        return
      }
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (!first || !last) {
        event.preventDefault()
        dialog.focus()
        return
      }

      const active = document.activeElement
      if (!dialog.contains(active)) {
        event.preventDefault()
        first.focus()
      } else if (event.shiftKey && active === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown, true)
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true)
      previousFocus?.focus()
    }
  }, [onClose])

  return (
    <div
      className="help-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
    >
      <section
        ref={dialogRef}
        className="help-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
        aria-describedby="help-description"
        tabIndex={-1}
      >
        <div className="help-dialog-header">
          <div>
            <h2 id="help-title">NekoMusic Yardımı</h2>
            <p id="help-description">
              Yerel MP3 kitaplığını çalmak, çalma akışını düzenlemek ve dinleme istatistiklerini takip etmek için kısa rehber.
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="icon-button help-close"
            aria-label="Yardımı kapat"
            onClick={onClose}
          >
            Kapat
          </button>
        </div>

        <section className="help-section" aria-labelledby="help-start">
          <h3 id="help-start">Başlarken</h3>
          <p>
            <strong>Dosya Aç</strong> ile bir veya birden fazla MP3 seç, <strong>Klasör Aç</strong> ile klasörün alt klasörlerindeki MP3 dosyalarını da ekle veya dosyaları uygulama paneline sürükle. Eklenenler ortak kitaplığa ve aktif kuyruğa gider. Yalnızca MP3 desteklenir.
          </p>
          <p>
            <strong>Kuyruk</strong> sekmesindeki <strong>Çalma Akışı</strong> yalnızca önceki, şimdi ve sıradaki aktif parçaları gösterir. Şarkı adına tıklayarak çalınacak parçayı değiştir, ok düğmeleriyle manuel sırayı düzenle. Kuyruktan çıkarmak şarkıyı silmez; ortak kitaplıkta kalır ve Listeler’den yeniden eklenebilir.
          </p>
        </section>

        <section className="help-section" aria-labelledby="help-modes">
          <h3 id="help-modes">Oynatma modları ve dalga</h3>
          <ul>
            <li><strong>Karışık</strong> düğmesi aktif kuyruğun manuel sırasını değiştirmez; sonraki ve önceki parça ayrı bir karışık sırayı izler. Düğmeyi her açışında sıra yeniden kurulur.</li>
            <li><strong>Tekrar</strong> düğmesi Kapalı, Tümü ve Tek modları arasında döner. Tümü sona gelince başa sarar. Tek yalnızca şarkı kendiliğinden bittiğinde aynı şarkıyı yeniden başlatır; manuel sonraki/önceki ve N/P komutlarında normal kuyruk sınırları geçerlidir.</li>
            <li>Karışık çalma ve tekrar seçimi diğer ayarlarla birlikte kaydedilir. Cover içindeki accent renkli dalga dekoratiftir, ses frekansı ölçmez ve azaltılmış hareket tercihi açıkken animasyon yapmaz.</li>
          </ul>
        </section>

        <section className="help-section" aria-labelledby="help-shortcuts">
          <h3 id="help-shortcuts">Klavye kısayolları</h3>
          <table className="help-shortcut-table">
            <caption className="sr-only">NekoMusic klavye kısayolları</caption>
            <thead>
              <tr><th scope="col">Tuş</th><th scope="col">İşlev</th></tr>
            </thead>
            <tbody>
              <tr><td><kbd>Space</kbd></td><td>Oynat / duraklat</td></tr>
              <tr><td><kbd>Sol</kbd> / <kbd>Sağ</kbd></td><td>5 saniye geri / ileri sar</td></tr>
              <tr><td><kbd>Yukarı</kbd> / <kbd>Aşağı</kbd></td><td>Sesi yüzde 5 artır / azalt</td></tr>
              <tr><td><kbd>M</kbd></td><td>Sessize al / sesi aç</td></tr>
              <tr><td><kbd>F</kbd></td><td>Current şarkıyı favorilere ekle / çıkar</td></tr>
              <tr><td><kbd>N</kbd> / <kbd>P</kbd></td><td>Sonraki / önceki parça</td></tr>
              <tr><td><kbd>Escape</kbd></td><td>Tam ekran oynatıcıyı, Yardımı veya Ayarları kapat</td></tr>
            </tbody>
          </table>
          <p>
            Yazı alanlarında ve Ctrl, Alt, Shift veya Meta basılıyken global kısayollar çalışmaz. Odaklı düğmede Space düğmenin doğal davranışını kullanır. Kuyruk, Listeler veya Favoriler sekmesi odaklıyken Sol/Sağ, Home ve End tuşları sekme gezinmesi içindir; global sarma komutu tetiklenmez. Yardım veya Ayarlar açıkken çalma devam eder, arkadaki global kısayollar geçici olarak kapanır.
          </p>
        </section>

        <section className="help-section" aria-labelledby="help-library">
          <h3 id="help-library">Ortak kitaplık, favoriler, listeler ve görünüm</h3>
          <ul>
            <li><strong>Kuyruk</strong>, <strong>Listeler</strong> ve <strong>Favoriler</strong> sekmeleri üstte yan yana durur. Listeler’de <strong>Tüm şarkılar</strong>, Favoriler kısayolu ve çalma listesi kartları bulunur; Favoriler sekmesi doğrudan favori detayını açar. Kartlar koleksiyon detayını yine Listeler içinde açar, Kuyruk sekmesi filtrelenmez.</li>
            <li>Alt çalma çubuğundaki kalp düğmesiyle current şarkıyı favorilere ekle veya çıkar. Favoriler detayındaki <strong>Şarkı ekle</strong> ve <strong>Çıkar</strong> düğmeleri yalnızca favori üyeliğini değiştirir.</li>
            <li>Alt çubuktaki şarkı bilgisine, kapağa veya büyült düğmesine tıklayarak uygulama içi tam ekran <strong>Şimdi Çalınıyor</strong> görünümünü aç. Büyük kapak ve aynı çalma kontrolleri görünür; oynat, seek, ses, favori ve İstatistik kontrolleri görünümü değiştirmez. Yüzeye ikinci kez tıkla, <strong>Kapat</strong> düğmesini kullan veya <kbd>Escape</kbd> tuşuna basarak kompakt çubuğa dön. Odak genişletilmiş player içinde kalır ve kapatınca önceki kontrole döner; azaltılmış hareket tercihi animasyonu kapatır.</li>
            <li>Koleksiyonda bir şarkının <strong>Çal</strong> düğmesi onu aktif kuyruğa alıp hemen çalar. <strong>Tümünü çal</strong> aktif kuyruğu koleksiyonla değiştirir; <strong>Kuyruğa ekle</strong> mevcut çalmayı ve sırayı koruyarak ekler. Hiçbiri ortak kitaplıktaki diğer şarkıları silmez.</li>
            <li><strong>Yeni liste</strong> ile çalma listesi oluştur. Liste detayında şarkı üyeliğini, adı ve onaylı silme işlemini yönet. Listeden şarkı çıkarmak ortak kitaplığı, favorileri ve aktif kuyruğu değiştirmez.</li>
            <li><strong>Renk</strong> seçicisiyle AMOLED siyah arayüzün vurgu rengini Mor, Mavi, Pembe, Kırmızı veya Yeşil olarak değiştir.</li>
            <li><strong>Ayarlar</strong> diyaloğundan vurgu rengini, Rahat/Kompakt yoğunluğu, Akışkan/Ortalanmış genişliği ve hareket tercihini değiştirebilirsin. Varsayılan Akışkan yerleşim sağ ve solda 16 px boşluk bırakır; Ortalanmış içeriği 1320 px ile sınırlar.</li>
            <li>Alt çalma çubuğundaki <strong>İstatistik</strong> bölümü gerçek çalma sayısını, dinleme süresini ve son çalma zamanını çubuğun üzerinde açılır. Duraklatma süresi dinleme süresine eklenmez.</li>
          </ul>
        </section>

        <section className="help-section" aria-labelledby="help-storage">
          <h3 id="help-storage">Kalıcılık ve gizlilik</h3>
          <p>
            Ortak kitaplık kaydı, aktif kuyruk ve MP3 kopyaları Electron’un yerel uygulama verisinde; favoriler, çalma listeleri, istatistikler ve ayarlar cihazındaki yerel depolamada tutulur. Müzik çalmak için dosyalar karşıya yüklenmez ve orijinal dosya yolları arayüze açılmaz.
          </p>
          <p>
            Uygulamayı tamamen kapatıp açtığında ortak kitaplık, aktif kuyruk ve ayarlar geri yüklenir; current şarkı otomatik çalmadan ve baştan hazırlanır. Kuyruktan veya bir koleksiyondan çıkarmak MP3 kopyasını silmez. Kitaplıkta kalan şarkılar depolama alanı kullanmaya devam eder ve Tüm şarkılar üzerinden yeniden çalınabilir.
          </p>
        </section>

        <section className="help-section" aria-labelledby="help-troubleshooting">
          <h3 id="help-troubleshooting">Sorun giderme</h3>
          <ul>
            <li>Bir dosya eklenmediyse paneldeki Türkçe uyarıyı oku; yalnızca MP3 dosyaları kabul edilir ve okunamayan dosyalar ayrıca listelenir.</li>
            <li>Şarkı çalmıyorsa dosyanın bozuk olmadığından ve ses çıktısının sessize alınmadığından emin ol. Koleksiyonda “Ses dosyası kitaplıkta yok” yazan kayıt çalınamaz; aynı MP3 dosyasını yeniden ekle.</li>
            <li>Kayıtlı kitaplık okunamazsa uygulama seni uyarır ve yeni bir kitaplık başlatır. Dosyaları yeniden ekleyerek devam edebilirsin.</li>
          </ul>
        </section>

        <p className="help-footer">Yardımı kapatmak için <kbd>Escape</kbd> tuşunu veya <strong>Kapat</strong> düğmesini kullanabilirsin.</p>
      </section>
    </div>
  )
}
