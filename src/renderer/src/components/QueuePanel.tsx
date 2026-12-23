import type { JSX } from 'react'

export default function QueuePanel(): JSX.Element {
  return (
    <section className="panel" aria-labelledby="queue-heading">
      <h2 className="panel-heading" id="queue-heading">
        Çalma Kuyruğu
      </h2>

      <input
        type="search"
        className="queue-search"
        placeholder="Kuyrukta ara…"
        disabled
        aria-label="Kuyrukta ara"
        title="Kuyrukta arama (henüz uygulanmadı)"
      />

      <div className="queue-empty">
        <p className="empty-hint">Henüz şarkı eklenmedi.</p>
        <p className="empty-hint">Şarkı ekleme ve sürükle-bırak sonraki aşamalarda kullanıma açılacak.</p>
      </div>
    </section>
  )
}
