# Remove interest

A participant wants to remove a talk from their interests.

## Remove a saved interest

- **Given** Bob is signed in and has marked interest in Alice's **What a sonar pass can miss**
- **When** he selects the filled raised hand, labelled **Remove interest**
- **Then** the bookmark is removed, the hand returns to its outline, and the public count falls from 2 to 1. Hovering or using keyboard focus shows the current action in a tooltip.

## Remove a talk from My interests

- **Given** Bob has opened Alice's bookmarked talk from **My interests**
- **When** he selects **Remove interest**
- **Then** the talk leaves the filtered list and the forum address reflects the filtered list. Focus returns to **My interests**. The remaining sessions retain their publication order and an empty list offers a way back to all sessions.

## Retry a failed removal

- **Given** Bob's request to remove interest cannot be saved
- **When** the request fails
- **Then** the bookmark, selected hand, count, and filtered list retain their last known state. He sees an error with a retry.

## Related documents

- [Bookmark](../domain/bookmark.md)
- [Browse sessions](browse_sessions.md)
- [Find the sessions I want to attend](../journeys/find_the_sessions_i_want_to_attend/README.md)
