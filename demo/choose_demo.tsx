import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Profile } from '../src/open_forum/model.ts'
import { Icon } from '../src/shared/icon.tsx'
import { isDemoProfile } from './sign_in_locally.ts'

export function demoHref(simulation: boolean) {
  const url = new URL(location.href)
  url.searchParams.delete('forum')
  url.searchParams.delete('event')
  if (simulation) url.searchParams.set('demo', 'organizer')
  else url.searchParams.delete('demo')
  url.hash = ''
  return url.href
}

function closePicker(button: HTMLButtonElement) {
  const picker = button.closest('details')
  if (!picker) return
  picker.open = false
  picker.querySelector('summary')?.focus()
}

interface ProfileControls {
  actor: Profile | null
  profiles: Profile[]
  selectProfile: (id: string) => void
}

function DemoProfileOptions({ actor, profiles, selectProfile }: ProfileControls) {
  return profiles.filter(isDemoProfile).map(profile => (
    <button key={profile.id} type="button" aria-current={actor?.id === profile.id ? 'true' : undefined} onClick={event => {
      closePicker(event.currentTarget)
      selectProfile(profile.id)
    }}>
      {profile.name}
      {actor?.id === profile.id && <Icon name="check" size={16} />}
    </button>
  ))
}

export function DemoPicker(profiles: ProfileControls) {
  return (
    <details className="forum-picker" name="forum-pickers">
      <summary>Demo</summary>
      <div className="forum-picker-menu">
        <div className="demo-picker-group"><a href={demoHref(true)}>Organizer simulation</a></div>
        <div className="demo-picker-group" role="group" aria-label="Demo profiles">
          <p>Demo profiles</p>
          <DemoProfileOptions {...profiles} />
        </div>
      </div>
    </details>
  )
}

export function SimulationPicker() {
  return (
    <details className="forum-picker" name="forum-pickers">
      <summary>Organizer simulation</summary>
      <div className="forum-picker-menu">
        <div className="demo-picker-group"><a href={demoHref(false)}>Exit simulation</a></div>
      </div>
    </details>
  )
}

export function DemoSignIn({ signIn, ...profiles }: ProfileControls & {
  signIn: (handle: string, name: string) => Promise<boolean>
}) {
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    setSaving(true)
    if (!await signIn(String(values.get('handle')), String(values.get('name')))) setSaving(false)
  }

  return (
    <>
      <form className="forum-form" onSubmit={submit}>
        <p>Sign in with a profile saved in this browser, or create one with your handle and a display name.</p>
        <label>Handle <input data-dialog-focus name="handle" required maxLength={253} autoComplete="username" spellCheck={false} placeholder="you.example.org" /></label>
        <label>Display name <span className="demo-form-hint">First visit only</span>
          <input name="name" maxLength={80} autoComplete="name" />
        </label>
        <button className="forum-button primary" disabled={saving}>Continue</button>
      </form>
      <details className="demo-profiles">
        <summary>Demo profiles</summary>
        <div className="forum-picker-menu">
          <DemoProfileOptions {...profiles} />
        </div>
      </details>
    </>
  )
}
