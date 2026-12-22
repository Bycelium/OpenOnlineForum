# Sign in with ATproto

A visitor wants to sign in to create a forum or publish a session. The hosted pilot uses existing ATproto accounts. The local app also offers two predefined demo accounts on its sign-in page. The default `pnpm dev` and local `pnpm preview` modes share in-memory forums, sessions, and bookmarks across accounts. The optional local PDS demo uses the same choices. The Open Online Forums repository stores forums and talks, and the Alice and Bob test repositories store their bookmarks. Each browser profile has one active account at a time.

## Sign in on the hosted pilot

- **Given** Alice is signed out and has an existing ATproto account
- **When** she opens **Sign in** from the hosted pilot header or selects an action that requires an account, reads **Your interest is public on ATproto**, enters her handle in **ATProto handle**, selects **Sign in with ATProto**, and completes sign-in at her provider
- **Then** she returns to the page or form she requested and stays signed in for 12 hours. She can create forums, publish sessions, and mark interest in talks. Anyone can browse public forums and sessions while signed out.

## Use the combined sign-in page in the local demo

- **Given** Alice is signed out and starts the app with `pnpm dev` at `http://127.0.0.1:5173/` or opens the local `pnpm preview`
- **When** she opens **Sign in** from the header or selects an action that requires an account
- **Then** the sign-in page shows the **ATProto handle** field and a full-width **Sign in with ATProto** button first, followed by the predefined **Alice** and **Bob** demo account choices. The local sign-in page shows **Your interest is public on ATproto** when sign-in follows an interest action.

## Rotate example handles in the empty field

- **Given** the **ATProto handle** field is empty and unfocused
- **When** its example placeholder is shown
- **Then** it starts with `yourname.aster.id` and cycles vertically upward every two seconds through `yourname.bsky.social` and `yourname.eurosky.social`, then returns to `yourname.aster.id`. The examples suggest handles and do not limit which ATproto providers people can use.

## Respect focus and reduced motion

- **Given** the example placeholder is visible
- **When** the field receives focus or `prefers-reduced-motion` is active
- **Then** the rotation stops. It runs only while the field is empty and unfocused and reduced motion is not preferred. The example never becomes the field value. If Alice submits the field empty, the existing required-field validation remains and no provider sign-in starts.

## Sign in after choosing a protected action

- **Given** Alice is signed out and selects **Create a forum** in the directory or **Add a session** in a forum
- **When** she signs in with ATproto or chooses **Alice** or **Bob** under **Demo accounts**
- **Then** she continues to the selected forum creation form or that forum’s session form.

## Sign in after marking interest

- **Given** Bob is signed out and chooses **I'm interested** on a talk
- **When** the sign-in page shows **Your interest is public on ATproto** and he completes sign-in in the same browser
- **Then** the app saves his interest in that talk once using the account he signed in with. A cancelled or failed sign-in allows him to retry in the same browser before the sign-in attempt expires.

## Sign in with an existing ATproto account

- **Given** Alice is viewing the sign-in page
- **When** she enters an existing ATproto handle in **ATProto handle**, with or without a leading `@`, selects **Sign in with ATProto**, and authenticates with the provider
- **Then** the app signs her in to that existing [Account](../domain/account.md) using the `atproto` scope and, on the hosted site, permission to create and delete the collection records for her public [bookmarks](../domain/bookmark.md). Any valid ATproto handle is accepted regardless of provider. A standalone sign-in leaves repository records unchanged.

## Find and preview a public account

- **Given** Alice is signed out on the sign-in page
- **When** she types or pastes at least three handle characters, excluding an optional leading `@`
- **Then** the browser immediately searches `public.api.bsky.app`. Up to five accounts appear in a floating list below the field, with full handles, display names, and avatar thumbnails where available. The controls stay in place. An exact match shows a preview. Typing or hovering never starts sign-in.

## Start sign-in from a public account match

- **Given** the sign-in page shows a public account match
- **When** Alice clicks or taps the match, or highlights it with the keyboard and presses **Enter**
- **Then** the page fills the full handle, shows its public profile preview, and starts the existing provider sign-in flow. If starting sign-in fails, the preview remains on the sign-in page. If it starts, Alice completes authentication with the provider and returns to the page or form she requested.

## Edit a handle or dismiss matches

- **Given** Alice has typed a handle or selected a public account match
- **When** she edits the handle, presses **Escape** while matches are open, or clicks or taps outside the matches
- **Then** the browser waits 100 milliseconds after later edits. Fewer than three handle characters clear the matches and preview. Reaching three again starts a search immediately. **Escape** or a click or tap outside the list dismisses it and preserves the typed handle. Keyboard and manual sign-in remain available.

## Continue with a typed handle

- **Given** Alice is entering a handle and either public account lookup is unavailable or no match is highlighted
- **When** she presses **Enter** or chooses **Sign in with ATProto**
- **Then** the page starts the existing provider sign-in flow with her current typed handle. Public profile data is optional and advisory, and lookup availability does not restrict providers or prevent manual sign-in.

## Sign in with a predefined demo account

- **Given** Charlie is viewing the local demo sign-in page without provider connectivity
- **When** he selects **Alice** or **Bob** under **Demo accounts**
- **Then** he signs in to that predefined account offline and sees the same local forums and sessions as a person using ATproto sign-in. The demo account choices cannot be created or changed in the app.

## Return to the requested page after sign-in

- **Given** Alice started sign-in from the directory, a forum, a specific talk, the forum creation form, or a forum’s session form
- **When** she signs in with ATproto or a demo account
- **Then** the app returns her to that same directory, forum, exact talk, or form. If the requested URL doesn’t match a supported local route, she returns to the public directory.

## Cancel ATproto sign-in

- **Given** Alice started ATproto sign-in from a public page or author form and the provider is open
- **When** she cancels authentication
- **Then** no session starts. She returns to the sign-in page with the original destination preserved so she can retry or leave sign-in.

## Retry after an ATproto sign-in error

- **Given** Alice started ATproto sign-in from a public page or author form and the provider reports an error
- **When** she returns to the sign-in page
- **Then** she sees an error and can retry with the original destination preserved. No session starts until authentication succeeds.

## Switch accounts

- **Given** Alice is signed in and Bob wants to use the same browser
- **When** Alice [signs out](sign_out.md) and Bob signs in with ATproto or selects **Bob** under **Demo accounts**
- **Then** Bob becomes the account for the single active browser session and returns to the requested page.

## Keep actions tied to the active account

- **Given** a page still shows Alice after the browser session has changed to Bob in another tab
- **When** Alice tries a protected action from the stale page
- **Then** the app explains that the signed-in account changed, rejects the request entirely, and keeps Bob’s session active. The existing [sign-out](sign_out.md), [forum creation](create_forum.md), and [session publication](publish_talk.md) rules apply. The same account check applies to [marking interest](mark_interest.md) and [removing interest](remove_interest.md).

## Related documents

- [Account](../domain/account.md)
- [Authentication](../domain/authentication.md)
- [Sign out](sign_out.md)
- [Create a forum](create_forum.md)
- [Publish a talk](publish_talk.md)
- [Mark interest](mark_interest.md)
- [Share a talk idea with other researchers](../journeys/share_a_talk_idea_with_other_researchers/README.md)
