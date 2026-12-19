# Forum domain discussion

Lea bookmarks Jules’s “Learning from negative results across labs” workshop. Asha is planning the next scientific-incentives edition. After publication, Jules claims the last workshop place.

| Term | What it tells us |
| --- | --- |
| Bookmark | Lea would like to attend if she can. Authors also count once as interested in their own proposals. |
| Invitation | Asha asks Jules to consider presenting. His answer is separate. The demo infers invitations from eligible proposals and open slots. |
| Slot request | In the current demo, a request asks for more time or more parallel rooms. It can name Jules’s workshop, or leave the proposal unspecified. |
| **None of these times work for me** | Jules signals that he is willing to present this workshop in a particular edition, while the proposal remains unplanned and consumes no place. Asha decides whether to add time or a room. |
| Claim a slot | Jules takes a specific place. Visitors see a **scheduled session**. The code calls the assignment a `Booking`. Would **slot assignment** describe that record more clearly? |

A proposal first links to an edition when its author requests a place for it or claims a slot. [Invitations](../src/plan_edition/plan_edition.tsx)

## Current edition lifecycle

Any signed-in volunteer can start an edition and becomes its organizer. Many private draft editions can coexist in one forum. Publishing confirms an edition, and the publication check permits one confirmed or live edition per forum. Editions in different forums can run at the same time.

Publication requires a valid HTTP or HTTPS venue URL. A room name supplies its default destination, and organizers can save a different destination for parallel rooms. The edition becomes Live automatically at its scheduled opening, exposes the official join link, and freezes its schedule and ordinary booking controls. It becomes Past after every published item ends. Its programme remains available, and its discussion becomes read-only.

The application port in `src/open_forum/forum_repository.ts` loads data asynchronously, executes commands, and subscribes to changes. Browser persistence is one adapter. `src/open_forum/local_forum_repository.ts` also provides the in-memory adapter used by contract tests. The local demo is the supported runtime. ATproto-style handles express future identity intent without connecting accounts.

**Implementation choice.** Publication must schedule the opening within 28 days. The complete programme must end within 28 days of its original opening, including later additions. This cap keeps an edition from blocking a forum indefinitely through extensions.

Publication checks that the reviewed draft still matches the current draft before applying the publication command. A changed draft requires a fresh review.

Edition discussion supports coordination and participant suggestions, including backup venue URLs. Comments cannot change the official venue link. Archived editions keep their discussion for reading only.

## Forum identity boundary

`src/domain/forum.ts` defines the permanent `ForumIdentity` boundary with readonly TypeScript fields for the forum ID, title, and founding description. `src/open_forum/model.ts` uses it in the current `Forum` model. This version has no forum settings or permanent-maintainer role. Sessions and editions continue as separate evolving linked data. A TypeScript readonly field cannot enforce public record immutability as an ongoing guarantee.

Planning an edition opens the UTC calendar directly. An edition has no manually entered title or focus. The draft follows the chosen UTC start month and year, and its programme items keep their exact timetable dates. A saved programme starts with a month and year such as **March 2027**. A draft is labeled **Draft for March 2027**. **Early**, **Mid**, or **Late** appears only when visible editions in the same month need a disambiguator. These labels do not change public links or expose an unselected draft.

The agreed **None of these times work for me** signal is separate from the current demo request flow. The demo keeps `sessionId` optional on a slot request, allows one active request per person and edition, and lets the request choose more time or more rooms. Jules’s request for a second proposal can replace the first even when both still need places. [Request command](../src/claim_slot/apply_booking_command.ts)

**It didn’t happen** preserves the missed session in the programme history and returns Jules’s proposal to the backlog. After a delivered workshop, **Offer a rerun** creates a linked proposal with a fresh discussion and Jules’s bookmark. [Proposal history](../src/open_forum/apply_forum_command.ts)

## Forum creation and edition organizers

**Current implementation.** Any signed-in person can create a permanent forum from the **Forums** switcher with a name and optional founding description. A new forum starts with no proposals or editions and has no organizer authority. Each forum has its own standing proposals and bookmarks, while each person has one calendar across forums.

Any signed-in person can start an edition and becomes its organizer. The role applies to that edition alone. Many draft editions can coexist, and a signed-in person can plan at any time. Only publication can confirm one edition per forum at a time. How an organizer hands over an edition remains open.

The demo seeds several forums and editions. Seeded editions carry their own `organizerIds`. [Seeded forums](../demo/seed_demo.ts) · [Current edition creation](../src/plan_edition/create_edition.ts)

