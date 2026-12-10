# Agent guide

## Entry points

The browser starts at `index.html`, which mounts `src/main.tsx` into `#root`.

`src/main.tsx` wires the seed data to `BrowserConferenceRepository` and `BrowserIdentityProvider`, then provides them through `ForumContext`. `src/app/useForum.ts` selects the event and actor, persists commands, and turns errors into UI messages.

The user-facing shell and browser navigation live in `src/ui/App.tsx`. `src/ui/SessionDirectory.tsx` lists proposals and links scheduled sessions to their exact `Programme` entries. `src/ui/Programme.tsx` renders the Programme and My agenda timetables in room columns. Published blocks span those columns. A gallery slot groups its booked posters, shows the booked count and remaining capacity in Programme, and reveals the individual posters when its slot details are opened. `src/ui/Availability.tsx` and `src/ui/Organizer.tsx` render the remaining panels. Session dialogs and profile creation live in `src/ui/Session.tsx`.

Domain rules belong in `src/core/actions.ts`. Shared types live in `src/core/model.ts`. Wall-clock conversion, quarter-hour validation, interval containment, and overlap checks live in `src/core/time.ts`. Seed scenarios are in `src/data/seed.ts`. Browser and in-memory adapters are in `src/data/repository.ts`.

## Phase invariants

Events move through Gathering, Planning, Booking, Extension, and Live.

- Gathering accepts proposals, interests, comments, availability votes, windows, and rooms. An organizer needs at least one window to start planning.
- Planning accepts programme drafts. Every item must fit inside a proposed window and use a unique ID. Slots must use a known room and compatible format. Blocks such as openings, breaks, plenaries, and closings do not have rooms. A publishable draft has at least one slot, exactly one opening, exactly one closing, no global-block overlap, no same-room slot overlap, and the opening before every item with the closing after every item. The first standard room is the plenary location. The Programme view labels plenaries as `Main stage` when no standard room exists. The flagship example uses `Main stage`, `Room 1`, `Room 2`, and `Room 3` as its room labels.
- Booking exposes published slots to session owners. Owners can book or move only their own sessions. An owner can start from `Choose a slot` on an unplanned session row or select an open slot in Programme and choose one of their unplanned sessions. The booking view shows audience availability and agenda clashes before `Claim slot`. Formats must match, capacities apply, and presenters cannot overlap themselves across bookings. Participants can add or remove interest until the event becomes Live. `Move here` changes an existing booking, while `Release slot` returns the session to an unplanned state.
- Extension lets an organizer add a window and draft another capacity round. Publishing preserves existing bookings and can move the closing later when the new programme extends the event. When the draft is empty, the Organizer UI offers `End empty round`, which returns the event to Booking through the `end-empty-extension` command. A non-empty extension must be published or its draft items removed first.
- Live follows Open conference. A valid HTTP or HTTPS meeting link and a destination for every room used by a published slot are required. The first standard room also needs a destination because it hosts plenaries. Booked simultaneous sessions in different logical rooms cannot share a destination, compared case-insensitively. Multiple posters can share one poster-hall slot because that is one logical room with poster capacity. Live closes proposals, availability, booking, and programme changes.

Organizing commands also require the current profile to appear in the event's `organizerIds`. The seeded organizer for the Forum for Aligned Scientific Incentives is Asha. Community Data Roundtable has Asha and Rafael.

## Time and timezone rules

All events use UTC as their schedule reference. Stored times are instants with an explicit `Z` or numeric offset. Organizer date fields use UTC, and valid intervals start and end on 15-minute boundaries and must have a positive duration. Existing saved instants keep their original timing.

Sessions, Programme, My agenda, Availability, and participant dialogs display UTC by default. A participant can switch to the browser's local timezone when it differs from UTC. The display choice leaves stored instants and validation intact. Use the shared conversion and formatting functions in `src/core/time.ts` for clock times and dates.

`src/ui/programmeSchedule.ts` groups bookings by slot and lays out each display day using the start and end of the visible items. When an item crosses midnight in the selected timezone, it continues on the next day.

Participant Availability and the Organizer heatmap use the shared weekly grid in `src/ui/AvailabilityWeekCalendar.tsx`. `src/ui/availabilityTime.ts` places proposed quarters by display date, distinguishes repeated clock times, and computes response counts for each quarter. Participants and guests can inspect the aggregate response counts. Organizers in Planning or Extension can use a quarter from the UTC heatmap to prefill an item for a proposed window. `src/ui/AvailabilityVote.tsx` sends quarter-hour additions and removals through the `vote` command. The command applies the edits to the participant's latest stored ranges across the affected windows, preserves quarters outside the edits, and combines adjacent ranges.

## Adapters, permissions, and local limits

`BrowserConferenceRepository` stores one JSON snapshot in `localStorage` under `open-online-forum.conferences.v1`. It validates the saved shape before use and uses `navigator.locks` when available. Saved flagship room labels that match their original defaults are refreshed by room ID when read. The next save persists the refreshed labels. Custom labels, room assignments, and venue destinations are preserved. `BrowserIdentityProvider` stores the selected profile ID under `open-online-forum.identity.v1`. `MemoryConferenceRepository` is the adapter used by repository tests.

The browser adapter is shared only between tabs in the same browser storage area. The `storage` event refreshes another tab, while the app has no server synchronization, authentication, authorization service, conflict resolution, or durable multi-user backend. The local profile form validates an ATproto-style handle and creates a local profile. It does not resolve or publish an ATproto identity.

Keep permission checks in `applyCommand`. UI affordances can hide actions, but the core must enforce actor sign-in, session ownership, organizer membership, phase availability, room compatibility, capacity, and presenter conflicts.

## Checks

Run the repository's checks from the project root.

```sh
pnpm check
pnpm test
pnpm build
```

`tests/core.test.ts` covers identity-bound commands, availability categories, timezone edge cases, programme validation, booking ownership and conflicts, extension rounds, and freezing. `tests/repository.test.ts` covers cloning, failed updates, concurrent browser adapters, invalid saved data, and identity persistence. Add a core test when changing a rule. Add a repository test when changing persistence or validation.

## A practical change recipe

Trace one booking from the [`Move here` button](../../src/ui/Session.tsx) through the [`dispatch` function](../../src/app/useForum.ts), the [`book` branch](../../src/core/actions.ts), and [`BrowserConferenceRepository.update`](../../src/data/repository.ts). The updated event returns through the hook and renders in [`Programme`](../../src/ui/Programme.tsx) and the session dialog.

Before changing booking behavior, add or update a focused case in `tests/core.test.ts`. Run `pnpm test` and `pnpm check`. Then run `pnpm build` and exercise the matching control in the browser. Persistence changes also need a case in `tests/repository.test.ts`.
