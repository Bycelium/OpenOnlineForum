# Open Online Forum

Open Online Forum is a browser demo for recurring scientific conferences. Participants propose and discuss talks, panels, workshops, and posters, share when they can attend, and follow sessions in a personal agenda. Organizers use that availability to draft a programme and publish slots for authors to book.

See the [product documentation](docs/README.md) for the journeys, use cases, and domain rules.

[Propose a session and share availability](#participant-walkthrough) · [Draft and publish slots](#organizer-walkthrough) · [Book a slot and follow the programme](#authors-and-attendees) · [Extend booking](#organizer-follow-up) · [Run it locally](#run-it-locally)

Try the [Organizer simulation](http://localhost:5173/?demo=organizer) in its [short exercise](#organizer-simulation).

The demo starts as a guest in [Sessions for the Forum for Aligned Scientific Incentives](http://localhost:5173/?forum=aligned-incentives). The forum explores peer review after publication, how to tell whether a field has made progress, and how funders reward scientific work. [Original forum invitation](https://www.linkedin.com/posts/mathis-federico_would-you-be-interested-in-an-online-forum-share-7535611242405646336-jrup/)

The walkthrough uses Mira Chen and organizer Asha Raman. The booking sample is available from **Forums**. Their profiles are in the Demo menu. **Sessions** shows the unplanned-proposal count as an advisory signal. There is no minimum before planning.

Use the **Forums** switcher to move between forums or choose **Create a forum**. Enter a forum name and an optional founding description. The form marks the name and founding description as permanent. A new forum starts with no proposals or editions and has no organizer authority. Fresh browser storage dates the examples relative to today, so your dates may differ from the screenshots. The demo uses AI-generated participants, proposals, comments, and schedules.

The planner is intended for [plan-forum.bycelium.com](https://plan-forum.bycelium.com). The first conference will meet at [forum.bycelium.com](https://forum.bycelium.com) when it opens. This repository contains a local browser demo. Its ATproto-style handles describe a future identity integration and do not connect accounts.

## Run it locally

Install Node.js 24 or newer and pnpm.

```sh
pnpm install
pnpm dev
```

Open [the local forum](http://localhost:5173/). Vite uses port 5173 with a strict port check. The production-style local preview serves the built files from the dist directory.

```sh
pnpm check
pnpm test
pnpm build
pnpm preview
```

A private window starts with fresh browser storage. To clear your existing demo state, see [Demo data and reset](#demo-data-and-reset).

## Organizer simulation

The simulation is a persistent sandbox with its own conference and identity storage. It leaves the normal demo data unchanged. Open it from **Demo > Organizer simulation** or use `/?demo=organizer`.

1. Start with **Add 10 random sessions**. Each batch adds ten fake authors, proposals, bookmarks, and availability for the next 28 days. Generated calendars favor Wednesday and Thursday afternoons in UTC, which gives the model a visible planning bias. Repeat the action to create a larger planning set.
2. On **Sessions**, start with **Plan an edition**. The fresh simulation has no draft. Choose a UTC day and select **Start drafting**.
3. Add opening and conclusion blocks, then draw compatible session slots between them. Try putting two talks in parallel at 14:00 UTC on a busy day and opening a poster hall. Enter a venue URL, then publish with **Publish slots and invite authors**. The simulation replies to roughly 70% of invitations. Authors book compatible slots or request more time or rooms. Publishing additions keeps existing bookings and retries authors who requested capacity.
4. Read the summary for invited, responded, booked, time-request, room-request, and audience-clash counts. The audience-clash list identifies concurrent proposal pairs with a common audience. No real notifications are sent.

On **Sessions**, use **Start over** and confirm to clear the simulation. Use **Organizer simulation > Exit simulation** to return to the regular demo.

![Published outcomes from the organizer simulation, including bookings, requests, and concurrent proposals.](docs/screenshots/simulation.png)

## Participant walkthrough

### Browse and propose sessions

![The session directory in guest view with format, comment, bookmark, and programme information.](docs/screenshots/sessions.png)

1. In **Sessions**, open **Search & filter** to search proposals, filter by format, or sort by **Newest first** or **Most interested**. Select a title to read the proposal, its comment count to open the discussion, or a booking time to jump to the published programme.
2. Select a forum from **Forums**, then select Mira Chen under **Demo profiles** in the **Demo** menu, or use **Sign in** with a local profile. Select the bookmark to show interest and add the proposal to **My agenda**. The number beside the bookmark shows how many people are interested.
3. Select **Propose a session**, enter a title and abstract, choose a format, and add optional **Speaker credits**. Credits are searchable display text and do not need profiles. For the booking steps below, use Mira’s seeded talk, “Who gets credit for replication?”

**Sessions** has one prominent link to the current edition, and its label follows the edition phase. A proposal author is included exactly once in its interest count and sees a filled bookmark that is informational. Unplanned proposals you own and sessions you have booked appear in **My agenda**. Past sessions outside the selected programme stay out of its saved proposals.

A panel can list speaker credits when proposed or use **Speakers to be confirmed** or **Speakers announced later**. Mira’s “Recognizing the labor of peer review” shows a panel with names pending. Its author chooses **Announce panel speakers**, enters **Speaker names**, and clicks **Publish speaker names** later. Crediting someone leaves their schedule and bookmarks untouched.

Edition discussion helps participants coordinate around the published programme and share a backup meeting link. The programme keeps the official venue link. Past edition discussions remain available as read-only archives.

![Edition discussion with coordination comments and a participant-supplied link.](docs/screenshots/discussion.png)

### Share your availability

![A month calendar shows Mira’s answers and the number of participants free together for an hour.](docs/screenshots/availability.png)

1. Open **Availability**. The calendar begins with today and the next 27 days in your display time zone. Each date shows the largest group free together for a continuous hour in blue. The forum heatmap counts each person who bookmarked an upcoming or unplanned session in that forum once and shows only totals. A dash means there are no responses. Use the arrows to browse other months.
2. Select a date or its row’s week icon to see the best hour and the response breakdown. A selected date gets an outline, while the week icon selects the whole week. Your personal answer uses green for available time, orange for **Maybe**, and red for **Not available**. Guests can use **Sign in to mark availability** to edit the same selection.
3. Use **Maybe** or **Not available** for the selected day or week. They replace each other and keep precise hours already marked green. **Set hours** opens the grid for 15-minute blocks. Click or tap individual times, drag from an unmarked time to add a range, or drag from green to erase one. **Select a range** lets you choose endpoints by touch or keyboard.
4. **Clear day** or **Clear week** removes every answer in the selection. **Undo** restores your latest edit. Changes save to your calendar across forums.

A new bookmark may open a small availability calendar when your upcoming dates are still unanswered. Edit availability there or choose **Later**. Your bookmark is already saved. Submitting a proposal opens the same prompt when your next 28 days have no answers.

## Organizer walkthrough

### Select a day

![Asha’s Organizer view shows the UTC availability calendar and the best hour for the selected date.](docs/screenshots/organizer.png)

1. Open the [Upcoming edition](http://localhost:5173/?forum=aligned-incentives) as Asha Raman and choose **Organizer**. A signed-in volunteer can start an edition at any time, and each edition has one organizer. Several private drafts can coexist, while only one edition in a forum can be confirmed or live.
2. Choose a UTC day six days from today and select **Start drafting**. The blue background shows the number available at each quarter. Use **Calendar** in the draft to pick more dates.

### Draft and publish slots

![The contextual item menu lets Asha choose what to add at a time in the draft timetable.](docs/screenshots/slots.png)

In the draft and type menu, counts such as **Talks 2/3** show how many of the three unplanned talks have authors who confirmed time to present. Point to a time to check each format’s usual duration, or drag to check the exact range.

1. Click 14:00 UTC in **Main stage**, then choose **Opening**. The 15-minute opening spans all room columns.
2. Drag from 14:15 through the 14:30 quarter in **Main stage**, then choose **Talk** to end the slot at 14:45. Select 14:45 and choose **Conclusion**. On a keyboard, move between quarters and rooms with the arrow keys, then press Enter to open the item menu.
3. Select a card to edit or remove it. Drag it to move it, or drag an edge to resize it. **Undo last programme edit** reverses the latest calendar change.
4. Enter a valid HTTP or HTTPS meeting URL, then select **Publish slots and invite authors**. Publishing confirms the edition and lets authors take slots. Saved programmes start with a month and year such as **March 2027**. Drafts use **Draft for March 2027**. **Early**, **Mid**, or **Late** is added only when visible editions need to share a month. Exact dates remain in the timetable. Room names supply default venue destinations. The schedule freezes automatically at the scheduled opening. The opening must be within 28 days, and every item must end within 28 days of that opening.

![The draft includes the opening, a bookable slot, and the conclusion.](docs/screenshots/publish.png)

To add a parallel slot before publishing, open the Talk card and choose **Split into parallel sessions**. Choose a compatible room or use **New room**. To make the second slot a Panel, open it and change its format after splitting.

![A talk in Main stage and a panel in Room 1 run at the same time.](docs/screenshots/parallel.png)

## Authors and attendees

### Book a slot

![Mira reviews a talk slot in the published programme.](docs/screenshots/claim.png)

1. Switch back to Mira Chen. On **Sessions**, select **Choose a slot** in the banner to see the booking timetable. You can also start from **Programme**. To focus on compatible openings for “Who gets credit for replication?”, use **Choose a slot** on that proposal’s row. [Choose a session](docs/screenshots/choose-session.png) shows the proposal choice after selecting a free slot.
2. Open the **+ Talk** card at 14:15 UTC. If several of your unplanned proposals fit, choose which one to present. Otherwise, continue to review. Confirm the time, room, audience breakdown, and any agenda conflicts, then select **Claim slot**. Nothing is reserved before confirmation. Use **Manage booking** to move or release the talk while booking is open. The swap arrows mark a booking **Open to swap**.
3. If none of the times work, select **Request more slots** below the timetable and choose **More time** or **More parallel rooms**. If every slot is taken, this link appears at the top.

If any part of the slot is marked **Not available**, **Maybe**, or unanswered, [check your availability](docs/screenshots/check-availability.png) first. You can edit that day or confirm just the slot. Calendar edits stay saved even if you cancel the booking.

Open **Programme** for the full schedule or **My agenda** for your saved proposals and bookings. For another author’s proposal, select its filled bookmark again to remove it from your agenda. Another author’s swap arrows open their discussion so you can coordinate a change.

### Review past sessions

Open “Keeping a public record of peer review” as Mira to see a past session and its original booking and discussion. Sessions become past when their booked time ends. The author can choose **It didn’t happen** to return the proposal to the backlog while keeping the missed booking in its history. “Writing a summary of open research questions” shows a seeded missed booking.

To run a past session again, choose **Offer a rerun**. This opens a prefilled proposal. Review and submit it to start a new thread. Only your own bookmark carries over. [Organizer debrief follow-up](https://github.com/Bycelium/OpenOnlineForum/issues/2)

## Organizer follow-up

1. As Asha, open **Organizer**. Review the slot requests, then select **Add slots**. You can place new items on further dates. The preview shows when the conclusion needs to move after them. **Publish additions** keeps existing bookings and the original opening.
2. At the scheduled opening, the edition becomes Live automatically. **Join conference** uses the published meeting URL, the schedule is frozen, and the edition becomes Past after its final published item ends.

## Booking sample

Open the [booking sample](http://localhost:5173/?event=assembly) as Mira and choose a slot for “Who gets credit for replication?” Compare compatible openings on both scheduled days. The people icon shows how many interested people can attend the whole slot. The warning icon counts people who also bookmarked an overlapping session. Click an open card for confirmed, partly available, maybe, unavailable, and unknown counts. [Slot review](docs/screenshots/confirm.png)

![Mira compares compatible slots, audience totals, and clashes in separate room columns.](docs/screenshots/booking.png)

In the [sample programme](http://localhost:5173/?event=assembly#programme), parallel sessions appear side by side and event-wide items span all rooms. Select the poster count in **Room 3** on the first scheduled day to browse booked posters. The plus count shows remaining places. Jules’s “How fields make progress” illustrates the **Open to swap** marker.

![The booking sample programme shows concurrent sessions and open slots.](docs/screenshots/programme.png)

[Programme additions preview](docs/screenshots/extension.png) · [Launch issue](https://github.com/Bycelium/OpenOnlineForum/issues/1)

## Demo data and reset

The demo saves forums, editions, proposals, personal availability, and programme details in this browser. To reset this demo, open DevTools on the local forum and run this in the Console.

```js
localStorage.removeItem('open-online-forum.conferences.v2')
localStorage.removeItem('open-online-forum.identity.v2')
localStorage.removeItem('open-online-forum.display-time-zone')
location.reload()
```

The organizer simulation has separate storage. Use **Start over** in its **Sessions** view to reset it.

Demo sign-in checks ATproto-style handle syntax, such as mira.example.org. A matching handle selects the local profile in this browser. Account verification and cross-device synchronization are launch work.

[Agent and implementation guide](docs/agents/README.md)
