import { useState } from 'react'
import type { PageNoticeContext } from '../src/open_forum/open_forum.tsx'
import { Modal } from '../src/shared/modal.tsx'
import { demoHref } from './choose_demo.tsx'
import { canGenerateSessions } from './store_demo.ts'
import type { createSimulation } from './store_demo.ts'
import { simulationResults } from './simulate_forum.ts'

export function SimulationControls({ page, data, event, pageLink, refresh, simulation }: PageNoticeContext & {
  simulation: ReturnType<typeof createSimulation>
}) {
  const [busy, setBusy] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [problem, setProblem] = useState('')
  const onSessions = page === 'sessions'
  if (!onSessions && page !== 'organizer') return null
  const result = event?.published.slots.length ? simulationResults(data, event.id) : null
  const hasProposals = data.forums.some(forum => forum.sessions.length > 0)

  async function addSessions() {
    setBusy(true)
    setProblem('')
    try {
      await simulation.addSessions(event?.id)
      refresh()
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : 'The sessions could not be added.')
    } finally {
      setBusy(false)
    }
  }

  async function reset() {
    setBusy(true)
    setProblem('')
    try {
      await simulation.reset()
      history.replaceState(null, '', demoHref(true))
      location.reload()
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : 'The simulation could not be reset.')
      setBusy(false)
    }
  }

  return (
    <section className="simulation-notice" aria-label="Organizer simulation">
      {result ? <>
        <div className="simulation-notice-row">
          <p role="status"><strong>Simulated replies</strong> · {result.responded} of {result.invited} replied · {result.booked} booked · {result.needTime + result.needRoom} requested slots</p>
          {!onSessions && <a {...pageLink('programme')}>View programme</a>}
        </div>
        {result.clashes ? <details className="simulation-clashes">
          <summary>{result.clashes} audience {result.clashes === 1 ? 'clash' : 'clashes'}</summary>
          <ul>{result.clashingPairs.map(({ firstTitle, secondTitle, sharedPeople }, index) =>
            <li key={index}>{firstTitle} and {secondTitle} overlap · {sharedPeople} {sharedPeople === 1 ? 'person' : 'people'} interested in both</li>)}</ul>
        </details> : <p>0 audience clashes</p>}
      </> : <p>{onSessions && 'Generate fictional proposals with availability. '}About 70% of simulated authors reply when you publish slots.</p>}
      {onSessions && <div className="simulation-notice-row">
        {canGenerateSessions(event) && <button type="button" className={hasProposals ? 'forum-button' : 'forum-button primary'}
          disabled={busy} onClick={addSessions}>Add 10 random sessions</button>}
        <button type="button" className="forum-button subtle" disabled={busy} onClick={() => {
          setProblem('')
          setConfirmReset(true)
        }}>Start over</button>
      </div>}
      {problem && !confirmReset && <p role="alert">{problem}</p>}
      {confirmReset && <Modal title="Start over?" close={() => setConfirmReset(false)}>
        <p>Clear all sessions, editions and bookings in this simulation.</p>
        {problem && <p role="alert">{problem}</p>}
        <div className="forum-form-actions simulation-reset-actions">
          <button type="button" className="forum-button" data-dialog-focus onClick={() => setConfirmReset(false)}>Cancel</button>
          <button type="button" className="forum-button primary" disabled={busy} onClick={reset}>Start over</button>
        </div>
      </Modal>}
    </section>
  )
}
