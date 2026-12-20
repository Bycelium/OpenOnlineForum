# Product roadmap

## Available in the local demo

- [Share a talk idea with other researchers](journeys/share_a_talk_idea_with_other_researchers/README.md)
- [Subscribe to forum emails](journeys/subscribe_to_forum_emails/README.md). Anyone can subscribe with an email address, without an ATproto account. Signup starts immediately for the whole forum. The local demo captures a simulated email for each new proposal and sends no real email. Readers can open the exact proposal from its link and confirm unsubscribe on the page.
- [Sign in with ATproto](use_cases/sign_in_with_atproto.md). Local development and preview offer authentication for existing ATproto accounts and offline Alice and Bob demo accounts. Both use the same in-memory forums and proposals, with one active account per browser profile. Newcomer signup and browser-session policy remain open.

## Candidate journeys

- **Bookmark a session.** A signed-out reader selects a talk to bookmark. After signing in, they return to the same talk with their interest saved. The author counts once toward interest in their own talk.

Adding a way to mark interest from an email comes after **Bookmark a session**.

## Later ideas

- [Send forum digests](use_cases/send_forum_digest.md). Each forum with new session proposals sends its own summary, at most once a day per address. The schedule is still open. Unsubscribing affects only that forum. See the [planned order of updates](domain/forum_digest.md#rules).
- **Deliver forum updates to mailboxes.** Open Online Forums manages subscriptions, opt-outs, and digest history. An email provider delivers each prepared message and reports bounces and complaints.
- **Share availability.** Each person keeps one private calendar across forums and sets availability in 15-minute increments. A forum shows only aggregate availability for people interested in at least one of its sessions, counting each person once. For each slot, organizers see how many people are available and what percentage of respondents that represents. A slot showing **18 available · 75%** could show **18 available, 6 unavailable, 6 unanswered** in its details. The availability journey will decide whether participants opt in once for all forums where they have an active interest or separately for each forum before their answers count. This is separate from when to prompt for calendar entry. Saving a bookmark may prompt for availability only when the next 28 days are entirely unanswered. Whether publishing a proposal also prompts is open.
  - **ATproto compatibility.** Build the private 15-minute calendar and organizer totals around how participants answer for specific dates. Reuse parts of the [draft ATproto scheduling proposal](https://discourse.atmosphere.community/t/proposal-scheduling-in-the-calendar-namespace-calendar-availability-and-calendar-booking/1430) where they fit. Once the calendar works, use examples such as a participant marking one Tuesday’s slots unavailable and leaving the next Tuesday unanswered to decide whether to contribute changes to the proposal.
- **Organize recurring editions.** One volunteer organizes each edition from ongoing proposals and publishes it with a venue link. Authors opt in by claiming a slot or indicating that none of the offered times work. Each forum can have one confirmed or live edition at a time. The edition opens automatically at its scheduled start and its schedule freezes.
- **Meet in virtual rooms.** Future editions can include a virtual venue link that supports informal conversations between talks and parallel sessions. Add rooms as needed so physical room capacity does not limit who can present.
- **Connect ATproto public records.** Open Online Forums will store public [forum records](domain/forum.md) in its own ATproto repository and credit each creator. It will enforce unique [forum names](domain/forum_name.md) and permanent [public addresses](domain/slug.md). Then work through the following steps in order.
  1. Decide who owns proposal records. Authors’ repositories remain a possibility.
  2. Decide how edits and deletions work and how proposal links stay stable.
  3. Define Lexicons for the agreed public records.
  4. Decide what permission to request for the first repository write, then test forum and proposal records with test accounts in an isolated [local PDS](https://github.com/bluesky-social/atproto/blob/main/packages/dev-env/README.md) alongside local DID resolution. Sign-in alone needs no PDS setup.
  5. Add indexing and synchronization for public discovery.
  6. Set up the Open Online Forums ATproto account, deployment, and durable storage.

## Earlier planner prototype

The earlier prototype covered availability, programme drafting, slot claims, and organizer simulation.

- [Walkthrough with screenshots and simulator instructions](https://github.com/Bycelium/OpenOnlineForum/blob/885cd69e5282a48f407c6ef246f3ecb5e125eebb/README.md)
- [Historical domain notes](https://github.com/Bycelium/OpenOnlineForum/blob/885cd69e5282a48f407c6ef246f3ecb5e125eebb/docs/domain.md)
- [Source tree and tests](https://github.com/Bycelium/OpenOnlineForum/tree/885cd69e5282a48f407c6ef246f3ecb5e125eebb)

Use the current [use cases](use_cases/README.md) and [domain glossary](domain/README.md) for shipped behavior, fields, and types.
