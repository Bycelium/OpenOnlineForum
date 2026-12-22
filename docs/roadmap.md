# Product roadmap

For current behavior, see the [journeys](journeys/README.md), [use cases](use_cases/README.md), and [domain rules](domain/README.md).

## Candidate journeys

- **Reuse a talk.** Start from an editable draft prefilled from an earlier session. Publish it as an independent session linked to the original, either in another forum or as a rerun in a future edition. Each publication can reach a fresh audience and be scheduled independently. The [earlier planner prototype](https://github.com/Bycelium/OpenOnlineForum/blob/885cd69e5282a48f407c6ef246f3ecb5e125eebb/README.md) illustrates reruns.
- **Mark interest from a digest.** Let a reader select a talk in an email, review that their [interest is public](domain/bookmark.md), and confirm it with their ATproto account. Keep ordinary email links safe to preview.

## Later ideas

- **Discover an author’s work.** Explore public author pages where readers can find more talks by the same person, even if their handle changes.
- **Consider session withdrawal if authors ask for it.** Authors can already communicate a cancellation by [editing session details](journeys/clarify_what_a_shared_session_will_cover/README.md).
- **Support newcomer signup.** Decide how people without an ATproto account can get started.
- **Consider adding future event dates to forum digests.** List event date announcements before new sessions. Private scheduling notices for bookmarked sessions would require separate opt-in and address authorization, and would appear between event dates and new sessions.
- **Share availability.** Each person keeps one private calendar across forums and sets availability in 15-minute increments. A forum shows only aggregate availability for people interested in at least one of its sessions, counting each person once. For each slot, organizers see how many people are available and what percentage of respondents that represents. A slot showing **18 available · 75%** could show **18 available, 6 unavailable, 6 unanswered** in its details. The availability journey will decide whether participants opt in once for all forums where they have an active interest or separately for each forum before their answers count. This is separate from when to prompt for calendar entry. Saving a bookmark may prompt for availability only when the next 28 days are entirely unanswered. Whether publishing a session also prompts is open.
  - **ATproto compatibility.** Build the private 15-minute calendar and organizer totals around how participants answer for specific dates. Reuse parts of the [ATproto scheduling draft](https://discourse.atmosphere.community/t/proposal-scheduling-in-the-calendar-namespace-calendar-availability-and-calendar-booking/1430) where they fit. Once the calendar works, use examples such as a participant marking one Tuesday’s slots unavailable and leaving the next Tuesday unanswered to decide whether to contribute changes to the draft.
- **Organize recurring editions.** One volunteer organizes each edition from ongoing sessions and publishes it with a venue link. Authors opt in by claiming a slot or indicating that none of the offered times work. Each forum can have one confirmed or live edition at a time. The edition opens automatically at its scheduled start and its schedule freezes. Later slot planning can group short talks and leave transition time between talks.
- **Meet in virtual rooms.** Future editions can include a virtual venue link that supports informal conversations between talks and parallel sessions. Add rooms as needed so physical room capacity does not limit who can present.
- **Store availability privately.** Explore personal ATproto storage for availability and decide how a participant can share answers with organizers who need aggregate counts.
- **Discover bookmarks across the network.** Explore finding public interest records in participant repositories the site has never encountered. Plan for changes, deletions and recovery across independent PDSs.
- **Keep sign-in across restarts.** Decide how long a browser should stay signed in and how to store, refresh and revoke the associated authorization securely across deployments.
- **Check built images before publication.** Consider scanning the finished container for secrets and known vulnerabilities in the [CI workflow](../.github/workflows/ci.yml).
