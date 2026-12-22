import { request, subscribeToForum as signupToForum } from '../client/forum_client.ts'
import type { Account } from '../src/domain/account.ts'
import type { DemoAccountId } from './demo_accounts.ts'

export function signInWithDemoAccount(account: DemoAccountId): Promise<Account> {
  return request('/sign-in', 'POST', { account })
}

export async function subscribeToForum(forumId: string, email: string): Promise<void> {
  const signup = () => signupToForum(forumId, email)
  // Let the first signup set the shared inbox cookie before another tab submits.
  await (navigator.locks ? navigator.locks.request('demo-forum-signup', signup) : signup())
}
