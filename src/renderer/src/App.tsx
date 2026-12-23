import type { JSX } from 'react'
import Header from './components/Header'
import NowPlayingPanel from './components/NowPlayingPanel'
import QueuePanel from './components/QueuePanel'

export default function App(): JSX.Element {
  return (
    <div className="app">
      <Header />
      <main className="content">
        <NowPlayingPanel />
        <QueuePanel />
      </main>
    </div>
  )
}
