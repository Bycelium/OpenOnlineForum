import { subscribeApiPath } from '../client/api_paths.ts'
import { request } from '../client/forum_client.ts'
import type { Account } from '../src/domain/account.ts'
import type { DemoAccountId } from './demo_accounts.ts'
import { unsubscribePath } from './newsletter_paths.ts'

export function signInWithDemoAccount(account: DemoAccountId): Promise<Account> {
  return request('/sign-in', 'POST', { account })
}

export async function subscribeToForum(forumId: string, email: string): Promise<void> {
  const signup = () => request(subscribeApiPath(forumId), 'POST', { email })
  // Let the first signup set the shared inbox cookie before another tab submits.
  await (navigator.locks ? navigator.locks.request('demo-forum-signup', signup) : signup())
}

interface UnsubscribeInfo {
  forumName: string
  unsubscribed: boolean
}

export function loadDemoUnsubscribe(token: string): Promise<UnsubscribeInfo> {
  return request(unsubscribePath(token))
}

export function confirmDemoUnsubscribe(token: string): Promise<UnsubscribeInfo> {
  return request(unsubscribePath(token), 'POST', new URLSearchParams({ 'List-Unsubscribe': 'One-Click' }))
}
