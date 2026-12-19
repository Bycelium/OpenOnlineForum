# Agent guide

See the [design guide](design.md) for visual and interaction rules.

The [domain discussion](../domain.md) records open consistency-boundary questions and candidate decisions. Treat it as discussion context until a rule is adopted in the application.

## Entry points and feature boundaries

`index.html` loads `demo/main.tsx`. The demo entry point wires the application in `src/` through repositories, identity, seed data, and simulation services. `src/open_forum/open_forum.tsx` owns the page shell, navigation, history, deep links, and dialogs. `src/open_forum/use_forum.ts` selects the forum, edition, and profile, persists commands, and reports errors.

The source uses a flat, action-first feature structure. Keep code with the feature that owns the user action or behavior.

- `src/open_forum/` owns the forum model and data, forum commands, edition projection, browser storage, identity, time-zone selection, and the application shell.
- `src/create_forum/` owns the Forums switcher and permanent forum creation form.
- `src/domain/forum.ts` contains the dependency-free readonly `ForumIdentity` boundary used by the forum model.
- `src/browse_sessions/` owns the session directory, filters, session details, discussion, and interest controls.
- `src/propose_session/` owns proposal forms, proposal creation, and free-text speaker credits.
- `src/plan_edition/` owns blank edition creation and organizer edition management.
- `src/discuss_edition/` owns edition discussion, participant-supplied links, and the read-only archived view.
- `src/share_availability/` owns calendar data, availability commands, calendar views, heatmaps, time-zone-aware calendar calculations, and availability counts.
- `src/claim_slot/` owns booking checks, slot claiming, booking management, and slot requests.
- `src/draft_programme/` owns rooms, draft items, planner availability, timetable editing, publication, and extension previews.
- `src/view_programme/` owns published programme and agenda layout and views.
- `src/shared/` contains only components used by multiple features, including icons, labels, common styles, and the modal.
- `src/time.ts` owns instants, wall times, quarter-hour intervals, validation, and overlap. `src/validation.ts` contains `requireValue` and `nonempty`.

Use verb-object names for new feature folders and files when they describe an action. Keep feature-specific styles beside their feature. Do not add barrel files. Import the owning module directly. Keep generic state and routing in `src/open_forum/`, and keep domain commands and authorization in the feature that applies them.

The Sessions directory stays with the forum and shows canonical proposals, discussion, interest, and links to bookings in each edition. An owner counts as one interested person and keeps one bookmark. The owner bookmark is informational. A saved proposal can be unplanned, while a presented session can remain in the agenda after booking. Past sessions outside the selected edition stay out of saved proposals. **Offer a rerun** creates a new proposal and carries only the author’s bookmark into its new discussion and booking.

When a free programme slot is selected before a proposal, show a proposal choice only when several of the current author’s unplanned proposals fit. One matching proposal goes directly to review. Review checks the full slot, audience conflicts, agenda clashes, capacity, format, and the proposal author’s schedule before claiming.

One proposal author handles all slot commitments. `speakerCredits` is optional, one-line free text entered as **Speaker credits (optional)**. Credits are informative and searchable. They create no profile, schedule conflict, calendar check, agenda entry, invitation, or bookmark. Actual bookmarks continue to count independently. Pending panels can later use **Speaker names** and **Publish speaker names**. New browser storage starts with speaker credits and names in the current format.

## Demo and simulation

`demo/main.tsx` supplies the application services. `demo/seed_demo.ts` creates ordinary participant and booking examples. `demo/sign_in_locally.ts` resolves local handles and demo profiles. `demo/store_demo.ts` provides the organizer simulation repository, identity provider, isolated storage keys, reset behavior, and invitation-response hook. `demo/simulate_forum.ts` creates authors, proposals, bookmarks, availability, simulated bookings, slot requests, and concurrent-audience results. `demo/choose_demo.tsx` and `demo/control_simulation.tsx` expose the demo controls.

The organizer simulation starts with an organizer and no edition. **Add 10 random sessions** adds ten authors, proposals, bookmarks, and 28 days of availability. Publishing simulates about 70% of replies. Authors take compatible slots or request time or rooms. Later additions preserve existing bookings and retry requests. The simulation has separate conference, identity, and display-time-zone storage, so reset and identity changes do not affect the normal demo. Normal and simulation storage start independently from their seed data. It sends no real notifications.