## Candidate consistency boundaries

| Boundary | Authority and state |
| --- | --- |
| Forum | Holds its editions and standing proposals. The current implementation permits one confirmed or live edition at a time. Forum identity is permanent in this version. |
| Proposal | One author handles all slot commitments. Optional speaker credits are informative display text. The author can publish pending panel speaker names later. Discussion, bookmarks, and rerun links stay with the proposal. |
| Edition | Its organizer owns the schedule. Slots offer places at a time, in a room, for a format. Authors claim places. |
| Personal calendar | Each person edits one calendar across forums. Sharing availability and volunteering to present remain voluntary. |

Identity supplies the actor for each command. Aggregate boundaries describe which rules hold together, and folders follow user actions.

Competing claims for the last place must have one winner. Claims check published capacity, format, ownership, and author schedule overlaps. Speaker credits add no schedule or calendar checks. Additions preserve existing assignments. Scheduling compares instants, with UTC planning and local display. Heatmaps, audience clashes, and agendas are derived signals. [Claim checks](../src/claim_slot/check_booking.ts) · [Programme preview](../src/draft_programme/preview_programme.ts) · [Time rules](../src/time.ts)

An edition carries `bookings`, `sessionIds`, and `sessions`. `withForumSessions` substitutes all forum proposals into `sessions` while the IDs still describe booked membership. Derive scheduled entries from assignments and keep marked-missed assignments in programme history. [Booking projection](../src/claim_slot/project_bookings.ts) · [Session projection](../src/open_forum/project_sessions.ts)

## Proposed claim consistency

Suppose Jules reviews a workshop slot from 14:00 to 14:45 UTC, then marks 14:30 unavailable in another tab. Require confirmed availability for the entire slot when the claim is saved. In one serialized update, read the latest calendar and programme, check the expected actor and previous assignment, and verify that the published interval still matches the review. Recheck the booking phase, ownership, proposal and format eligibility, capacity, and author conflicts. Save the assignment if every check passes. Otherwise return the reason and let Jules review again. [Current save flow](../src/open_forum/use_forum.ts) · [Slot availability](../src/share_availability/calendar.ts) · [Claim checks](../src/claim_slot/check_booking.ts)

- If the overlapping edit commits first, the claim asks for renewed confirmation. If a move fails, the original assignment remains.
- An edit outside the reviewed interval can coexist with a successful claim. Two eligible authors racing for the last place get at most one successful claim.
- If the claim commits first, the proposed policy is to save subsequent calendar edits and preserve the existing assignment. The calendar and the edition commitment have separate lifecycles.

The demo repository can serialize updates across tabs with `navigator.locks`. Its `localStorage` fallback performs an unlocked read and write. Production needs a transaction boundary shared by calendar edits and claims. A serializable database can provide it if retries rerun every read and check. AT Protocol’s `applyWrites` batches changes within one repository. [Demo repository](../src/open_forum/store_forum.ts) · [Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API) · [PostgreSQL transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html) · [AT Protocol applyWrites](https://github.com/bluesky-social/atproto/blob/main/lexicons/com/atproto/repo/applyWrites.json)

## Proposed programme edit history

Initial slot publication can show a timetable of unclaimed places. Preserve public details as the edition publishes them. Speaker credits are searchable display text and create no profile, schedule conflict, calendar check, agenda entry, invitation, or bookmark. Crediting someone leaves their schedule and bookmarks untouched. An announcement completes a pending panel lineup. A correction repairs a miscredit. Both retain the original programme entry, revision, author of the edit, and timestamp. Later edits to the proposal leave those edition records intact. A rerun gets its own linked proposal and programme entry. [Slot publication](../src/draft_programme/apply_edition_command.ts) · [Current speaker announcement](../src/browse_sessions/announce_panel_speakers.ts)

For an AT Protocol record, a DID-based AT URI identifies the record and a CID identifies the exact content. Public repositories allow edits and deletions, so an old revision may be unavailable. The edition’s retention policy would cover the agreed public programme fields. Personal calendars and private contact details stay outside the archive. [AT URI specification](https://atproto.com/specs/at-uri-scheme) · [Repository specification](https://atproto.com/specs/repository)

## Decisions to discuss

- **Availability after a claim.** Should a later calendar edit that overlaps a scheduled session flag the assignment for follow-up? [Current claim flow](../src/open_forum/open_forum.tsx)
- **Actor binding.** Switching demo profiles with a draft open is low priority. In production, bind drafts and pending writes to the authenticated actor who started them. [Current save flow](../src/open_forum/use_forum.ts)
