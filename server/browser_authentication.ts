import { randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AtprotoAuthentication, AtprotoAuthenticationAttempt, AtprotoGrant } from '../src/adapters/authentication/atproto/index.ts'
import { bookmarkReturnPath, type BookmarkTarget } from '../src/app/bookmark_sign_in.ts'
import { createForumPath, parseAddSessionPath, safeSignInReturnPath, sessionPath, signInReturnPath } from '../src/app/paths.ts'
import type { Account } from '../src/domain/account.ts'
import { BookmarkPermissionRequired, type BookmarkFetch, type BookmarkRepository } from '../src/ports/repositories/bookmark_repository.ts'
import type { SessionQueries } from '../src/ports/queries/session_queries.ts'
import { readSession } from '../src/use_cases/read_session/read_session.ts'
import { readCookie, readJsonObject, readOptionalString, readString, redirect, RequestError, sendJson } from './http.ts'

const authenticationLifetime = 10 * 60_000
const hostedSessionLifetime = 12 * 60 * 60_000
const maxPendingAttempts = 128
const maxSessions = 1024

interface BookmarkIntent extends BookmarkTarget {
  readonly key: string
}

interface PendingAuthentication {
  readonly bookmark?: BookmarkIntent
  readonly destination: string
  readonly expiresAt: number
  attempt?: AtprotoAuthenticationAttempt
}

interface BrowserSession extends AtprotoGrant {
  readonly expiry?: ReturnType<typeof setTimeout>
  bookmark?: BookmarkIntent & { expiresAt: number }
  readonly expiresAt: number
}

function removeExpired<T extends { expiresAt: number }>(entries: Map<string, T>, now: number) {
  for (const [key, entry] of entries) {
    if (entry.expiresAt <= now) entries.delete(key)
  }
}

function redirectSignInFailure(response: ServerResponse, destination: string, retry?: BookmarkIntent) {
  const authorForm = destination === createForumPath || parseAddSessionPath(destination)
  const path = authorForm ? `${destination}?signInError=1` : `${signInReturnPath(destination)}&signInError=1`
  redirect(response, bookmarkReturnPath(path, retry?.key))
}

