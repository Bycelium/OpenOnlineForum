# Remove interest

A participant wants to remove a talk from their interests.

## Remove a saved interest

- **Given** Bob is signed in and has marked interest in Alice's **What a sonar pass can miss**
- **When** he selects the filled raised hand, labelled **I'm not interested anymore**
- **Then** the bookmark is removed, the hand returns to its outline, and the public count falls from 2 to 1. Before removal, hovering or using keyboard focus shows **I'm not interested anymore** in a tooltip. The button uses the same accessible label in collapsed and expanded sessions. Selecting it on a collapsed session keeps the row closed.

## Remove a talk from My interests

- **Given** Bob has opened Alice's bookmarked talk from **My interests**
- **When** he selects **I'm not interested anymore**
- **Then** the talk leaves the filtered list and the forum address reflects the filtered list. Focus returns to **My interests**. The remaining sessions retain their publication order and an empty list offers a way back to all sessions.

## Remove a collapsed talk from My interests

- **Given** Bob is browsing **My interests** with one talk open and another bookmarked talk collapsed
- **When** he selects **I'm not interested anymore** on the collapsed talk
- **Then** that talk leaves the list and focus returns to **My interests**. The open talk stays open at the same filtered address.

## Try to remove interest in your own talk

- **Given** Alice is signed in and sees her own talk's filled hand, labelled **My interest as author**. The hand responds to activation. Hovering or focusing it leaves the row as it is.
- **When** she selects the hand using a mouse, keyboard, or touch
- **Then** the hand briefly shakes from side to side and an error appears in the lower-right corner reading **You cannot remove your own interest as author of this session**. Reduced motion skips the shake. Alice can dismiss the error using **Dismiss error** or **Escape**, or it clears after about six seconds. Further presses show the same single error and restart its dismissal timer. Her count, bookmarks, and row stay as they were, and focus stays on the hand if it was focused.

## Retry a failed removal

- **Given** Bob's request to remove interest cannot be saved
- **When** the request fails
- **Then** the bookmark, selected hand, count, and filtered list retain their last known state. He sees an error with a retry.

## Related documents

- [Bookmark](../domain/bookmark.md)
- [Browse sessions](browse_sessions.md)
- [Find the sessions I want to attend](../journeys/find_the_sessions_i_want_to_attend/README.md)
