# Agent guide

See the [design guide](design.md) for the visual system and component rules.

## Entry points

The browser starts at `index.html`, which mounts `src/main.tsx` into `#root`.

`src/main.tsx` wires the seed data to `BrowserConferenceRepository` and `BrowserIdentityProvider`, then provides them through `ForumContext`. `src/app/useForum.ts` selects the forum, edition, and actor, exposes shared personal availability, persists commands, and reports errors. Booking commands can name a different edition from the one currently viewed.

`src/ui/App.tsx` owns the sidebar, forum and edition pickers, history, deep links, and dialogs. The sidebar leads from Sessions through Availability and Programme, with My agenda as its own destination. `src/ui/SessionDirectory.tsx` renders the selected forum’s backlog and links each booking to the right edition and session. `src/ui/Editions.tsx` renders proposal-target progress, organizer controls, and author notices derived from actionable invitations and compatible published slots. `src/ui/Session.tsx` renders the shared proposal discussion and profile forms.

`src/ui/Programme.tsx` shows the edition’s next step before publication and the room-column timetable after publication. Published blocks span the room columns. A gallery slot groups its booked posters and exposes the individual posters from the booked count. My agenda uses the same timetable and can show saved proposals. `src/ui/SlotBooking.tsx` renders booking choices and uses each interested person's shared availability for audience estimates. `src/ui/Availability.tsx` handles the edition date-proposal chooser and selected calendar. `src/ui/Organizer.tsx` handles the edition’s date proposals, UTC heatmap, room and programme editing, and venue setup.

Domain rules belong in `src/core/actions.ts`. Shared types live in `src/core/model.ts`. Wall-clock conversion, quarter-hour validation, interval containment, and overlap checks live in `src/core/time.ts`. Seed scenarios are in `src/data/seed.ts`. Browser and in-memory adapters are in `src/data/repository.ts`.

## Forums and editions

A `Forum` stores canonical proposals and the IDs of its editions. An edition stores the IDs of enrolled proposals alongside its own phase, availability respondents, date windows, rooms, programme, and bookings. `src/core/forumPlanning.ts` projects those IDs into `event.sessions` for edition views and scheduling rules. Proposals stay in the forum and share discussion and interests across editions. Waiting proposals have zero edition enrollments.

Forum organizers can update the target, and the backlog prompts them when the waiting count reaches it. Creating an edition is a manual action at any count. A new edition starts in Gathering with empty dates, rooms, enrollments, drafts, and bookings. Owners can enroll an existing proposal once per open edition. Author notices are computed from stored enrollment, programme, and booking state, so they remain available after reload while the action is relevant.

## Phase invariants

Events move through Gathering, Planning, Booking, Extension, and Live.

- Gathering accepts date proposals, rooms, and owner opt-ins. An organizer needs at least one window to start planning. Forum proposals and discussions can continue throughout the edition lifecycle.
- Planning accepts programme drafts. Every item must fit inside a proposed window and use a unique ID. Slots must use a known room and compatible format. Blocks such as openings, breaks, plenaries, and closings do not have rooms. A publishable draft has at least one slot, exactly one opening, exactly one closing, no global-block overlap, no same-room slot overlap, and the opening before every item with the closing after every item. The first standard room is the plenary location. The Programme view labels plenaries as `Main stage` when no standard room exists. The flagship example uses `Main stage`, `Room 1`, `Room 2`, and `Room 3` as its room labels.
- Booking exposes published slots to the owners of enrolled proposals. An owner can start from `Choose a slot` on an unplanned session row or select an open slot in Programme and choose one of their unplanned sessions. The booking view shows audience availability and agenda clashes before `Claim slot`. Formats must match, capacities apply, and presenters cannot overlap themselves across bookings in the edition. `Move here` changes an existing booking, while `Release slot` returns the proposal to an unbooked state within that edition.
- Extension lets an organizer add a window and draft another capacity round. Publishing preserves existing bookings and can move the closing later when the new programme extends the event. When the draft is empty, the Organizer UI offers `End empty round`, which returns the event to Booking through the `end-empty-extension` command. A non-empty extension must be published or its draft items removed first.
- Live follows Open conference. A valid HTTP or HTTPS meeting link and a destination for every room used by a published slot are required. The first standard room also needs a destination because it hosts plenaries. Booked simultaneous sessions in different logical rooms cannot share a destination, compared case-insensitively. Multiple posters can share one poster-hall slot because that is one logical room with poster capacity. A Live edition closes enrollment, booking, and programme changes. Forum-level interest remains editable for waiting proposals and proposals in at least one open edition.