Do not import `demo/` from `src/`. The demo entry point supplies repositories, identity, seed data, and simulation services through props or context.

## Forums, editions, and proposal status

A forum stores canonical proposals and edition IDs. An edition stores rooms, draft and published programme items, bookings, slot requests, and venue details. `src/open_forum/project_sessions.ts` projects canonical proposals into each edition and keeps an owner in the interest list exactly once. Discussion and interest stay with the forum proposal.

`ForumIdentity` in `src/domain/forum.ts` gives forum ID, title, and founding description a permanent readonly TypeScript boundary, with `createForum` validating the values. This version has no forum settings or permanent-maintainer role. Keep sessions and editions as separate evolving linked data. A TypeScript readonly field cannot enforce public record immutability as an ongoing guarantee.

Any signed-in person can create a permanent forum with a name and optional founding description. The form labels both identity fields as permanent. A new forum starts empty and grants no organizer authority. The Forums switcher is separate from the Demo menu, which contains local profiles and simulation controls.

Planning opens the UTC calendar directly. A signed-in person can plan at any time, including with no proposals and while another edition is running. Editions have no manually entered title or focus. Drafts follow the chosen UTC start month and year, and programme items retain their exact timetable dates. Saved programme labels use a month and year such as **March 2027**. Draft labels use **Draft for March 2027**. Add **Early**, **Mid**, or **Late** only when visible editions share a month. Keep these labels separate from public links and do not expose an unselected draft.

Any signed-in volunteer can create an edition and becomes its organizer. A forum can hold many private drafts, while publication allows one confirmed or live edition at a time. Different forums can have editions in parallel. Edition discussion is for coordination and participant-supplied links. The official venue URL comes from publication and cannot be changed by a comment. Past editions remain readable and their discussions are read-only.

Forum commands in `src/open_forum/apply_forum_command.ts` govern discussion, interest, and past-booking actions. Proposal creation lives in `src/propose_session/create_proposal.ts`, with credit validation in `src/propose_session/speaker_credits.ts`. Edition creation and duplicate ID checks live in `src/plan_edition/create_edition.ts`. Stage and publication-window rules live in `src/plan_edition/edition_stage.ts`. Venue URL and destination rules live in `src/plan_edition/edition_venue.ts`. Pending panel announcements live in `src/browse_sessions/announce_panel_speakers.ts`. Edition commands are applied through `src/draft_programme/apply_edition_command.ts` and cover rooms, slot compatibility, draft and publication phases, bookings, requests, author conflicts, and venue setup. Booking commands live in `src/claim_slot/apply_booking_command.ts`, booking helpers in `src/claim_slot/check_booking.ts`, booking projections in `src/claim_slot/project_bookings.ts`, slot selection in `src/claim_slot/choose_slot.ts`, request actions in `src/claim_slot/request_slot.tsx`, and edition comments are applied through `src/discuss_edition/post_edition_comment.ts`.

Proposal status follows its booking end time. A current or future booking is **Planned**. An ended booking is **Past**. **It didn’t happen** keeps the historical programme entry and returns the proposal to **Unplanned**. **Offer a rerun** creates a new linked proposal with its own booking, bookmarks, and discussion.

## Phase invariants

- Gathering starts with empty rooms and a blank draft. Organizers can select any UTC day to begin planning. `begin-planning` creates a standard Main stage when no rooms exist.
- A planning publication must schedule its opening within 28 days. The complete programme must end within 28 days of its original opening, including extensions.
- Planning accepts unique quarter-hour items with compatible rooms. Opening, break, plenary, and conclusion blocks span the programme width. A publishable programme has at least one slot and exactly one opening and conclusion that bracket the other items.
- Booking starts after **Publish slots and invite authors**. A booking needs capacity, matching format, and a clear schedule for the proposal author. Owners can claim, move, release, and mark a booking **Open to swap**. Speaker credits add no booking commitments.
- Extension starts with **Add slots**. Earlier items remain read-only, the preview moves the conclusion when needed, and **Publish additions** retains existing bookings.
- An empty extension can end through **End empty extension** and return to Booking. A non-empty extension must be published or have its draft items removed first.
- Publication confirms the edition after a valid HTTP or HTTPS meeting link and venue destination for every published room. Room names supply default destinations. At the scheduled opening, the edition becomes Live, exposes the join link, and freezes its programme and ordinary booking controls.
- An edition becomes Past automatically after every published item ends. A past edition keeps its programme and discussion, while its discussion is read-only.
- An author’s own booked sessions cannot overlap within an edition. Parallel rooms need distinct venue destinations, compared case-insensitively, when the conference opens.

