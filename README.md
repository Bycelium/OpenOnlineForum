# Open Online Forums

We want to make scientific fields more dynamic by making it easier for researchers to get together without bureaucracy or gatekeeping.

## The limitations of scientific conferences

- **They are slow.** Months can pass between submitting a talk and presenting it, while research changes in the meantime.
- **They are infrequent.** Many follow an annual cycle, so a new topic may wait for the next edition.
- **They involve considerable bureaucracy.** Before inviting submissions, organizers often have to secure a venue, set dates, and assemble a programme committee.
- **They introduce gatekeeping.** Programme committees choose which submissions fit into a limited number of talk slots.
- **New topics may have no conference of their own.** It can be hard to find out who else is working on the same questions.

[Conference timelines and talk selection](docs/conference_timelines.md)

## What Open Online Forums would enable

Scientific communities should be able to form and meet as often as their activity warrants, with as little organizational work as possible.

- **Researchers can discuss new work sooner.** Sessions are public immediately, and a talk can take place as soon as the speaker and interested participants find a time that works.
- **Communities can meet as often as they need to.** The forum stays open whether people meet twice a month or twice a year.
- **Communities can organize themselves.** Members publish talks, a member volunteers to organize each edition and offers time slots based on the group’s availability, and speakers choose when to present.
- **Anyone can present without a selection committee.** If more people want to present, we can open more virtual rooms and run talks in parallel.
- **A community can form around a new research question.** Anyone can start a public forum where people working on that question can find each other.
- **For many of us, the best part of a conference is between talks.** Virtual venue software (WorkAdventure, Gather, etc.) could bring back the chance encounters we miss in webinars.

## How Open Online Forums work

You can join an existing forum at any time. Add a session or follow the ones you’d like to attend. The same forum stays open from one edition to the next.

