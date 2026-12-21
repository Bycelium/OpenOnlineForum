import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import type { ProfileSuggestion, SearchProfiles } from '../../ports/queries/profile_search.ts'
import './atproto_sign_in.css'

function queryFor(handle: string) {
  const query = handle.trim().replace(/^@/, '').toLowerCase()
  return /^[a-z0-9][a-z0-9.-]{2,252}$/.test(query) ? query : ''
}

function ProfileSummary({ profile }: { profile: ProfileSuggestion }) {
  const { handle, displayName, avatar } = profile
  const [failedAvatar, setFailedAvatar] = useState<string>()
  const name = displayName?.trim() ?? ''
  const hasDistinctName = name.length > 0 && name.toLowerCase().replace(/^@/, '') !== handle.toLowerCase()
  const initial = Array.from(hasDistinctName ? name : handle)[0]?.toUpperCase()

  return (
    <>
      <span className="account-match-avatar" aria-hidden="true">
        {initial}
        {avatar && avatar !== failedAvatar && (
          <img src={avatar} alt="" referrerPolicy="no-referrer" onError={() => setFailedAvatar(avatar)} />
        )}
      </span>
      <span className="account-match-identity">
        {hasDistinctName && <span className="account-match-name">{name}</span>}
        <span className="account-match-handle">@{handle}</span>
      </span>
    </>
  )
}

export function AtprotoSignIn({ start, searchProfiles, disabled, redirecting }: {
  start: (handle: string) => Promise<void>
  searchProfiles: SearchProfiles
  disabled: boolean
  redirecting: boolean
}) {
  const handleId = useId()
  const errorId = useId()
  const matchesId = useId()
  const handleField = useRef<HTMLDivElement>(null)
  const lookupStarted = useRef(false)
  const [handle, setHandle] = useState('')
  const [focused, setFocused] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [results, setResults] = useState<{ query: string, profiles: readonly ProfileSuggestion[] }>()
  const [selected, setSelected] = useState<ProfileSuggestion>()
  const [problem, setProblem] = useState(() =>
    new URLSearchParams(window.location.search).get('signInError') === '1'
      ? 'Sign-in could not be completed. Try again.'
      : '',
  )

  const query = queryFor(handle)
  const matches = results?.query === query ? results.profiles : []
  const preview = selected ?? matches.find(profile => profile.handle.toLowerCase() === query)
  const canSearch = focused && !dismissed && !disabled && !selected
  const expanded = canSearch && !preview && matches.length > 0
  const activeId = expanded && activeIndex >= 0 ? `${matchesId}-${activeIndex}` : undefined

  useEffect(() => {
    if (!canSearch || !query || results?.query === query) return

    const controller = new AbortController()
    async function lookup() {
      lookupStarted.current = true
      const profiles = await searchProfiles(query, controller.signal).catch(() => [])
      if (!controller.signal.aborted) setResults({ query, profiles })
    }
    const delay = lookupStarted.current ? window.setTimeout(lookup, 100) : undefined
    if (delay === undefined) void lookup()

    return () => {
      window.clearTimeout(delay)
      controller.abort()
    }
  }, [canSearch, query, results?.query, searchProfiles])

  useEffect(() => {
    if (!canSearch) return
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !handleField.current?.contains(event.target)) dismissMatches()
    }
    document.addEventListener('pointerdown', dismissOutside, true)
    return () => document.removeEventListener('pointerdown', dismissOutside, true)
  }, [canSearch])

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  function dismissMatches() {
    setDismissed(true)
    setActiveIndex(-1)
  }

  function editHandle(value: string) {
    if (!queryFor(value)) {
      lookupStarted.current = false
      setResults(undefined)
    }
    setHandle(value)
    setSelected(undefined)
    setDismissed(false)
    setActiveIndex(-1)
  }

  async function beginSignIn(value: string, profile?: ProfileSuggestion) {
    if (disabled) return
    if (!value) {
      setProblem('Enter your ATProto handle.')
      return
    }
    if (profile) {
      setSelected(profile)
      setHandle(profile.handle)
    }
    dismissMatches()
    setProblem('')
    try {
      await start(value)
    } catch {
      setProblem('Sign-in could not be started. Check your handle and try again.')
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void beginSignIn(handle.trim())
  }

  function navigateMatches(event: KeyboardEvent<HTMLInputElement>) {
    if (disabled || event.nativeEvent.isComposing) return
    if (event.key === 'Escape' && focused) {
      if (expanded) event.preventDefault()
      dismissMatches()
    } else if (event.key === 'Enter' && activeId) {
      event.preventDefault()
      const profile = matches[activeIndex]
      void beginSignIn(profile.handle, profile)
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && !preview && matches.length) {
      event.preventDefault()
      setDismissed(false)
      const step = event.key === 'ArrowDown' ? 1 : -1
      const current = activeIndex < 0 && step === -1 ? 0 : activeIndex
      setActiveIndex((current + step + matches.length) % matches.length)
    }
  }

  return (
    <form className="forum-form" onSubmit={submit} noValidate>
      <div className="form-field">
        <label htmlFor={handleId}>ATProto handle</label>
        <div className="handle-input" ref={handleField}>
          <input
            id={handleId}
            name="handle"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="yourname.aster.id"
            value={handle}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={expanded}
            aria-controls={expanded ? matchesId : undefined}
            aria-activedescendant={activeId}
            aria-describedby={problem ? errorId : undefined}
            onFocus={() => {
              setFocused(true)
              setDismissed(false)
            }}
            onBlur={() => {
              setFocused(false)
              setActiveIndex(-1)
            }}
            onChange={event => editHandle(event.target.value)}
            onKeyDown={navigateMatches}
            readOnly={disabled}
            required
          />
          <span className="handle-example" aria-hidden="true">
            <span className="handle-example-track">
              <span>yourname.aster.id</span>
              <span>yourname.bsky.social</span>
              <span>yourname.eurosky.social</span>
              <span>yourname.aster.id</span>
            </span>
          </span>
          {expanded && (
            <ul className="account-match-list" id={matchesId} role="listbox" aria-label="Public account matches">
              {matches.map((profile, index) => (
                <li
                  className="account-match"
                  id={`${matchesId}-${index}`}
                  key={profile.handle}
                  role="option"
                  aria-selected={index === activeIndex}
                  onPointerDown={event => {
                    // Keep input focus until the option click arrives.
                    if (event.button === 0) event.preventDefault()
                  }}
                  onClick={() => beginSignIn(profile.handle, profile)}
                >
                  <ProfileSummary profile={profile} />
                  <span className="account-match-arrow" aria-hidden="true">→</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {preview && (
        <div className="account-match account-match-preview" role="status">
          <ProfileSummary profile={preview} />
        </div>
      )}
      {problem && <p className="form-problem" id={errorId} role="alert">{problem}</p>}
      <div className="form-actions">
        <button className="button button-primary" type="submit" aria-disabled={disabled}>
          {redirecting ? 'Signing in…' : 'Sign in with ATProto'}
        </button>
      </div>
    </form>
  )
}