Forum and edition organizing commands check the current profile against the relevant `organizerIds`. The seeded organizer for the Forum for Aligned Scientific Incentives is Asha. Community Data Roundtable has Asha and Rafael.

Signed-in profiles can edit their shared personal availability in every phase.

## Time and timezone rules

All editions use UTC as their schedule reference. Stored times are instants with an explicit `Z` or numeric offset. Organizer time fields use UTC. Valid intervals start and end on 15-minute boundaries and have a positive duration. A `dateOnly` proposal stores inclusive UTC dates as midnight bounds, with the end at midnight after the last named date. Programme items inside those periods use exact UTC date and time fields. Legacy timed windows keep their exact bounds.

Sessions, Programme, My agenda, Availability, and participant dialogs display the browser timezone by default. `src/ui/TimeZonePicker.tsx` lets participants choose their device zone, UTC, or an IANA timezone. Availability displays that picker in the panel. The display choice leaves stored instants and validation intact. Use the shared conversion and formatting functions in `src/core/time.ts` for clock times and dates.

`src/ui/programmeSchedule.ts` groups bookings by slot and lays out each display day using the start and end of the visible items. When an item crosses midnight in the selected timezone, it continues on the next day.

## Personal availability and conference heatmaps

The snapshot stores one availability calendar per profile. A calendar has available ranges and answered ranges, which let the counts distinguish explicit unavailability from unanswered time. The `edit-availability` command applies quarter-hour changes to the profile's latest stored calendar, preserves quarters outside the edits, and combines adjacent ranges. An edit records the profile in the current event's `availabilityRespondents`, even when the edited time falls outside its proposed windows.

Availability starts with the edition’s named date periods and timed windows. Opening one shows a full week with editable personal availability and edition counts in the same grid. Participants can navigate to other weeks, and their available times appear as continuous green ranges. The participant and Organizer heatmaps aggregate the selected edition’s cohort across the UTC dates touched by the candidate period and seven UTC days on either side. The cohort includes edition organizers, availability respondents, and the owners, presenters, interested profiles, and commenters on enrolled proposals. Guests can inspect the counts. Organizers in Planning or Extension can prefill a programme item from a proposed quarter in the UTC heatmap. Scheduling a nearby quarter requires proposing it first. `src/ui/availabilityTime.ts` lays out the quarters and distinguishes repeated clock times.

## Adapters, permissions, and local limits

`BrowserConferenceRepository` stores one JSON snapshot in `localStorage` under `open-online-forum.conferences.v1`. It validates the saved shape and loads the latest snapshot within `navigator.locks` when available. The stored proposal objects live under their forum, and the repository reconstructs `event.sessions` from edition enrollment IDs on read. Older snapshots become one forum and one edition per event, keeping the original edition IDs, instants, and bookings. The migration also retains the earlier handling of shared calendars and original flagship defaults. The next save writes the new shape. `BrowserIdentityProvider` stores the selected profile ID under `open-online-forum.identity.v1`. `MemoryConferenceRepository` is the in-memory adapter.

The browser adapter is shared only between tabs in the same browser storage area. The `storage` event refreshes another tab, while the app has no server synchronization, authentication, authorization service, conflict resolution, or durable multi-user backend. The local profile form validates an ATproto-style handle and creates a local profile. It does not resolve or publish an ATproto identity.

Keep permission checks in `applyForumCommand` and `applyCommand`. Forum commands govern backlog edits, organizer targets, edition creation, and owner opt-ins. Edition commands govern dates, room compatibility, capacity, bookings, presenter conflicts, and the phase lifecycle.

## Checks

Run the repository's checks from the project root.

```sh
pnpm check
pnpm test
pnpm build
```

`tests/core.test.ts` covers identity-bound commands, availability categories, timezone edge cases, programme validation, booking ownership and conflicts, extension rounds, and freezing. `tests/repository.test.ts` covers cloning, failed updates, concurrent browser adapters, invalid saved data, and identity persistence. Add a core test when changing a rule. Add a repository test when changing persistence or validation.

## A practical change recipe

The [`Move here` button](../../src/ui/SlotBooking.tsx) sends a booking through the [`dispatch` function](../../src/app/useForum.ts). [`BrowserConferenceRepository.update`](../../src/data/repository.ts) runs [`applyForumCommand`](../../src/core/actions.ts), which sends the event command to the `book` branch in `applyCommand`. The updated event returns through the hook and renders in [`Programme`](../../src/ui/Programme.tsx) and the session dialog.

Before changing booking behavior, add or update a focused case in `tests/core.test.ts`. Run `pnpm test` and `pnpm check`. Then run `pnpm build` and exercise the matching control in the browser. Persistence changes also need a case in `tests/repository.test.ts`.
