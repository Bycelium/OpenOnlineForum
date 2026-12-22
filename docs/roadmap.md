# Product roadmap

For current behavior, see the [journeys](journeys/README.md), [use cases](use_cases/README.md), and [domain rules](domain/README.md).

## First hosted pilot

- On the live site, follow [Share a talk idea with other researchers](journeys/share_a_talk_idea_with_other_researchers/README.md) with a verified ATproto account. Sign in, create a forum, publish a talk, and open the shared link while signed out. After an application restart, check that the forum and talk are still available at the same URLs. [Hosted pilot operations](../infra/README.md#release-operations)
- During a planned pilot check, verify that the hosted directory and existing sessions remain readable from a completed AppView snapshot across an application restart while the PDS is unavailable, then verify synchronization resumes when it returns. [Recovery operations](../infra/README.md#release-operations)
- Consider adding automated checks for secrets and known vulnerabilities in the built image before publication. [CI workflow](../.github/workflows/ci.yml)

## Candidate journeys

- **Reuse a talk.** Start from an editable draft prefilled from an earlier session. Publish it as an independent session linked to the original, either in another forum or as a rerun in a future edition. Each publication can reach a fresh audience and be scheduled independently. The [earlier planner prototype](https://github.com/Bycelium/OpenOnlineForum/blob/885cd69e5282a48f407c6ef246f3ecb5e125eebb/README.md) illustrates reruns.
- **Bookmark a session.** A signed-out reader selects a talk to bookmark. After signing in, they return to the same talk with their interest saved. The author counts once toward interest in their own talk.

Adding a way to mark interest from an email comes after **Bookmark a session**.

## Later ideas

- **Consider session withdrawal if authors ask for it.** Authors can already communicate a cancellation by [editing session details](journeys/clarify_what_a_shared_session_will_cover/README.md).
- **Support newcomer signup.** Decide how people without an ATproto account can get started.
- **Enable forum email subscriptions on the hosted site.** Provision and verify the mail provider, sender domain, reply contact, and delivery event webhook before enabling [forum digests](use_cases/send_forum_digest.md) in production.
- **Consider adding future event dates to forum digests.** List event date announcements before new sessions. Private scheduling notices for bookmarked sessions would require separate opt-in and address authorization, and would appear between event dates and new sessions.
- **Share availability.** Each person keeps one private calendar across forums and sets availability in 15-minute increments. A forum shows only aggregate availability for people interested in at least one of its sessions, counting each person once. For each slot, organizers see how many people are available and what percentage of respondents that represents. A slot showing **18 available · 75%** could show **18 available, 6 unavailable, 6 unanswered** in its details. The availability journey will decide whether participants opt in once for all forums where they have an active interest or separately for each forum before their answers count. This is separate from when to prompt for calendar entry. Saving a bookmark may prompt for availability only when the next 28 days are entirely unanswered. Whether publishing a session also prompts is open.
  - **ATproto compatibility.** Build the private 15-minute calendar and organizer totals around how participants answer for specific dates. Reuse parts of the [ATproto scheduling draft](https://discourse.atmosphere.community/t/proposal-scheduling-in-the-calendar-namespace-calendar-availability-and-calendar-booking/1430) where they fit. Once the calendar works, use examples such as a participant marking one Tuesday’s slots unavailable and leaving the next Tuesday unanswered to decide whether to contribute changes to the draft.
- **Organize recurring editions.** One volunteer organizes each edition from ongoing sessions and publishes it with a venue link. Authors opt in by claiming a slot or indicating that none of the offered times work. Each forum can have one confirmed or live edition at a time. The edition opens automatically at its scheduled start and its schedule freezes. Later slot planning can group short talks and leave transition time between talks.
- **Meet in virtual rooms.** Future editions can include a virtual venue link that supports informal conversations between talks and parallel sessions. Add rooms as needed so physical room capacity does not limit who can present.
- **Explore personal storage.** Consider how participants could write bookmarks and availability in their own storage. Availability remains private and opt-in, with only aggregate availability shown to organizers. A future design should decide how private answers are shared without assuming they appear in public records.
- **Extend ATproto public records.** Explore discovery of public participant interests across participant DIDs and PDSs. Account for external updates and deletions, with separate synchronization progress and recovery for each repository.