[![1. Researchers find or start a forum.](docs/images/forum-steps/1-find-or-start-a-forum.svg)](#1-find-or-start-a-forum)
 [![2. Researchers publish sessions.](docs/images/forum-steps/2-publish-sessions.svg)](#2-publish-a-talk)
 [![3. Participants mark interest in a session.](docs/images/forum-steps/3-express-interest-and-availability.svg)](#3-mark-interest-in-a-session)
 [![4. A volunteer organizer offers time slots for the next edition.](docs/images/forum-steps/4-organize-the-next-edition.svg)](#4-organize-the-next-edition)
 [![5. Speakers choose when to present.](docs/images/forum-steps/5-choose-when-to-present.svg)](#5-choose-when-to-present)
 [![6. Participants meet and discuss.](docs/images/forum-steps/6-meet-and-discuss.svg)](#6-meet-and-discuss)
 [![7. The community returns to step 2 for new sessions between editions.](docs/images/forum-steps/7-continue-between-editions.svg)](#7-continue-between-editions)

## Why ATproto?

If someone builds a better tool for organizing scientific meetings, a community should be able to try it with its existing forum and the talks people have already published.

We plan to publish as much of the public record as possible through [ATproto](https://atproto.com/guides/overview), an open, decentralized protocol.

- **Researchers can publish once.** Different applications could build a programme from the same sessions and credit the authors without asking them to submit again.
- **Researchers keep their account identity.** With ATproto, they can [move their account](https://atproto.com/guides/account-migration) to another provider while keeping the same account identifier. Open Online Forums stores the first forum and session records in its own repository and credits each creator or author. Participants’ bookmarks are public records in their own repositories.
- **Participants keep their calendars private.** Organizers see how many people are free at each time. Email subscriptions also stay private.

## Walkthrough

The local demo supports finding and starting forums, publishing and editing talks, marking interest in sessions, and subscribing to updates. ATproto sign-in works for existing accounts. The default demo offers offline Alice and Bob accounts and keeps forums, sessions, and interests in memory. Run `pnpm dev:pds` to try the same demo with public records stored in a disposable local ATproto personal data server. Availability, scheduling, and virtual venues are planned.

For local setup and contribution checks, see [CONTRIBUTING.md](CONTRIBUTING.md). Read the [vision](docs/vision.md), [roadmap](docs/roadmap.md), and [product documentation](docs/README.md) for more about the project.

The hosted pilot uses the same forum and session pages with ATproto sign-in. Any verified ATproto account can create forums, publish talks, and mark interest in a talk. Readers can [subscribe to daily forum digests](docs/use_cases/subscribe_to_forum_emails.md) while signed in or out. Run `pnpm build` to generate the hosted client in `dist/`, or `pnpm preview` to build and open the local demo. See the [hosted pilot deployment guide](infra/README.md).

### 1. [Find or start a forum](docs/use_cases/browse_forums.md)

Find an existing forum with sessions or [create a forum](docs/use_cases/create_forum.md). Readers can browse sessions without publishing a talk or organizing an edition.

![The forum directory lists two example forums and a Create a forum action.](docs/journeys/share_a_talk_idea_with_other_researchers/images/browse_forums.png)

### 2. [Publish a talk](docs/use_cases/publish_talk.md)

Browse [published sessions](docs/use_cases/browse_sessions.md) and select **Add a session** to add a talk.

![A forum lists three talks in publication order above the Add a session action.](docs/journeys/share_a_talk_idea_with_other_researchers/images/browse_sessions.png)

[Share a session](docs/use_cases/share_session.md) by opening **Share** and selecting **Copy link**.

![The expanded session about credit for replication shows Copy link in the Share menu.](docs/journeys/share_a_talk_idea_with_other_researchers/images/read_session.png)

[Read the full talk-sharing walkthrough](docs/journeys/share_a_talk_idea_with_other_researchers/README.md)

Authors can [edit a talk](docs/use_cases/edit_talk.md) at the same public link.

![The expanded session shows the Edit session pencil immediately left of Share below the session row.](docs/journeys/clarify_what_a_shared_session_will_cover/images/open_session_to_edit.png)

[Follow the walkthrough for clarifying what a shared session will cover](docs/journeys/clarify_what_a_shared_session_will_cover/README.md)

### 3. [Mark interest in a session](docs/use_cases/mark_interest.md)

Select the outlined raised hand labelled **I'm interested** to mark interest publicly. Select the filled hand on someone else’s talk to remove your bookmark. Choose **My interests** to see the talks you bookmarked and the ones you published in that forum. Each author counts once toward interest in their own talk.

![The My interests filter shows an expanded bookmarked talk with a filled hand and a public interest count of two.](docs/journeys/find_the_sessions_i_want_to_attend/images/my_interests.png)

[Walk through finding the sessions you want to attend](docs/journeys/find_the_sessions_i_want_to_attend/README.md)

A [private availability calendar](docs/roadmap.md#later-ideas) is planned.

### 4. Organize the next edition

*Planned.* A member volunteers to [organize one edition](docs/roadmap.md#later-ideas). For each time slot the organizer sees how many interested participants are available and what share of respondents they represent. A slot could show **18 of 24 respondents available (75%)**, with **18 available, 6 unavailable, 6 unanswered** in its details. The volunteer offers [time slots](docs/vision.md#planning-future-editions) and a virtual venue link.

### 5. Choose when to present

*Planned.* Authors could [claim an offered slot](docs/roadmap.md#later-ideas) or say that none of the times work for them.

### 6. Meet and discuss

*Planned.* Participants could meet in a [virtual venue](docs/vision.md#informal-encounters-and-parallel-rooms), talk between sessions, and use parallel rooms.

### 7. Continue between editions

Researchers can keep [publishing sessions](#2-publish-a-talk) between editions. People may [mark interest](#3-mark-interest-in-a-session) in others’ sessions for the next edition. [Subscribe to forum emails](docs/use_cases/subscribe_to_forum_emails.md) for a daily digest when a forum has new sessions. The demo captures these emails for the walkthrough.

![The Forum updates popover shows the Email address field, Subscribe button, and Privacy information link.](docs/journeys/subscribe_to_forum_emails/images/subscribe_by_email.png)

[Walk through subscribing to forum emails](docs/journeys/subscribe_to_forum_emails/README.md)

The earlier planner prototype is documented in the [historical walkthrough](https://github.com/Bycelium/OpenOnlineForum/blob/885cd69/README.md).
