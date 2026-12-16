# Open Online Forum

Open Online Forum is a browser demo for running recurring scientific conferences. Each forum keeps a shared backlog of talks, panels, workshops, and posters. Organizers open editions, propose dates, and publish bookable slots. Authors decide which editions to join. Participants mark when they can attend and save sessions to a personal agenda.

[Sessions](#browse-and-propose-sessions) · [Availability](#share-your-availability) · [Programme](#browse-the-programme-and-build-an-agenda) · [Slot booking](#grab-a-talk-slot) · [Edition planning](#open-an-edition-and-plan-an-afternoon)

**The demo uses AI-generated examples.** The screenshots show the running app with fictional participants, proposals, comments, availability, and schedules.

Two proposals are waiting, and Mira’s replication talk is enrolled in Edition 1 and ready for a slot.

![The shared directory keeps proposals visible while enrollment and booking belong to an edition.](docs/screenshots/sessions.png)

The demo opens on `Sessions` for the Forum for Aligned Scientific Incentives. The first edition is a two-day example in Booking. The programme asks how to hold published work accountable through peer review, how to tell whether a field has made progress, and how researchers can earn funding through their scientific work. The invitation welcomes experiments already underway, ideas to try, and people who want to listen or discuss. See the [original forum invitation](https://www.linkedin.com/posts/mathis-federico_would-you-be-interested-in-an-online-forum-share-7535611242405646336-jrup/).

Community Data Roundtable is a practice forum with an edition in Gathering. Asha Raman is an organizer for both forums. The default local identity is Mira Chen.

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

The walkthrough uses AI-generated participants and forum content.

Use the sidebar to move from `Sessions` to `Availability` and `Programme`. `Choose edition` changes the dates, timetable, and organizer tools you see. `Sessions` stays with the forum, and `My agenda` has its own destination.

### Browse and propose sessions

1. Open `Sessions` to see the forum backlog, with the newest proposals first. Select a title to read it, or select the comment count to go straight to the discussion. A booked session’s time links to its `Programme` entry for that edition.
2. Select `Propose a session`, enter its title and abstract, and choose a format. Add any other credited speakers, then select `Submit proposal`.
3. `Sessions` shows the number of waiting proposals and the target for the next edition. When an edition opens, authors can use `Author notices` or `Add to …` on their proposal to join. Once compatible slots are published, `Author notices` can take the author to slot choices. A proposal and its discussion stay in the backlog and can be used in another edition.

### Share your availability

These sample responses were added through demo profiles. Counts show how many people are free in each 15-minute interval, and Mira’s hours are green.

![The week grid pairs participant counts with editable quarter-hour blocks.](docs/screenshots/availability.png)

1. Open `Availability` and select a named date proposal. For Community Data Roundtable in a fresh demo, choose `Mid-January` (11–17 January 2027) or `Early February` (1–7 February 2027). Use `All date proposals` to compare another period.
2. Click or tap a 15-minute block to toggle your availability. Drag with a mouse or use `Select a range` and choose its endpoints. The week arrows and `Go to date` let you mark time on surrounding days or weeks. Your edits appear in green, save automatically, and follow your profile across forums.
3. The same calendar shows response counts for the selected edition across the proposal’s dates and the week on either side. The calendar marks proposed times so you can distinguish them from nearby hours. Guests can inspect the counts.
4. Use the `Time zone` picker on `Availability` to switch between `My time`, `UTC`, or a time zone found by city or name. The calendar and other participant views start in your device time. Named date periods use inclusive UTC dates, and saved times keep their original instants.

### Browse the programme and build an agenda

On Thursday, a peer-review talk and a funding panel run at once in separate rooms. At 17:00 UTC, Main stage has an open talk slot. Room 3 holds two posters and has two open spots.

![Room columns reveal overlapping sessions and open space across the day.](docs/screenshots/programme.png)

1. Open `Programme` and read each day from top to bottom. The room columns are `Main stage`, `Room 1`, `Room 2`, and `Room 3`. Simultaneous sessions appear side by side, and event-wide items span the room columns. Scroll across the timetable on a narrow screen to see more rooms.
2. In a fresh demo, the poster slot is in `Room 3` on September 16, 2027, from 18:00 to 19:00 UTC. It has two booked posters and two open spots. Select the poster count to see the individual booked posters.
3. Save a session with its bookmark button and open `My agenda` to see saved sessions and proposals. Both `Programme` and `My agenda` display their scheduled days in order on one page.

### Grab a talk slot

At 17:00 UTC Thursday, three people interested in Mira’s replication talk are available with no agenda clashes. Friday in Room 2 conflicts with `How fields make progress` for two people.

![The slot chooser compares audience availability and agenda conflicts across days and rooms.](docs/screenshots/booking.png)

1. Keep Mira Chen selected and open `Sessions`. Mira's unplanned talk, `Who gets credit for replication?`, has a `Choose a slot` action on its row. Select it to see the available talk slots, each audience comparison, and the `Claim slot` action.
2. Choose Thursday at 17:00–17:30 UTC in `Main stage`, review the audience counts, and select `Claim slot`. The session now appears in that Programme slot.
3. To start in `Programme`, select `Book this slot` under an open talk slot. Review the time, room, and audience counts for `Who gets credit for replication?`, then select `Claim slot`. If you own several eligible proposals, choose the one to book first.
4. Open the session again to use `Move here` for another compatible open slot or `Release slot` to return it to `Unplanned`.

### Move a talk

1. Keep Forum for Aligned Scientific Incentives selected and use `Demo profile` to choose Mira Chen.
2. After the booking walkthrough leaves `Who gets credit for replication?` in the Thursday slot, open `Peer review after publication`, choose the Friday talk slot in Room 2, and select `Move here`.

`Peer review after publication` and `Funding based on scientific work` share three interested people in the seeded data. Moving the talk clears the overlap with the funding panel. The Friday slot shows its own audience clash with `How fields make progress`. The owner can move a booking while booking is open.

### Open an edition and plan an afternoon

1. Use `Switch forum` to choose Community Data Roundtable. Use `Demo profile` to choose Asha Raman, then open `Organizer`. `Plan an edition` and `Create edition` open a new edition at any waiting count. `Proposal target` controls when the backlog prompts you to plan. For the short walkthrough, use the seeded Gathering edition from `Choose edition`.
2. Review its two candidate date periods and the response counts. To add another period, select `Propose a date period` and enter a name and inclusive first and last UTC dates. Use `Propose a time window` to propose exact hours. When you are ready to lay out the programme, select `Start planning`.
3. Use `Add programme item` three times for `Mid-January` on January 14, 2027. Add an opening at 12:45–13:00 UTC, a panel slot in `Roundtable Room` at 13:00–13:30 UTC, and a conclusion at 13:30–13:45 UTC. Select `Add to draft` after each item. `Use this time` in the organizer heatmap prefills a draft item when you select a proposed quarter. Propose a window first if you want to schedule one of the nearby times.
4. Select `Publish slots and open booking`. Switch to Rafael Ortiz and open `Programme` to book `What does ongoing consent look like?` into the new panel slot.

New editions start with their own schedule and an empty enrollment list. Authors can keep proposing sessions in the forum as editions progress. Organizers can add parallel slots in separate rooms, and a poster hall can host several posters in one slot. After booking, map venue destinations and save a meeting link, then select `Open conference` to enter Live. Participants can keep editing their personal calendar and discussing proposals after an edition goes live.

## Demo data and reset

The demo uses local browser storage. It stores forums, editions, proposals, personal availability, and programme details under `open-online-forum.conferences.v1`. It stores the selected identity under `open-online-forum.identity.v1`. The browser keeps previously saved edition dates and bookings. The January and February sample periods and extra waiting proposals appear when the demo starts with fresh storage.

To reset only this demo, open DevTools on `http://localhost:5173` and run the following in the Console.

```js
localStorage.removeItem('open-online-forum.conferences.v1')
localStorage.removeItem('open-online-forum.identity.v1')
localStorage.removeItem('open-online-forum.display-time-zone')
location.reload()
```

This preserves other sites' storage. A profile created in the UI is a local demo identity. Its handle is checked using ATproto-style syntax such as `mira.example.org`, but no ATproto network, resolver, account, or remote repository is contacted.

For implementation details, see the [agent guide](docs/agents/README.md).
