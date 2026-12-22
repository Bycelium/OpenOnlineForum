# Read a session

A reader wants to open an exact session from its public link.

## Open a session while signed out

- **Given** Charlie is signed out and has the public link to **Who gets credit for replication?** in **Rethink Scientific Incentives**
- **When** he opens `/rethink-scientific-incentives/who-gets-credit-for-replication`
- **Then** the forum banner shows the name and founding description, and the linked session opens in its place in the [session list](browse_sessions.md). Charlie sees its title, **Talk** label, **Published by** credit with the author’s handle, publication date, and plain-text abstract with its line breaks preserved. Below the abstract, he sees the author’s **15-minute** estimate and **English** presentation language. He can [copy the same public link](share_session.md) by opening **Share** beside the title and selecting **Copy link**.

## See public interest

- **Given** a reader opens a talk with a [bookmark](../domain/bookmark.md)
- **When** the details appear
- **Then** the action row shows the public interest count. A reader who can [mark interest](mark_interest.md) sees an outlined raised hand. A reader who has bookmarked it sees a filled hand and can [remove interest](remove_interest.md).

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
- **Then** the session opens at that address with the revised title, abstract, estimate, and presentation language. The publication date and last edit date are visible alongside the original byline.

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
