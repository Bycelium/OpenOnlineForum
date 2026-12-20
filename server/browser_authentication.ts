import { randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AtprotoAuthentication, AtprotoAuthenticationAttempt } from '../src/adapters/authentication/atproto/index.ts'
import { createForumPath, parseProposeSessionPath, safeSignInReturnPath, signInReturnPath } from '../src/app/paths.ts'
import type { Account } from '../src/domain/account.ts'
import { readCookie, readJsonObject, readOptionalString, readString, redirect, RequestError, sendJson } from './http.ts'

const authenticationLifetime = 10 * 60_000
const hostedSessionLifetime = 12 * 60 * 60_000
const maxPendingAttempts = 128
const maxSessions = 1024

interface PendingAuthentication {
  readonly destination: string
  readonly expiresAt: number
  attempt?: AtprotoAuthenticationAttempt
}

interface BrowserSession {
  readonly account: Account
  readonly expiresAt: number
}

function removeExpired<T extends { expiresAt: number }>(entries: Map<string, T>, now: number) {
  for (const [key, entry] of entries) {
    if (entry.expiresAt <= now) entries.delete(key)
  }
}

function redirectSignInFailure(response: ServerResponse, destination: string) {
  const authorForm = destination === createForumPath || parseProposeSessionPath(destination)
  redirect(response, authorForm ? `${destination}?signInError=1` : `${signInReturnPath(destination)}&signInError=1`)
}

export function browserAuthentication(atproto: AtprotoAuthentication, secure: boolean, now: () => number) {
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

    function activeAccount() {
      if (!token) return null
      const session = sessions.get(token)
      if (!session) return null
      if (session.expiresAt > now()) return session.account
      sessions.delete(token)
      return null
    }

    function ensureBrowser() {
      if (browser) return browser
      browser = randomUUID()
      response.appendHeader('Set-Cookie', `${browserCookie}=${browser}; ${cookieAttributes}`)
      return browser
    }

    function signIn(account: Account) {
      const active = activeAccount()
      if (active && active.did !== account.did) {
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
      sessions.set(newToken, { account, expiresAt: now() + lifetime })
      response.appendHeader('Set-Cookie', `${sessionCookie}=${newToken}; ${cookieAttributes}${maxAge}`)
    }

    function signOut() {
      if (token) sessions.delete(token)
      if (browser) pendingAuthentication.delete(browser)
      response.appendHeader('Set-Cookie', `${sessionCookie}=; ${cookieAttributes}; Max-Age=0`)
    }

    async function startAtproto() {
      const input = await readJsonObject(request)
      if (activeAccount()) throw new RequestError(409, 'Sign out before signing in with another account.')
      const handle = readString(input, 'handle')
      if (!handle.trim() || handle.length > 254) throw new RequestError(400, 'Enter your ATproto handle.')
      const destination = safeSignInReturnPath(readOptionalString(input, 'returnTo') ?? null)
      const initiatingBrowser = ensureBrowser()
      if (pendingAuthentication.size >= maxPendingAttempts) {
        removeExpired(pendingAuthentication, now())
        if (pendingAuthentication.size >= maxPendingAttempts && !pendingAuthentication.has(initiatingBrowser)) {
          throw signInUnavailable()
        }
      }
      if (activeProviderRequests >= maxPendingAttempts) throw signInUnavailable()
      const pending: PendingAuthentication = { destination, expiresAt: now() + authenticationLifetime }
      pendingAuthentication.set(initiatingBrowser, pending)
      activeProviderRequests++
      try {
        pending.attempt = await atproto.begin(handle)
      } catch {
        if (pendingFor(initiatingBrowser) === pending) pendingAuthentication.delete(initiatingBrowser)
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

      let account: Account | null
      activeProviderRequests++
      try {
        account = await attempt.complete(params)
      } catch {
        account = null
      } finally {
        activeProviderRequests--
      }
      const isCurrent = pendingFor(browser) === pending
      if (isCurrent) pendingAuthentication.delete(browser)
      if (response.destroyed) return
      if (!isCurrent || !account || activeAccount()) return redirectSignInFailure(response, destination)
      try {
        signIn(account)
      } catch {
        return redirectSignInFailure(response, destination)
      }
      redirect(response, destination)
    }

    return { activeAccount, ensureBrowser, signIn, signOut, startAtproto, finishAtproto }
  }
}
