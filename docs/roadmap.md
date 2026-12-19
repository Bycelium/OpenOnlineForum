# Product roadmap

## Available today

[Share a talk idea with other researchers](journeys/share_a_talk_idea_with_other_researchers/README.md)

## Candidate journeys

- **Bookmark a session.** A signed-out reader selects a talk to bookmark. After signing in, they return to the same talk with their interest saved. The author counts once toward interest in their own talk.
- **Follow a forum.** A follower receives an email about a new proposal with a link to mark interest in that proposal.

Decisions are open on which journey comes first, who can subscribe, and whether someone without an ATproto account can mark interest by email alone.

## Later ideas

- **Share availability.** Each person keeps one private calendar across forums and sets availability in 15-minute increments. A forum shows only aggregate availability for people interested in at least one of its sessions, counting each person once. Saving a bookmark may prompt for availability only when the next 28 days are entirely unanswered. Whether publishing a proposal also prompts is open.
- **Organize recurring editions.** One volunteer organizes each edition from ongoing proposals and publishes it with a venue link. Authors opt in by claiming a slot or indicating that none of the offered times work. Each forum can have one confirmed or live edition at a time. The edition opens automatically at its scheduled start and its schedule freezes.
- **Connect ATproto accounts.** The demo simulates sign-in. Real ATproto sign-in would use the existing [DID identity rule](domain/identity.md). Proposal records could live in their authors’ repositories. Open Online Forums reserves forum names and readable public addresses.

## Earlier planner prototype

The earlier prototype covered availability, programme drafting, slot claims, and organizer simulation.

- [Walkthrough with screenshots and simulator instructions](https://github.com/Bycelium/OpenOnlineForum/blob/885cd69e5282a48f407c6ef246f3ecb5e125eebb/README.md)
- [Historical domain notes](https://github.com/Bycelium/OpenOnlineForum/blob/885cd69e5282a48f407c6ef246f3ecb5e125eebb/docs/domain.md)
- [Source tree and tests](https://github.com/Bycelium/OpenOnlineForum/tree/885cd69e5282a48f407c6ef246f3ecb5e125eebb)

Use the current [use cases](use_cases/README.md) and [domain glossary](domain/README.md) for shipped behavior, fields, and types.
