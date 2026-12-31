# Product roadmap

The priority is to hold the first edition of [Rethink scientific incentives](https://openonlineforums.org/rethink-scientific-incentives). For current behavior, see the [journeys](journeys/README.md), [use cases](use_cases/README.md), and [domain rules](domain/README.md).

## The first edition

### Plan an edition

A volunteer can start drafting dates and time slots for one edition even when nobody has shared availability. While drafting the schedule, the organizer invites researchers to publish talks in the forum.

### Publish the available slots

The organizer publishes the dates, available slots, and a link to an external venue. Each forum can have only one confirmed or live edition at a time. As slots open, the forum could [invite authors by email](#forum-emails) to choose a time.

### Choose when to present

Authors claim an offered slot for a talk they have already published in the forum or indicate that none of the times work. The public programme takes shape as authors claim slots.

### Announce the edition

Once enough talks are scheduled, subscribers receive a separate email with the date and a link to the public programme. What counts as enough talks remains open.

### Meet and discuss

The edition opens automatically at the scheduled start, when its schedule freezes. Participants use the programme to see when talks are scheduled and follow the venue link to join. The first edition succeeds when researchers meet to present and discuss the first talks together.

## Forum emails

Today, the app sends [daily digests](domain/forum_digest.md) to readers who [subscribe by email](domain/forum_subscription.md), independently of any ATproto account.

| Planned message | Recipient | When |
| --- | --- | --- |
| New-session digest | Forum subscribers | Weekly when there are new sessions |
| Possible author invitation | Authors who authorize access to the email address linked to their ATproto account and agree to be contacted there | As slots open |
| [Edition announcement](#announce-the-edition) | Forum subscribers | Once enough talks are scheduled, before the meeting |

## Later ideas

### Share availability

Availability could help organizers choose time slots for later editions. Each participant would keep one private calendar across forums and answer in 15-minute increments. A forum would show aggregate availability for people interested in at least one of its talks, counting each person once. For each slot, an organizer would see the number available and the percentage of respondents they represent. A slot could show **18 of 24 respondents available (75%)**, with **18 available, 6 unavailable, 6 unanswered** in its details.

Decide whether participants authorize counting their answers across all forums where they have an active interest or one forum at a time. Saving a bookmark may prompt for availability only when the next 28 days are entirely unanswered. Whether publishing a session also prompts is open.

Explore storing the private calendar in ATproto, possibly in a personal Space, and sharing answers for aggregate counts. Reuse parts of the [ATproto scheduling draft](https://discourse.atmosphere.community/t/proposal-scheduling-in-the-calendar-namespace-calendar-availability-and-calendar-booking/1430) where they fit. Once the calendar works, use examples such as a participant marking one Tuesday’s slots unavailable and leaving the next Tuesday unanswered to decide whether to contribute changes to the draft.

<details>
<summary>Other improvements to consider</summary>

- **Reuse a talk.** Start from an editable draft prefilled from an earlier session. Publish it as an independent session linked to the original, in another forum or as a rerun in a future edition. Each publication can reach a fresh audience and be scheduled independently. The [earlier planner prototype](https://github.com/Bycelium/OpenOnlineForum/blob/885cd69e5282a48f407c6ef246f3ecb5e125eebb/README.md) illustrates reruns.
- **Mark interest from a digest.** Let a reader select a talk in an email, review that their [interest is public](domain/bookmark.md), and confirm it with their ATproto account. Keep ordinary email links safe to preview.
- **Discover an author’s work.** Explore public author pages where readers can find more talks by the same person, even if their handle changes.
- **Consider session withdrawal if authors ask for it.** Authors can already communicate a cancellation by [editing session details](journeys/clarify_what_a_shared_session_will_cover/README.md).
- **Support newcomer signup.** Decide how people without an ATproto account can get started.
- **Send scheduling notices for bookmarked talks.** Private notices would require separate opt-in and address authorization.
- **Refine slot planning.** Group short talks and leave transition time between talks.
- **Meet in virtual rooms.** Explore venues that support informal conversations between talks and parallel sessions. Add rooms as needed so physical room capacity does not limit who can present.
- **Discover bookmarks across the network.** Explore finding public interest records in participant repositories the site has never encountered. Plan for changes, deletions and recovery across independent PDSs.
- **Keep sign-in across restarts.** Decide how long a browser should stay signed in and how to store, refresh and revoke the associated authorization securely across deployments.
- **Check built images before publication.** Consider scanning the finished container for secrets and known vulnerabilities in the [CI workflow](../.github/workflows/ci.yml).

</details>
