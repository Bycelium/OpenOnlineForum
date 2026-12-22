# Mark interest

A reader wants to remember a talk they are interested in attending.

## Mark interest while signed in

- **Given** Bob is signed in and opens Alice's **What a sonar pass can miss**
- **When** he selects the outlined raised hand labelled **I'm interested** beside the count in the session row
- **Then** the hand fills in Oxford blue, the count rises from 1 to 2, and the talk appears under **My interests** in **Mapping the Ocean Floor**. The hosted site writes the public bookmark to Bob’s ATproto repository. The default demo simulates that behavior in memory.

## Identify the interest action

- **Given** a reader opens a talk by another account and has yet to mark interest
- **When** they hover over the outlined hand or focus it with the keyboard
- **Then** the hand shows the tooltip **I'm interested** beside the public count. The button uses the same accessible label, with **Your interest is public on ATproto** as a screen-reader description. The hand is available on both collapsed and expanded sessions. Selecting it keeps the row in its current state.

## Sign in to mark interest

- **Given** Bob is signed out and has opened Alice's talk
- **When** he selects **I'm interested**, reads **Your interest is public on ATproto** on the sign-in page, and [signs in](sign_in_with_atproto.md)
- **Then** he returns to the exact talk with his interest saved once. Cancellation preserves the intended talk for a retry in the same browser. Reload or Back and Forward after a completed save preserves the resulting state.

## See automatic interest on your own talk

- **Given** Alice is signed in and sees one of her own talks in the list
- **When** she hovers over its muted outlined hand, focuses it with the keyboard, or taps it
- **Then** she sees **You’re counted automatically as the author** in a tooltip. Her authorship counts once and includes the talk in **My interests**. The hand only explains this state. Her count and bookmarks stay the same when she uses it.

## Retry a failed bookmark

- **Given** Bob's request to mark interest cannot be saved
- **When** the request fails, including after he completes sign-in
- **Then** the talk stays open, the hand and count reflect the last known state, and he sees an error with a retry. If the signed-in account changed or expired, the action requires the current valid session.

## Related documents

- [Bookmark](../domain/bookmark.md)
- [Talk](../domain/talk.md)
- [Authentication](../domain/authentication.md)
- [Find the sessions I want to attend](../journeys/find_the_sessions_i_want_to_attend/README.md)
