# Mark interest

A reader wants to remember a talk they are interested in attending.

## Mark interest while signed in

- **Given** Bob is signed in and opens Alice's **What a sonar pass can miss**
- **When** he selects the outlined raised hand in the expanded talk's action row
- **Then** the hand fills in Oxford blue, the count rises from 1 to 2, and the talk appears under **My interests** in **Mapping the Ocean Floor**. The hosted site writes the public bookmark to Bob’s ATproto repository. The default demo simulates that behavior in memory.

## See what will be public

- **Given** a reader opens a talk by another account
- **When** they inspect the action row with touch, a pointer, or a keyboard
- **Then** a globe and **Your interest is public on ATproto** are always visible next to the hand and count. The hand has the accessible label **Mark interest** and shows that tooltip on hover or keyboard focus.

## Sign in to mark interest

- **Given** Bob is signed out and has opened Alice's talk
- **When** he selects **Mark interest** and [signs in](sign_in_with_atproto.md)
- **Then** he returns to the exact talk with his interest saved once. Cancellation preserves the intended talk for a retry in the same browser. Reload or Back and Forward after a completed save preserves the resulting state.

## Open your own talk

- **Given** Alice is signed in and opens her talk
- **When** she inspects the action row
- **Then** she sees the public count, which includes her once, and the usual edit and share actions. Her **My interests** view already includes the talk.

## Retry a failed bookmark

- **Given** Bob's request to mark interest cannot be saved
- **When** the request fails, including after he completes sign-in
- **Then** the talk stays open, the hand and count reflect the last known state, and he sees an error with a retry. If the signed-in account changed or expired, the action requires the current valid session.

## Related documents

- [Bookmark](../domain/bookmark.md)
- [Talk](../domain/talk.md)
- [Authentication](../domain/authentication.md)
- [Find the sessions I want to attend](../journeys/find_the_sessions_i_want_to_attend/README.md)
