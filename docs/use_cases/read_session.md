# Read a session

A reader wants to open an exact session from its public link.

## Open a session while signed out

- **Given** Charlie is signed out and has the public link to **Who gets credit for replication?** in **Rethink Scientific Incentives**
- **When** he opens `/rethink-scientific-incentives/who-gets-credit-for-replication`
- **Then** the forum banner shows the name and founding description, and the linked session opens in its place in the [session list](browse_sessions.md). The session row shows its title, **Talk** label, [author credit](browse_sessions.md#show-the-session-author-credit), publication date, and public interest count. The plain-text abstract opens below the row with line breaks preserved. Below the abstract, he sees the author’s **15-minute** estimate and **English** presentation language. He can [copy the same public link](share_session.md) by opening **Share** below the session row and selecting **Copy link**.

## Read the expanded session row

- **Given** a reader is browsing a forum with multiple talks
- **When** they open one talk in the list
- **Then** the title, **Talk** label, author credit, publication date, and hand count keep their positions within the row. The [same author credit](browse_sessions.md#show-the-session-author-credit) appears in both collapsed and expanded states. The title uses the same typography in both states and becomes a heading when expanded. The hand stays in the session row. **Share** and the author’s **Edit session** action appear with the expanded details beneath it. On narrow screens, longer titles can wrap in both states. At widths of 600 pixels or less, the 18-pixel hand and 14-pixel count sit together at the center of the metadata line. The hand keeps a touch target of at least 44 by 44 pixels. The first lines of the abstract flow beside the actions, and the remaining lines use the full width beneath them.

## See public interest

- **Given** a reader opens a talk with a [bookmark](../domain/bookmark.md)
- **When** they view it in the list or open its details
- **Then** the session row shows the public interest count. A reader who can [mark interest](mark_interest.md) sees an outlined raised hand. The author and anyone who has bookmarked the talk see a filled hand. The [remove interest](remove_interest.md) action applies to bookmarks. Authors count automatically.

## Open an unavailable session

- **Given** Charlie has a link with a talk slug that does not exist in the forum named by the link
- **When** he opens the link
- **Then** the page explains that the requested session could not be opened. Charlie can ask the sender to share the link again.

## Wait for session details

- **Given** Charlie opens a session from a forum list and its details are slow to arrive
- **When** the details request remains pending for 200 milliseconds
- **Then** the session title and forum stay visible, an accessible loading status is available, and placeholders matching the session details appear until the details arrive.

## Open an edited session

- **Given** Charlie has the link to Alice’s talk and Alice has saved an [edit](edit_talk.md)
- **When** he opens the same link while signed out
- **Then** the session opens at that address with the revised title, abstract, estimate, and presentation language. The same session row shows the [same author credit](browse_sessions.md#show-the-session-author-credit) and original publication date. The last edit date appears with the details beneath the row.

## Read during a storage interruption

- **Given** the hosted service has a complete snapshot containing Alice’s talk and the PDS is temporarily unavailable, including after an application restart
- **When** Charlie opens the talk’s public link
- **Then** he can read its details from the last complete snapshot.

## Open a session before the first snapshot

- **Given** the hosted service has no complete public-record snapshot and cannot reach the PDS
- **When** Charlie opens Alice’s talk link
- **Then** the page offers a retry and the data request returns HTTP 503.

## Related documents

- [Session](../domain/session.md)
- [Talk](../domain/talk.md)
- [Slug](../domain/slug.md)
- [Forum](../domain/forum.md)
- [Account](../domain/account.md)
- [Estimated duration](../domain/estimated_duration.md)
- [Subscribe to forum emails](subscribe_to_forum_emails.md)
- [Share a talk idea with other researchers](../journeys/share_a_talk_idea_with_other_researchers/README.md)
- [Subscribe to forum emails journey](../journeys/subscribe_to_forum_emails/README.md)
- [Clarify what a shared session will cover](../journeys/clarify_what_a_shared_session_will_cover/README.md)
