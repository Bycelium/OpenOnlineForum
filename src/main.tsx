import { createRoot } from 'react-dom/client'
import { ForumContext } from './app/useForum.ts'
import { BrowserConferenceRepository, BrowserIdentityProvider } from './data/repository.ts'
import { seed } from './data/seed.ts'
import App from './ui/App.tsx'

const root = createRoot(document.getElementById('root')!)

try {
  const conferences = new BrowserConferenceRepository(localStorage, seed)
  const identity = new BrowserIdentityProvider(localStorage, 'mira')
  conferences.read()
  identity.current()
  root.render(<ForumContext.Provider value={{ conferences, identity }}><App /></ForumContext.Provider>)
} catch (cause) {
  root.render(<main>
    <h1>The local forum could not open</h1>
    <p>{cause instanceof Error ? cause.message : 'Browser storage is unavailable.'}</p>
    <p>Open a private browser window to try the demo with a fresh copy of the programme.</p>
  </main>)
}
