# Product roadmap

## Available in the local demo

- [Share a talk idea with other researchers](journeys/share_a_talk_idea_with_other_researchers/README.md)
- [Subscribe to forum emails](journeys/subscribe_to_forum_emails/README.md). Anyone can subscribe with an email address, without an ATproto account. Signup starts immediately for the whole forum. The local demo sends one email per new proposal to its private inbox. Readers can open the exact proposal and unsubscribe from that forum through the message.

## Candidate journeys

- **Bookmark a session.** A signed-out reader selects a talk to bookmark. After signing in, they return to the same talk with their interest saved. The author counts once toward interest in their own talk.

Adding a way to mark interest from an email comes after **Bookmark a session**.

## Later ideas

- [Send forum digests](use_cases/send_forum_digest.md). Each forum with new session proposals sends its own summary, at most once a day per address. The schedule is still open. Unsubscribing affects only that forum. See the [planned order of updates](domain/forum_digest.md#rules).
- **Deliver forum updates to mailboxes.** Open Online Forums manages subscriptions, opt-outs, and digest history. An email provider delivers each prepared message and reports bounces and complaints.
- **Share availability.** Each person keeps one private calendar across forums and sets availability in 15-minute increments. A forum shows only aggregate availability for people interested in at least one of its sessions, counting each person once. Saving a bookmark may prompt for availability only when the next 28 days are entirely unanswered. Whether publishing a proposal also prompts is open.
- **Organize recurring editions.** One volunteer organizes each edition from ongoing proposals and publishes it with a venue link. Authors opt in by claiming a slot or indicating that none of the offered times work. Each forum can have one confirmed or live edition at a time. The edition opens automatically at its scheduled start and its schedule freezes.
- **Connect ATproto accounts.** The demo simulates sign-in. Real ATproto sign-in would use the existing [DID identity rule](domain/identity.md). Proposal records could live in their authors’ repositories. Open Online Forums reserves forum names and readable public addresses.

## Earlier planner prototype

The earlier prototype covered availability, programme drafting, slot claims, and organizer simulation.

- [Walkthrough with screenshots and simulator instructions](https://github.com/Bycelium/OpenOnlineForum/blob/885cd69e5282a48f407c6ef246f3ecb5e125eebb/README.md)
- [Historical domain notes](https://github.com/Bycelium/OpenOnlineForum/blob/885cd69e5282a48f407c6ef246f3ecb5e125eebb/docs/domain.md)
- [Source tree and tests](https://github.com/Bycelium/OpenOnlineForum/tree/885cd69e5282a48f407c6ef246f3ecb5e125eebb)

Use the current [use cases](use_cases/README.md) and [domain glossary](domain/README.md) for shipped behavior, fields, and types.
