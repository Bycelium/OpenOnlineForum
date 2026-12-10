# Open Online Forum

Open Online Forum is a browser demo for building a scientific conference together. Participants propose talks, panels, workshops, and posters. They share when they are available, save sessions to a personal agenda, discuss proposals, and book their own sessions into published slots. An organizer uses the conference heatmap to plan the programme, maps rooms to a venue, and opens the shared meeting link when the plan is ready.

The demo opens on the Sessions list for the Forum for Aligned Scientific Incentives, a two-day example in Booking. The programme asks how to hold published work accountable through peer review, how to tell whether a field has made progress, and how researchers can earn funding through their scientific work. The demo’s people, dates, and sessions are illustrative. The invitation welcomes experiments already underway, ideas to try, and people who want to listen or discuss. See the [original forum invitation](https://www.linkedin.com/posts/mathis-federico_would-you-be-interested-in-an-online-forum-share-7535611242405646336-jrup/).

Community Data Roundtable is a practice event in Gathering for trying the early organizer workflow. Asha Raman is an organizer in both examples. The default local identity is Mira Chen.

The planner is intended for [plan-forum.bycelium.com](https://plan-forum.bycelium.com). The first conference will meet at [forum.bycelium.com](https://forum.bycelium.com) when it opens.

## Run it locally

Install Node.js 24 or newer and pnpm 10.33.0. The repository records both requirements in `package.json`.

```sh
pnpm install
pnpm dev
```

Open [the local forum](http://localhost:5173/). Vite uses port 5173 with a strict port check. The production-style local preview is available after a build.

```sh
pnpm check
pnpm test
pnpm build
pnpm preview
```

The preview command serves the generated `dist` directory. There is no database or server process to start.

## If the demo has old state

The app saves changes in this browser. Use the reset instructions below, then reload the page. A private browser window starts with a fresh storage area.

## Try the demo

### Browse sessions and build an agenda

1. Open `Sessions` to see all proposals, including posters, with the newest first. Select a title to read the proposal, or select the comment count to go straight to the discussion. A scheduled session's time links to its entry in `Programme`. Proposals without a slot show `Unplanned`.
2. Open `Programme` and read each day from top to bottom. The room columns are `Main stage`, `Room 1`, `Room 2`, and `Room 3`. Each slot shows its activity format. Simultaneous sessions appear side by side. Event-wide items span the room columns. Scroll across the timetable on a narrow screen to see more rooms.
3. In a fresh demo, the poster slot is in `Room 3` on September 16, 2027, from 18:00 to 19:00 UTC. It has two booked posters and two open spots. Select the slot to reveal the individual booked posters.
4. Save a session with its bookmark button and open `My agenda` to see saved sessions and proposals. Both `Programme` and `My agenda` display their scheduled days in order on one page.

### Grab a talk slot

1. Keep Mira Chen selected and open `Sessions`. Mira's unplanned talk, `Who gets credit for replication?`, has a `Choose a slot` action on its row. Select it to see the available talk slots, each audience comparison, and the `Claim slot` action.
2. Choose Thursday at 17:00–17:30 UTC in `Main stage`, review the audience counts, and select `Claim slot`. The session now appears in that Programme slot.
3. To start in `Programme`, select `Book this slot` under an open talk slot. Review the time, room, and audience counts for `Who gets credit for replication?`, then select `Claim slot`. If you own several eligible proposals, choose the one to book first.
4. Open the session again to use `Move here` for another compatible open slot or `Release slot` to return it to `Unplanned`.

### Move a talk

1. Keep Forum for Aligned Scientific Incentives selected and use `Demo profile` to choose Mira Chen.
2. After the booking walkthrough leaves `Who gets credit for replication?` in the Thursday slot, open `Peer review after publication`, choose the Friday talk slot in Room 2, and select `Move here`.

`Peer review after publication` and `Funding based on scientific work` share three interested people in the seeded data. Moving the talk clears the overlap with the funding panel. The Friday slot shows its own audience clash with `How fields make progress`. The owner can move a booking while booking is open.

### Share your availability

1. Open `Availability` and use `My availability` to edit your personal calendar. The week arrows browse any week. Use `Go to date` to jump ahead or `This week` to return to the current week.
2. Click or tap a 15-minute block to toggle your availability. Drag with a mouse or use `Select a range` and choose its endpoints. Available times form continuous green ranges. Changes save automatically and follow your profile across conferences.
3. Select `Conference heatmap` to see aggregate availability for people participating in the selected conference, during its proposed times. Select a time to inspect the counts. Guests can open the heatmap directly.
4. The calendar and programme start in UTC. If your device uses a different time zone, use `Time zone` to switch to it or back to UTC. Saved times stay the same when you switch views.

### Plan an afternoon

1. Use `Switch event` to choose Community Data Roundtable. Use `Demo profile` to choose Asha Raman, then open `Organizer`.
2. Select `Propose a window`, enter the start and end in UTC on 15-minute boundaries, save it, and select `Start planning`. Programme editing also uses UTC.
3. Add a room with `Add room`. Use `Add programme item` to add an opening, slots, and a conclusion, then choose `Add to draft` for each item. You can also select a time in the weekly heatmap and choose `Use this time` to prefill a draft item.
4. Select `Publish slots and open booking`.

Participants can keep proposing sessions as the organizer moves through Planning, Booking, and Extension. Organizers can add parallel slots when rooms and audience allow it. A poster hall can host several posters in one slot. After booking, map venue destinations and save a meeting link, then select `Open conference` to enter Live. Participants can keep editing their personal calendar and discussing sessions after the programme goes live.

## Demo data and reset

The demo uses local browser storage. It stores the conference snapshot under `open-online-forum.conferences.v1` and the selected identity under `open-online-forum.identity.v1`. The snapshot contains the events, profiles, personal availability calendars, proposals, programme items, bookings, room mappings, and meeting links. The identity key contains the selected profile ID or `null` for guest mode.

To reset only this demo, open DevTools on `http://localhost:5173` and run the following in the Console.

```js
localStorage.removeItem('open-online-forum.conferences.v1')
localStorage.removeItem('open-online-forum.identity.v1')
location.reload()
```

This preserves other sites' storage. A profile created in the UI is a local demo identity. Its handle is checked using ATproto-style syntax such as `mira.example.org`, but no ATproto network, resolver, account, or remote repository is contacted.

For implementation details, see the [agent guide](docs/agents/README.md).
