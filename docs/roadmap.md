# Product roadmap

For current behavior, see the [journeys](journeys/README.md), [use cases](use_cases/README.md), and [domain rules](domain/README.md).

## First hosted pilot

- Deploy the pilot at `openonlineforums.org` once OVHcloud provisioning can proceed. [Hosted pilot deployment guide](../infra/README.md)
- On the live site, follow [Share a talk idea with other researchers](journeys/share_a_talk_idea_with_other_researchers/README.md) with a verified ATproto account. Sign in, create a forum, publish a talk, and open the shared link while signed out. After an application restart, check that the forum and talk are still available at the same URLs.
- Consider adding automated checks for secrets and known vulnerabilities in the built image before publication. [CI workflow](../.github/workflows/ci.yml)

## Candidate journeys

- **Edit a talk proposal.** An author wants to correct a proposal they already shared and keep its public link working. Decide which fields authors can revise and what readers see after an edit, using the existing [authorship DID](domain/talk.md#rules) and [permanent slug](domain/slug.md#lifecycle) rules.
- **Remove a talk proposal.** An author wants to withdraw a proposal they already published. Decide how authors can remove their own proposals and what readers see when opening an existing public link.
- **Reuse a talk proposal.** Start from an editable draft prefilled from an earlier proposal. Publish it as an independent proposal linked to the original, either in another forum or as a rerun in a future edition. Each publication can reach a fresh audience and be scheduled independently. The [earlier planner prototype](https://github.com/Bycelium/OpenOnlineForum/blob/885cd69e5282a48f407c6ef246f3ecb5e125eebb/README.md) illustrates reruns.
- **Bookmark a session.** A signed-out reader selects a talk to bookmark. After signing in, they return to the same talk with their interest saved. The author counts once toward interest in their own talk.

Adding a way to mark interest from an email comes after **Bookmark a session**.

## Later ideas

- **Support newcomer signup.** Decide how people without an ATproto account can get started.
- [Send forum digests](use_cases/send_forum_digest.md). Each forum with new session proposals sends its own summary, at most once a day per address. The schedule is still open. Unsubscribing affects only that forum. See the [planned order of updates](domain/forum_digest.md#rules).
- **Enable forum email subscriptions on the hosted site.** Open Online Forums manages subscriptions, opt-outs, and digest history. An email provider delivers each prepared message and reports bounces and complaints.
- **Share availability.** Each person keeps one private calendar across forums and sets availability in 15-minute increments. A forum shows only aggregate availability for people interested in at least one of its sessions, counting each person once. For each slot, organizers see how many people are available and what percentage of respondents that represents. A slot showing **18 available · 75%** could show **18 available, 6 unavailable, 6 unanswered** in its details. The availability journey will decide whether participants opt in once for all forums where they have an active interest or separately for each forum before their answers count. This is separate from when to prompt for calendar entry. Saving a bookmark may prompt for availability only when the next 28 days are entirely unanswered. Whether publishing a proposal also prompts is open.
  - **ATproto compatibility.** Build the private 15-minute calendar and organizer totals around how participants answer for specific dates. Reuse parts of the [draft ATproto scheduling proposal](https://discourse.atmosphere.community/t/proposal-scheduling-in-the-calendar-namespace-calendar-availability-and-calendar-booking/1430) where they fit. Once the calendar works, use examples such as a participant marking one Tuesday’s slots unavailable and leaving the next Tuesday unanswered to decide whether to contribute changes to the proposal.
- **Organize recurring editions.** One volunteer organizes each edition from ongoing proposals and publishes it with a venue link. Authors opt in by claiming a slot or indicating that none of the offered times work. Each forum can have one confirmed or live edition at a time. The edition opens automatically at its scheduled start and its schedule freezes.
- **Meet in virtual rooms.** Future editions can include a virtual venue link that supports informal conversations between talks and parallel sessions. Add rooms as needed so physical room capacity does not limit who can present.
- **Explore personal storage.** Consider personal storage for bookmarks and private availability.
- **Extend ATproto public records.** Add indexing and synchronization for public discovery.