## Availability and time zones

Each profile has one personal calendar across forums and editions. Confirmed and tentative ranges sit inside answered ranges. An answered quarter outside those ranges is unavailable, while a quarter outside answered ranges is unknown. `src/share_availability/calendar.ts` ranks slot availability and applies edits. `src/share_availability/model.ts` defines the stored calendar shapes. `src/share_availability/measure_availability.ts` builds local calendar days, handles repeated or skipped hours, and calculates summaries and heatmaps. `src/open_forum/choose_time_zone.tsx` switches between the device zone, UTC, and an IANA zone. Stored times remain instants with explicit offsets.

The participant calendar covers today and the next 27 days in the selected display zone. Organizer planning uses UTC. The organizer timetable counts available authors for each proposal and quarter in UTC.

After a successful bookmark or proposal save, the first eligible action opens the availability prompt when the signed-in participant has no answered time in the upcoming 28 days. **Done** and **Later** leave the saved action in place. Saving the bookmark or proposal is separate from claiming a slot. A later booking review can confirm the exact slot. Moving a booking keeps the original booking until the new slot is confirmed. Day-level **Maybe** and **Not available** changes preserve confirmed hours. **Undo** restores the saved intervals only where they still match the edit, so concurrent changes elsewhere remain intact.

The forum heatmap counts each person with a pending or planned bookmark once per forum. Booking review counts the interested people for its specific proposal.

## Browser storage and permissions

`ForumRepository` and `IdentityProvider` in `src/open_forum/forum_repository.ts` are the application ports. The repository loads data asynchronously, executes commands, and subscribes to changes. `src/open_forum/local_forum_repository.ts` binds the ports to a `ForumSnapshotStore` and provides the in-memory repository used by contract tests. `BrowserForumSnapshotStore`, `createBrowserForumRepository`, and `BrowserIdentityProvider` live in `src/open_forum/store_forum.ts`. The browser store persists the ordinary snapshot under `open-online-forum.conferences.v2`, while the identity provider persists the ordinary profile under `open-online-forum.identity.v2`. The organizer simulation uses separate `.v2` conference and identity keys in `demo/store_demo.ts`. Keep identity and authorization checks in command handlers. Personal availability requires a signed-in profile and works without an edition.

The browser adapter is local storage shared by tabs in the same browser storage area. The storage event refreshes another tab, and browser locks protect concurrent reads and updates when available. The application has no server synchronization, authentication service, conflict-resolution service, or durable multi-user backend. The local sign-in form validates an ATproto-style handle and selects a matching local profile. ATproto is an integration intent in this local demo. The `.v2` ordinary and organizer-simulation stores start fresh from their seed data. They do not convert older storage formats. Display-time-zone storage keeps its existing key and behavior.

## Checks

Run the project checks directly.

```sh
pnpm check
pnpm test
pnpm build
```

Tests live beside the feature they exercise.

- Forum, storage, and time-zone tests live in `src/open_forum/`.
- Session and speaker tests live in `src/browse_sessions/`.
- Proposal and edition creation tests are `src/propose_session/create_proposal.test.ts` and `src/plan_edition/create_edition.test.ts`.
- Availability tests live in `src/share_availability/`.
- Booking tests live in `src/claim_slot/`.
- Programme editing tests live in `src/draft_programme/`. Published layout tests live in `src/view_programme/`.
- Edition discussion tests live in `src/discuss_edition/`.

The demo tests are `demo/seed_demo.test.ts`, `demo/simulate_forum.test.ts`, and `demo/store_demo.test.ts`. `tests/fixtures/forum.ts` is the shared fixture used by tests that need forum data. Exercise the matching browser control after changing a user flow. Check ordinary demo storage and organizer simulation storage separately when changing repositories, identity, or reset behavior.

The fast focused command is `node --test path/to/test.ts`. For example, use `node --test src/open_forum/store_forum.test.ts` for the memory and browser repository contract, `node --test src/plan_edition/edition_stage.test.ts` for lifecycle rules, or `node --test src/discuss_edition/post_edition_comment.test.ts` for archived discussion. Run `pnpm test` for the complete test set, then `pnpm check` and `pnpm build` for the full project checks.