export function browserAuthentication(
  atproto: AtprotoAuthentication, secure: boolean, now: () => number, queries: SessionQueries,
) {
  const cookiePrefix = secure ? '__Host-' : ''
  const sessionCookie = `${cookiePrefix}open_online_forum_session`
  const browserCookie = `${cookiePrefix}open_online_forum_atproto_browser`
  const cookieAttributes = secure ? 'Path=/; HttpOnly; SameSite=Lax; Secure' : 'Path=/api; HttpOnly; SameSite=Lax'
  const sessions = new Map<string, BrowserSession>()
  const pendingAuthentication = new Map<string, PendingAuthentication>()
  let activeProviderRequests = 0

  function pendingFor(browser: string | undefined) {
    const pending = browser === undefined ? undefined : pendingAuthentication.get(browser)
    if (browser && pending && pending.expiresAt <= now()) {
      pendingAuthentication.delete(browser)
      return undefined
    }
    return pending
  }

  function signInUnavailable() {
    return new RequestError(503, 'Sign-in is busy. Try again shortly.')
  }

  return function forRequest(request: IncomingMessage, response: ServerResponse) {
    const token = readCookie(request, sessionCookie)
    let browser = readCookie(request, browserCookie)

    function activeSession() {
      if (!token) return null
      const session = sessions.get(token)
      if (!session) return null
      if (session.expiresAt > now()) return session
      sessions.delete(token)
      return null
    }

    function activeAccount() {
      return activeSession()?.account ?? null
    }

    async function signInTarget(input: Record<string, unknown>) {
      const destination = safeSignInReturnPath(readOptionalString(input, 'returnTo') ?? null)
      const { bookmark } = input
      if (bookmark === undefined) return { destination }
      if (typeof bookmark === 'string') {
        const pending = pendingFor(browser)
        if (!pending?.bookmark || pending.bookmark.key !== bookmark || pending.destination !== destination) {
          throw new RequestError(409, 'This sign-in attempt ended. Open the talk and mark interest again.')
        }
        return { destination, bookmark: pending.bookmark }
      }
      if (!bookmark || typeof bookmark !== 'object') throw new RequestError(400, 'Choose a talk to bookmark.')
      const target = bookmark as Record<string, unknown>
      const forumId = readString(target, 'forumId')
      const sessionId = readString(target, 'sessionId')
      const page = await readSession(queries, forumId, sessionId)
      if (!page || destination !== sessionPath(page.forum.slug, page.session.slug)) {
        throw new RequestError(400, 'Open the talk and mark interest again.')
      }
      return { destination, bookmark: { forumId, sessionId, key: randomUUID() } }
    }

    function consumeBookmark(key: string, forumId: string, sessionId: string, interested: boolean) {
      const session = activeSession()
      const intent = session?.bookmark
      if (!session || !intent || !interested || intent.key !== key || intent.expiresAt <= now() ||
        intent.forumId !== forumId || intent.sessionId !== sessionId) {
        throw new RequestError(409, 'This request ended. Open the talk and mark interest again.')
      }
      session.bookmark = undefined
    }

    function sessionBookmarks(repository: BookmarkRepository): BookmarkRepository {
      const session = activeSession()
      function checkAccount(did: string) {
        if (!session || session !== activeSession() || did !== session.account.did) {
          throw new RequestError(409, 'The signed-in account changed. Sign in again.')
        }
      }
      return {
        async setInterest(did, id, interested) {
          checkAccount(did)
          // The repository can queue requests or wait for a record before issuing a write.
          const fetch = session?.bookmarkFetch
          if (secure && !fetch) throw new BookmarkPermissionRequired()
          const write: BookmarkFetch | undefined = fetch && ((path, init) => {
            checkAccount(did)
            return fetch(path, init)
          })
          return repository.setInterest(did, id, interested, write)
        },
      }
    }

    function ensureBrowser() {
      if (browser) return browser
      browser = randomUUID()
      response.appendHeader('Set-Cookie', `${browserCookie}=${browser}; ${cookieAttributes}`)
      return browser
    }

    function signIn(grant: AtprotoGrant, target?: BookmarkIntent) {
      const { account } = grant
      const active = activeAccount()
      if (active && (target || active.did !== account.did)) {
        throw new RequestError(409, 'Sign out before signing in with another account.')
      }
      if (browser) pendingAuthentication.delete(browser)
      if (active) return

      if (sessions.size >= maxSessions) {
        removeExpired(sessions, now())
        if (sessions.size >= maxSessions) throw signInUnavailable()
      }
      const newToken = randomUUID()
      const lifetime = secure ? hostedSessionLifetime : Infinity
      const maxAge = secure ? `; Max-Age=${hostedSessionLifetime / 1000}` : ''
      // Rotate the retry key on success. Only this browser session can redeem the new one.
      const bookmark = target && { ...target, key: randomUUID(), expiresAt: now() + authenticationLifetime }
      const expiry = secure ? setTimeout(sessions.delete.bind(sessions), lifetime, newToken).unref() : undefined
      sessions.set(newToken, { ...grant, bookmark, expiry, expiresAt: now() + lifetime })
      response.appendHeader('Set-Cookie', `${sessionCookie}=${newToken}; ${cookieAttributes}${maxAge}`)
      return bookmark
    }

    async function signInWithAccount(account: Account, input: Record<string, unknown>) {
      const target = await signInTarget(input)
      const bookmark = signIn({ account }, target.bookmark)
      if (bookmark) response.setHeader('X-Bookmark-Intent', bookmark.key)
    }

    function signOut() {
      if (token) {
        clearTimeout(sessions.get(token)?.expiry)
        sessions.delete(token)
      }
      if (browser) pendingAuthentication.delete(browser)
      response.appendHeader('Set-Cookie', `${sessionCookie}=; ${cookieAttributes}; Max-Age=0`)
    }

    async function startAtproto() {
      const input = await readJsonObject(request)
      if (activeAccount()) throw new RequestError(409, 'Sign out before signing in with another account.')
      const handle = readString(input, 'handle')
      if (!handle.trim() || handle.length > 254) throw new RequestError(400, 'Enter your ATproto handle.')
      const target = await signInTarget(input)
      const initiatingBrowser = ensureBrowser()
      if (pendingAuthentication.size >= maxPendingAttempts) {
        removeExpired(pendingAuthentication, now())
        if (pendingAuthentication.size >= maxPendingAttempts && !pendingAuthentication.has(initiatingBrowser)) {
          throw signInUnavailable()
        }
      }
      if (activeProviderRequests >= maxPendingAttempts) throw signInUnavailable()
      const pending: PendingAuthentication = { ...target, expiresAt: now() + authenticationLifetime }
      pendingAuthentication.set(initiatingBrowser, pending)
      activeProviderRequests++
      try {
        pending.attempt = await atproto.begin(handle)
      } catch {
        if (typeof input.bookmark !== 'string' && pendingFor(initiatingBrowser) === pending) {
          pendingAuthentication.delete(initiatingBrowser)
        }
        throw new RequestError(400, 'Sign-in could not start. Check your ATproto handle and try again.')
      } finally {
        activeProviderRequests--
      }
      if (pendingFor(initiatingBrowser) !== pending) {
        throw new RequestError(409, 'This sign-in attempt ended. Try again.')
      }
      sendJson(response, 200, { authorizationUrl: pending.attempt.authorizationUrl.href })
    }

    async function finishAtproto(params: URLSearchParams) {
      const pending = pendingFor(browser)
      const [state, duplicateState] = params.getAll('state')
      if (!browser || !pending || !pending.attempt || duplicateState !== undefined || state !== pending.attempt.callbackState) {
        return redirectSignInFailure(response, '/')
      }
      const { attempt, destination } = pending
      // Consume the callback before awaiting the provider so it cannot be replayed.
      pending.attempt = undefined
      if (activeAccount() || activeProviderRequests >= maxPendingAttempts) {
        pendingAuthentication.delete(browser)
        return redirectSignInFailure(response, destination)
      }

      let grant: AtprotoGrant | null
      activeProviderRequests++
      try {
        grant = await attempt.complete(params)
      } catch {
        grant = null
      } finally {
        activeProviderRequests--
      }
      const isCurrent = pendingFor(browser) === pending
      if (response.destroyed) return
      if (!isCurrent || activeAccount()) return redirectSignInFailure(response, destination)
      if (!grant) {
        if (!pending.bookmark) pendingAuthentication.delete(browser)
        return redirectSignInFailure(response, destination, pending.bookmark)
      }
      try {
        const bookmark = signIn(grant, pending.bookmark)
        redirect(response, bookmarkReturnPath(destination, bookmark?.key))
      } catch {
        return redirectSignInFailure(response, destination)
      }
    }

    return { activeAccount, sessionBookmarks, consumeBookmark, ensureBrowser, signInWithAccount, signOut, startAtproto, finishAtproto }
  }
}
