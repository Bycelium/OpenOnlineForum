# Browse sessions

A visitor wants to scan and read sessions in a forum.

## Browse by publication date

- **Given** **Rethink Scientific Incentives** has **Who gets credit for replication?** and a more recently published talk titled **Rewarding shared research data**
- **When** Charlie opens the forum’s public address while signed out
- **Then** the **Sessions** region lists both sessions collapsed, newest first. Each summary shows its title, **Talk** label, author credit, public interest count, and publication date, such as **19 Dec 2026** for a session published on that UTC day. The tinted list header groups **Sessions** with the date sort and has a darker bottom divider. **Add a session** appears as the final full-width row with a leading plus icon.

## Show the session author credit

- **Given** a session has a published author DID and `@handle`
- **When** its row appears in the forum list
- **Then** the author credit shows their public Bluesky display name and circular avatar thumbnail when available from a lookup by that exact DID. The published `@handle` is available in the native hover title and appears once in the session link’s accessible description. If the display name is missing or lookup fails, the credit shows the published `@handle`. A missing or failed avatar image leaves no broken image icon. Optional profile data never delays the session list. The author credit does not navigate to a profile. The local demo provides profile data for Alice and Bob.

## Fit the published handle beside the name

- **Given** the author credit has both a display name and a published `@handle`
- **When** the row has space for both on one line
- **Then** a distinct handle follows the name in smaller, muted text. The name has priority at narrower widths. Compare the names after trimming whitespace and ignoring case and a leading `@`.

## Reverse the session order

- **Given** Charlie is viewing the forum’s session list
- **When** he selects **Date** twice, checking the order after each selection
- **Then** the first selection switches the list to oldest first, and the second restores newest first.

## Find my interests

- **Given** Bob is signed in and the forum has talks by Bob, talks he has bookmarked, and other talks
- **When** he selects **My interests** in the list header
- **Then** the list shows his own and bookmarked talks together in the current publication date order. The filter is part of the URL. A matching session stays open when the filter changes. Back and Forward restore the selection for the active account. Opening a filtered link while signed out shows the public list and preserves a direct talk link.

## Find no interests

- **Given** a forum has sessions and Bob has neither published nor bookmarked a talk there
- **When** he selects **My interests** in the list header
- **Then** the list shows **No sessions in your interests yet.** and offers **Show all sessions**.

## Open an inline session

