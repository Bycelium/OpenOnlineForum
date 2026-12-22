import { readResponse, sendRequest, subscribeToForum as signupToForum } from '../client/forum_client.ts'
import type { BookmarkSignIn } from '../src/app/bookmark_sign_in.ts'
import type { Account } from '../src/domain/account.ts'
import type { DemoAccountId } from './demo_accounts.ts'

export async function signInWithDemoAccount(account: DemoAccountId, returnTo: string, bookmark?: BookmarkSignIn) {
  const response = await sendRequest('/sign-in', 'POST', { account, returnTo, bookmark })
  const signedIn = await readResponse<Account>(response)
  return { account: signedIn, intent: response.headers.get('X-Bookmark-Intent') ?? undefined }
}

export async function subscribeToForum(forumId: string, email: string): Promise<void> {
  const signup = () => signupToForum(forumId, email)
  // Let the first signup set the shared inbox cookie before another tab submits.
  await (navigator.locks ? navigator.locks.request('demo-forum-signup', signup) : signup())
}
