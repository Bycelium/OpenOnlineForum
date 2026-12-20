# Product roadmap

## Available in the local demo

- [Share a talk idea with other researchers](journeys/share_a_talk_idea_with_other_researchers/README.md)
- [Subscribe to forum emails](journeys/subscribe_to_forum_emails/README.md). Anyone can subscribe with an email address, without an ATproto account. Signup starts immediately for the whole forum. The local demo captures a simulated email for each new proposal and sends no real email. Readers can open the exact proposal from its link and confirm unsubscribe on the page.
- [Sign in with ATproto](use_cases/sign_in_with_atproto.md). Local development and preview offer authentication for existing ATproto accounts and Alice and Bob demo accounts, with one active account per browser profile. The default demo keeps forums and proposals in memory. Newcomer signup and browser-session policy remain open.
- **ATproto public records in an optional local demo.** Run `pnpm dev:pds` to use the same demo with a disposable local ATproto personal data server (PDS). Test accounts represent Open Online Forums, Alice, and Bob. The Open Online Forums repository owns the public [forum records](domain/forum.md) and [talk proposals](domain/talk.md), which credit each creator or author by DID and handle. Forum [names](domain/forum_name.md) and public [slugs](domain/slug.md) follow the same rules in both demo modes.

## First hosted pilot

- Reuse the public forum, talk publication, and sharing pages from the local demo. Readers can open public links while signed out. People can [sign in with an existing ATproto account](use_cases/sign_in_with_atproto.md#sign-in-on-the-hosted-pilot). Any verified ATproto account can create forums and publish talks.
- The planned deployment uses OVHcloud Public Cloud d2-2 in France at `openonlineforums.org`, with an Open Online Forums ATproto account and persistent storage for public forums and talks. Infrastructure supports automatic releases after checks pass. The site is not yet live. [Hosted pilot deployment guide](../infra/README.md)
- The pilot leaves forum email subscriptions for a later release. The Alice and Bob demo accounts and simulated newsletter workflow remain available in the local demo.

## Candidate journeys

- **Edit or delete a talk proposal.** Decide how authors can revise or remove their own proposals and what readers see at an existing public link.
- **Reuse a talk proposal.** Start from an editable draft prefilled from an earlier proposal. Publish it as an independent proposal linked to the original, either in another forum or as a rerun in a future edition. Each publication can reach a fresh audience and be scheduled independently. The [earlier planner prototype](#earlier-planner-prototype) illustrates reruns.
- **Bookmark a session.** A signed-out reader selects a talk to bookmark. After signing in, they return to the same talk with their interest saved. The author counts once toward interest in their own talk.

Adding a way to mark interest from an email comes after **Bookmark a session**.

## Later ideas

- [Send forum digests](use_cases/send_forum_digest.md). Each forum with new session proposals sends its own summary, at most once a day per address. The schedule is still open. Unsubscribing affects only that forum. See the [planned order of updates](domain/forum_digest.md#rules).
- **Deliver forum updates to mailboxes.** Open Online Forums manages subscriptions, opt-outs, and digest history. An email provider delivers each prepared message and reports bounces and complaints.
- **Share availability.** Each person keeps one private calendar across forums and sets availability in 15-minute increments. A forum shows only aggregate availability for people interested in at least one of its sessions, counting each person once. For each slot, organizers see how many people are available and what percentage of respondents that represents. A slot showing **18 available · 75%** could show **18 available, 6 unavailable, 6 unanswered** in its details. The availability journey will decide whether participants opt in once for all forums where they have an active interest or separately for each forum before their answers count. This is separate from when to prompt for calendar entry. Saving a bookmark may prompt for availability only when the next 28 days are entirely unanswered. Whether publishing a proposal also prompts is open.
  - **ATproto compatibility.** Build the private 15-minute calendar and organizer totals around how participants answer for specific dates. Reuse parts of the [draft ATproto scheduling proposal](https://discourse.atmosphere.community/t/proposal-scheduling-in-the-calendar-namespace-calendar-availability-and-calendar-booking/1430) where they fit. Once the calendar works, use examples such as a participant marking one Tuesday’s slots unavailable and leaving the next Tuesday unanswered to decide whether to contribute changes to the proposal.
- **Organize recurring editions.** One volunteer organizes each edition from ongoing proposals and publishes it with a venue link. Authors opt in by claiming a slot or indicating that none of the offered times work. Each forum can have one confirmed or live edition at a time. The edition opens automatically at its scheduled start and its schedule freezes.
- **Meet in virtual rooms.** Future editions can include a virtual venue link that supports informal conversations between talks and parallel sessions. Add rooms as needed so physical room capacity does not limit who can present.
- **Explore personal storage.** Consider personal storage for bookmarks and private availability.
- **Extend ATproto public records.** Add indexing and synchronization for public discovery.

## Earlier planner prototype

The earlier prototype covered availability, programme drafting, slot claims, and organizer simulation.

- [Walkthrough with screenshots and simulator instructions](https://github.com/Bycelium/OpenOnlineForum/blob/885cd69e5282a48f407c6ef246f3ecb5e125eebb/README.md)
- [Historical domain notes](https://github.com/Bycelium/OpenOnlineForum/blob/885cd69e5282a48f407c6ef246f3ecb5e125eebb/docs/domain.md)
- [Source tree and tests](https://github.com/Bycelium/OpenOnlineForum/tree/885cd69e5282a48f407c6ef246f3ecb5e125eebb)

Use the current [use cases](use_cases/README.md) and [domain glossary](domain/README.md) for shipped behavior, fields, and types.
