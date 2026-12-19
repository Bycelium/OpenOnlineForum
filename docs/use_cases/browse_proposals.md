# Browse proposals

A visitor wants to scan and read proposals in a forum.

## Browse by publication date

- **Given** **Rethink Scientific Incentives** has **Who gets credit for replication?** and a more recently published talk titled **Rewarding shared research data**
- **When** Charlie opens the forum’s public address while signed out
- **Then** the **Sessions** region lists both proposals collapsed, newest first. Each summary shows its title, **Talk** label, author’s handle, and publication date, such as **19 Dec 2026** for a proposal published on that UTC day. **Propose a session** appears as the final full-width row with a leading plus icon.

## Reverse the proposal order

- **Given** Charlie is viewing the forum’s proposal list
- **When** he selects **Date** twice, checking the order after each selection
- **Then** the first selection switches the list to oldest first, and the second restores newest first.

## Open an inline proposal

- **Given** Charlie is on the forum page with both proposals collapsed
- **When** he selects anywhere in the **Who gets credit for replication?** row
- **Then** it opens in place and scrolls into view as needed. The forum and other summary stay on screen throughout. The address bar shows the opened proposal’s public link.

## Switch the open proposal

- **Given** **Who gets credit for replication?** is open and **Rewarding shared research data** is collapsed
- **When** Charlie selects anywhere in the **Rewarding shared research data** row
- **Then** it opens in place, the first proposal collapses, and the address shows the newly opened proposal’s public link.

## Collapse the open proposal

- **Given** **Rewarding shared research data** is open
- **When** Charlie selects **Collapse proposal**
- **Then** both proposals are collapsed, the list keeps his place, and the address shows the forum’s public link.

## Revisit proposals with browser history

- **Given** Charlie opened **Who gets credit for replication?** from the forum list and then switched to **Rewarding shared research data**
- **When** he goes back and then forward in his browser
- **Then** going back reopens **Who gets credit for replication?** and going forward reopens **Rewarding shared research data**, each at its public address.

## Find no proposals in a forum

- **Given** Alice has created **Rethink Scientific Incentives** and shared its public link before anyone published a proposal
- **When** Charlie opens that link while signed out
- **Then** the forum banner shows **Rethink Scientific Incentives**, and **Sessions** shows a single **Propose a session** row. Charlie can select the row to [start a talk proposal](propose_talk.md) or use the banner to [subscribe to forum emails](subscribe_to_forum_emails.md).

## Open an unavailable forum

- **Given** Charlie has the address of a forum that is unavailable
- **When** he opens that address
- **Then** the page explains that the forum could not be opened.

## Related documents

- [Forum](../domain/forum.md)
- [Session](../domain/session.md)
- [Talk](../domain/talk.md)
- [Identity](../domain/identity.md)
- [Read a proposal](read_proposal.md)
- [Subscribe to forum emails](subscribe_to_forum_emails.md)
- [Share a talk idea with other researchers](../journeys/share_a_talk_idea_with_other_researchers/README.md)
- [Subscribe to forum emails journey](../journeys/subscribe_to_forum_emails/README.md)
