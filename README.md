# Open Online Forum

Open Online Forum is a browser demo for building a scientific conference together. Participants propose talks, panels, workshops, and posters. They mark the proposed times they can attend, save sessions to a personal agenda, discuss proposals, and book their own sessions into published slots. An organizer turns the responses into a programme, maps rooms to a venue, and opens the shared meeting link when the plan is ready.

The demo starts with two events. Open Science Assembly is in booking and has a published two-day programme. Community Data Roundtable is in gathering and is useful for trying the early organizer flow. The seeded organizer is Asha Raman. The default local identity is Mira Chen.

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

## Try two workflows

### Move a talk

1. Keep the event selector on Open Science Assembly and use the profile menu to choose Mira Chen.
2. Open `Research that others can run`, then choose the later talk slot and select `Move here`.

Mira's talk and `Who maintains the open record?` share three interested people in the seeded data. Moving the talk clears that audience clash. The owner can move a booking while the event is in Booking.

### Plan an afternoon

1. Use the event selector to choose Community Data Roundtable. Use the profile menu to choose Asha Raman, then open `Organizer`.
2. Select `+ Propose a window`, save it, and select `Start planning`.
3. Add a room with `+ Add room`. Use `+ Add programme item` to add an opening, slots, and a conclusion, then choose `Add to draft` for each item.
4. Select `Publish slots and open booking`.

Participants can keep proposing sessions and sharing availability as the organizer moves through Planning, Booking, and Extension. Organizers can add parallel slots when rooms and audience allow it. A poster hall can host several posters in one slot. After booking, map venue destinations and save a meeting link, then select `Open conference` to enter Live. Participants can keep discussing sessions after the programme goes live.

## Demo data and reset

The demo uses local browser storage. It stores the conference snapshot under `open-online-forum.conferences.v1` and the selected identity under `open-online-forum.identity.v1`. The snapshot contains all seeded events, profiles, availability, proposals, programme items, bookings, room mappings, and meeting links. The identity key contains the selected profile ID or `null` for guest mode.

To reset only this demo, open DevTools on `http://localhost:5173` and run the following in the Console.

```js
localStorage.removeItem('open-online-forum.conferences.v1')
localStorage.removeItem('open-online-forum.identity.v1')
location.reload()
```

This preserves other sites' storage. A profile created in the UI is a local demo identity. Its handle is checked using ATproto-style syntax such as `mira.example.org`, but no ATproto network, resolver, account, or remote repository is contacted.

For implementation details, see the [agent guide](docs/agents/README.md).
