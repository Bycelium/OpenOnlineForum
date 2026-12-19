import { createRoot } from 'react-dom/client'
import { ForumContext } from '../src/open_forum/use_forum.ts'
import { createDisplayPreferences } from '../src/open_forum/store_display_preferences.ts'
import { BrowserForumSnapshotStore, BrowserIdentityProvider, createBrowserForumRepository } from '../src/open_forum/store_forum.ts'
import App from '../src/open_forum/open_forum.tsx'
import { DemoPicker, DemoSignIn, SimulationPicker } from './choose_demo.tsx'
import { resolveLocalProfile } from './sign_in_locally.ts'
import { createSimulation, simulationTimeZoneKey } from './store_demo.ts'
import { createDemoSeed, seed } from './seed_demo.ts'
import { SimulationControls } from './control_simulation.tsx'
import './demo.css'

const root = createRoot(document.getElementById('root')!)

async function openDemo() {
  try {
    if (new URLSearchParams(location.search).get('demo') === 'organizer') {
      const simulation = createSimulation(localStorage)
      const { identity } = simulation
      const conferences = createBrowserForumRepository(localStorage, simulation.conferences, identity)
      const initialData = await conferences.load()
      identity.current()
      root.render(<ForumContext.Provider value={{ conferences, identity, initialData }}>
        <App canSignOut={false} showForums={false} displayPreferences={createDisplayPreferences(localStorage, simulationTimeZoneKey)}
          renderHeaderControl={() => <SimulationPicker />}
          renderPageNotice={context => <SimulationControls {...context} simulation={simulation} />} />
      </ForumContext.Provider>)
      return
    }

    const snapshots = new BrowserForumSnapshotStore(localStorage, createDemoSeed(new Date()))
    const identity = new BrowserIdentityProvider(localStorage, null)
    const conferences = createBrowserForumRepository(localStorage, snapshots, identity)
    const initialData = await conferences.load()
    identity.current()
    root.render(<ForumContext.Provider value={{ conferences, identity, initialData, defaultForumId: seed.forums[0].id }}>
      <App displayPreferences={createDisplayPreferences(localStorage)}
        renderHeaderControl={controls => <DemoPicker {...controls} />}
        renderSignIn={({ signInWith, ...profiles }) => <DemoSignIn {...profiles}
          signIn={(handle, name) => signInWith(() => resolveLocalProfile(snapshots, handle, name))} />} />
    </ForumContext.Provider>)
  } catch (cause) {
    root.render(<main>
      <h1>The local forum could not open</h1>
      <p>{cause instanceof Error ? cause.message : 'Browser storage is unavailable.'}</p>
      <p>Open a private browser window to try the demo with a fresh copy of the programme.</p>
    </main>)
  }
}

void openDemo()