- **Given** Charlie is on the forum page with both sessions collapsed
- **When** he selects the **Who gets credit for replication?** title or the surrounding row link
- **Then** the [session details](read_session.md#read-the-expanded-session-row) open beneath the same row, which scrolls into view as needed. The forum and other summary stay on screen throughout. The address bar shows the opened session’s public link.

## Find keyboard focus in the session list

- **Given** Charlie is browsing the sessions with his keyboard
- **When** he tabs to a session link and presses **Enter** to open it
- **Then** the title underline marks focus before and after opening. Focus follows the selected session, and the other buttons show their own focus indicators when reached.

## Move between sessions with the arrow keys

- **Given** Charlie has focus on a session link, one of its controls or the expanded article itself
- **When** he presses **Up** or **Down**
- **Then** focus moves to the previous or next visible session link in the current date order and filter. From a collapsed row, focus moves without opening a talk. From the expanded session, the adjacent talk opens in place and its address keeps the current filter. At the first and last sessions, moving beyond the list leaves focus and the current selection unchanged.

## Move between actions in one session

- **Given** Alice has focused a session link
- **When** she presses **Right** repeatedly and then **Left**
- **Then** focus moves between the link and the hand. An open talk also offers **Edit session** for its author, followed by **Share** for everyone. **Left** retraces the same controls. Focus stops at each end. Moving focus never activates an action. **Tab**, modified arrow keys, text editing and controls inside popovers and dialogs keep their usual behavior.

## Wait for a session list

- **Given** Charlie opened a forum from the directory and its sessions have not arrived
- **When** the request remains pending for 200 milliseconds
- **Then** the forum banner and **Sessions** heading remain visible, the loading status is accessible, and session-shaped placeholders appear until the list arrives.

## Open a direct forum link while loading

- **Given** Charlie opens a forum address directly and its information is slow to arrive
- **When** loading continues for 200 milliseconds
- **Then** the site header stays visible, an accessible loading status is available, and placeholders reserve space for the forum banner and sessions until the information arrives.

## Retry a session list

- **Given** Charlie opens a forum from the directory and its session list cannot be loaded
- **When** he selects **Try again** after the error appears
- **Then** the forum remains visible while the list is requested again, and the sessions appear when the retry succeeds.

## Switch the open session

- **Given** **Who gets credit for replication?** is open and **Rewarding shared research data** is collapsed
- **When** Charlie selects the **Rewarding shared research data** title or the surrounding row link
- **Then** it opens in place, the first session collapses, and the address shows the newly opened session’s public link.

## Collapse the open session

- **Given** **Rewarding shared research data** is open
- **When** Charlie selects the open session’s title or the surrounding row link labelled **Collapse session**
- **Then** both sessions are collapsed, the list keeps his place, and the address shows the forum’s public link.

## Revisit sessions with browser history

- **Given** Charlie opened **Who gets credit for replication?** from the forum list and then switched to **Rewarding shared research data**
- **When** he goes back and then forward in his browser
- **Then** going back reopens **Who gets credit for replication?** and going forward reopens **Rewarding shared research data**, each at its public address.

## Find no sessions in a forum

- **Given** Alice has created **Rethink Scientific Incentives** and shared its public link before anyone published a session
- **When** Charlie opens that link while signed out
- **Then** the forum banner shows **Rethink Scientific Incentives**, and **Sessions** shows a single **Add a session** row. Charlie can select the row to [add a talk](publish_talk.md) or use the banner to [subscribe to forum emails](subscribe_to_forum_emails.md).

## Browse during a storage interruption

- **Given** the hosted service has a complete snapshot of a forum and its sessions and the PDS is temporarily unavailable, including after an application restart
- **When** Charlie opens the forum
- **Then** the forum and session summaries from the last complete snapshot remain available in their usual order.

## Open a forum before the first snapshot

- **Given** the hosted service has no complete public-record snapshot and cannot reach the PDS
- **When** Charlie opens a forum address
- **Then** the page offers a retry and the data request returns HTTP 503.

## Open an unavailable forum

- **Given** Charlie has the address of a forum that is unavailable
- **When** he opens that address
- **Then** the page explains that the forum could not be opened.

## Browse after a session edit

- **Given** an author has [edited](edit_talk.md) the title of a published talk
- **When** Charlie opens the forum’s public link
- **Then** the edited session appears with its revised title and original publication date. The list still sorts by publication date.

## Open an edited session from an already open list

- **Given** Charlie has the forum list open and Alice [edits](edit_talk.md) her talk’s title in another browser
- **When** Charlie opens the talk from its row and then collapses it again
- **Then** the expanded session and browser tab show the revised title. After collapsing it, the row shows the revised title and still links to the same address.

## Related documents

- [Forum](../domain/forum.md)
- [Session](../domain/session.md)
- [Talk](../domain/talk.md)
- [Account](../domain/account.md)
- [Read a session](read_session.md)
- [Bookmark](../domain/bookmark.md)
- [Find the sessions I want to attend](../journeys/find_the_sessions_i_want_to_attend/README.md)
- [Subscribe to forum emails](subscribe_to_forum_emails.md)
- [Share a talk idea with other researchers](../journeys/share_a_talk_idea_with_other_researchers/README.md)
- [Subscribe to forum emails journey](../journeys/subscribe_to_forum_emails/README.md)
- [Clarify what a shared session will cover](../journeys/clarify_what_a_shared_session_will_cover/README.md)
