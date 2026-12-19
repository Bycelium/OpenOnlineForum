# Read a proposal

A reader wants to open an exact proposal from its public link.

## Open a proposal while signed out

- **Given** Charlie is signed out and has the public link to **Who gets credit for replication?** in **Rethink Scientific Incentives**
- **When** he opens `/rethink-scientific-incentives/who-gets-credit-for-replication`
- **Then** the forum banner shows the name and founding description, and the linked proposal opens in its place in the [proposal list](browse_proposals.md). Charlie sees its title, **Talk** label, author’s handle, publication date, and plain-text abstract with its line breaks preserved. He can [copy the same public link](share_proposal.md) from **Share** beside the title.

## Open an unavailable proposal

- **Given** Charlie has a link with a talk slug that does not exist in the forum named by the link
- **When** he opens the link
- **Then** the page explains that the requested proposal could not be opened. Charlie can ask the sender to share the link again.

## Related documents

- [Session](../domain/session.md)
- [Talk](../domain/talk.md)
- [Slug](../domain/slug.md)
- [Forum](../domain/forum.md)
- [Identity](../domain/identity.md)
- [Subscribe to forum emails](subscribe_to_forum_emails.md)
- [Share a talk idea with other researchers](../journeys/share_a_talk_idea_with_other_researchers/README.md)
- [Subscribe to forum emails journey](../journeys/subscribe_to_forum_emails/README.md)
