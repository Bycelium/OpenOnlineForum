import type { Availability } from '../src/share_availability/model'
import type { ForumData } from '../src/open_forum/data'
import type { ForumEvent } from '../src/view_programme/model'
import type { Interval } from '../src/time'
import type { Profile, Session } from '../src/open_forum/model'
import { projectEditionSessions } from '../src/open_forum/project_sessions.ts'

const profiles: Profile[] = [
  { id: 'mira', name: 'Mira Chen', handle: 'mira.example.org' },
  { id: 'asha', name: 'Asha Raman', handle: 'asha.example.org' },
  { id: 'rafael', name: 'Rafael Ortiz', handle: 'rafael.example.org' },
  { id: 'lea', name: 'Léa Martin', handle: 'lea.example.org' },
  { id: 'noor', name: 'Noor Ibrahim', handle: 'noor.example.org' },
  { id: 'jules', name: 'Jules Okafor', handle: 'jules.example.org' },
  { id: 'sam', name: 'Sam Avery', handle: 'sam.example.org' },
]

const dayOne = (time: string) => `2027-09-16T${time}:00Z`
const dayTwo = (time: string) => `2027-09-17T${time}:00Z`
const assemblyThursday = { start: dayOne('13:00'), end: dayOne('21:00') }
const assemblyFriday = { start: dayTwo('13:00'), end: dayTwo('21:00') }
const on = (date: string, start: string, end: string) => ({
  start: `2027-${date}T${start}:00Z`, end: `2027-${date}T${end}:00Z`,
})
const januaryBefore = on('01-08', '12:00', '17:00')
const januaryTuesday = on('01-12', '10:00', '17:00')
const januaryWednesday = on('01-13', '10:00', '18:00')
const januaryThursday = on('01-14', '12:00', '20:00')
const januaryFriday = on('01-15', '12:00', '19:00')
const januarySaturday = on('01-16', '12:00', '20:00')
const januaryAfter = on('01-18', '10:00', '16:00')
const februaryTuesday = on('02-02', '12:00', '20:00')
const februaryThursday = on('02-04', '12:00', '20:00')

const availability: Availability[] = [
  { personId: 'mira', ranges: [on('01-12', '10:30', '13:30'), on('01-14', '14:00', '18:00'),
    on('02-02', '13:00', '16:00'), on('02-04', '14:00', '18:00'), on('09-16', '13:00', '19:00')],
    answered: [januaryTuesday, januaryThursday, januarySaturday, februaryTuesday, februaryThursday, assemblyThursday] },
  { personId: 'jules', ranges: [on('01-13', '11:00', '14:00'), on('01-14', '16:00', '19:00'),
    on('01-15', '14:00', '17:00'), on('01-16', '13:00', '16:30'),
    on('02-02', '16:00', '19:00'), on('09-16', '13:00', '20:00')],
    answered: [januaryWednesday, januaryThursday, januaryFriday, januarySaturday, februaryTuesday, februaryThursday, assemblyThursday] },
  { personId: 'lea', ranges: [on('01-12', '12:00', '15:30'), on('01-14', '13:00', '17:00'), on('01-15', '13:00', '17:30'),
    on('01-16', '14:00', '18:00'), on('01-18', '10:30', '14:00'), on('02-04', '15:00', '19:00'),
    on('09-16', '13:45', '15:00'), on('09-16', '17:00', '20:00')],
    answered: [januaryTuesday, januaryThursday, januaryFriday, januarySaturday, januaryAfter, februaryThursday, assemblyThursday] },
  { personId: 'asha', ranges: [on('01-08', '12:30', '15:30'), on('01-13', '12:15', '15:00'),
    on('01-14', '15:00', '18:00'), on('01-16', '12:00', '16:00'),
    on('02-02', '14:00', '17:00'), on('02-04', '15:00', '19:00'), on('09-16', '16:00', '21:00')],
    answered: [januaryBefore, januaryWednesday, januaryThursday, januaryFriday, januarySaturday, februaryTuesday, februaryThursday, assemblyThursday] },
  { personId: 'rafael', ranges: [on('01-12', '14:00', '16:30'), on('01-13', '10:00', '13:00'),
    on('01-14', '12:00', '16:00'), on('02-02', '13:00', '17:00'), on('09-17', '13:00', '17:00')],
    answered: [januaryTuesday, januaryWednesday, januaryThursday, februaryTuesday, februaryThursday, assemblyFriday] },
  { personId: 'noor', ranges: [on('01-12', '11:15', '13:30'), on('01-14', '13:00', '16:00'), on('01-15', '14:30', '17:30'),
    on('02-02', '14:00', '16:00'), on('02-04', '16:00', '19:00')],
    answered: [januaryTuesday, januaryThursday, januaryFriday, februaryTuesday, februaryThursday] },
  { personId: 'sam', ranges: [on('01-13', '12:30', '17:30'), on('01-16', '14:00', '17:30'),
    on('01-18', '11:30', '14:30'), on('02-04', '15:00', '18:00')],
    answered: [januaryWednesday, januarySaturday, januaryAfter, februaryThursday] },
]

const sessions: Session[] = [
  {
    id: 'public-research', title: 'Peer review after publication', format: 'talk', ownerId: 'mira',
    speakerCredits: 'Noor Ibrahim', interested: ['mira', 'jules', 'lea', 'sam', 'asha'],
    description: 'A reader spots a coding error that changes a paper’s main result. Follow the critique through public review, an author response, and a possible correction. Who should check the evidence and keep readers informed?',
    comments: [{
      id: 'availability-note', personId: 'jules', createdAt: '2026-12-09T15:30:00Z',
      text: 'If the authors and reviewer disagree about whether the error changes the conclusion, who should assess the revised analysis?',
    }],
  },
  {
    id: 'community-archives', title: 'Funding based on scientific work', format: 'panel', ownerId: 'rafael',
    speakerCredits: 'Léa Martin, Jules Okafor', interested: ['mira', 'jules', 'sam', 'noor'],
    description: 'How should a funding panel weigh a tool that other labs use, a careful study that rules out a hypothesis, and a polished proposal for future work? Discuss how researchers can earn funding through their work and how teams early in their careers could qualify.',
    comments: [],
  },
  {
    id: 'workflow-lab', title: 'Test a claim of progress', format: 'workshop', ownerId: 'asha',
    speakerCredits: 'Rafael Ortiz', interested: ['jules', 'noor'],
    description: 'Compare three studies of a method for teaching reading. Identify what each adds, check whether the studies measure the same outcome, and write down what evidence would show that the field has learned something new.',
    comments: [],
  },
  {
    id: 'metadata', title: 'Tracking published critiques', format: 'poster', ownerId: 'lea',
    speakerCredits: '', interested: ['asha', 'sam'],
    description: 'Compare timelines from a public critique to an author response or correction. For each example, look at what readers can see from the original paper and where they can find questions that are still open.',
    comments: [],
  },
  {
    id: 'citations', title: 'How fields make progress', format: 'talk', ownerId: 'jules',
    speakerCredits: '', interested: ['rafael', 'asha', 'noor'],
    description: 'Use river-flood forecasts to ask what counts as scientific progress. Compare how models predict floods on the same historical record and ask whether any gains carry over to rivers the models have never seen.',
    comments: [],
  },
  {
    id: 'data-stewards', title: 'Design a funding pilot', format: 'workshop', ownerId: 'noor',
    speakerCredits: '', interested: ['asha', 'rafael', 'lea'],
    description: 'Draft a rule for awarding a small grant based on completed work, then score two sample applications. Decide what evidence applicants could submit and how to check whether the rule favors teams that already have funding.',
    comments: [],
  },
  {
    id: 'software-maintenance', title: 'Credit for maintaining research software', format: 'poster', ownerId: 'sam',
    speakerCredits: '', interested: ['lea', 'noor'],
    description: 'Compare how two research projects record the work of fixing bugs, answering users, and keeping software usable. Which contributions could a grant application or hiring committee verify?',
    comments: [],
  },
  {
    id: 'replication-credit', title: 'Who gets credit for replication?', format: 'talk', ownerId: 'mira',
    speakerCredits: '', interested: ['asha', 'rafael', 'lea', 'jules'],
    description: 'Follow an independent team that repeats an influential study and gets a different result. What should journals, funders, and hiring committees count as a contribution, and how could those choices encourage more teams to replicate important work?',
    comments: [],
  },
]

const assembly: Omit<ForumEvent, 'sessions' | 'sessionIds'> = {
  id: 'assembly',
  organizerIds: ['asha'],
  phase: 'booking',
  rooms: [
    { id: 'assembly-room', name: 'Main stage', kind: 'room', formats: ['talk', 'panel'], destination: 'Main stage' },
    { id: 'field-station', name: 'Room 1', kind: 'room', formats: ['panel', 'workshop'], destination: 'Breakout room 1' },
    { id: 'methods-lab', name: 'Room 2', kind: 'room', formats: ['talk', 'workshop'], destination: 'Breakout room 2' },
    { id: 'poster-gallery', name: 'Room 3', kind: 'poster-hall', formats: ['poster'], destination: 'Breakout hall' },
  ],
  published: {
    blocks: [
      { id: 'opening', title: 'Ideas worth testing', kind: 'opening', start: dayOne('13:00'), end: dayOne('13:30') },
      { id: 'coffee', title: 'Coffee break', kind: 'break', start: dayOne('14:30'), end: dayOne('15:00') },
      { id: 'lunch', title: 'Midday break', kind: 'break', start: dayOne('16:00'), end: dayOne('17:00') },
      { id: 'closing', title: 'What should we try next?', kind: 'closing', start: dayTwo('16:00'), end: dayTwo('16:30') },
    ],
    slots: [
      { id: 'talk-first', roomId: 'assembly-room', format: 'talk', capacity: 1, start: dayOne('13:30'), end: dayOne('14:00') },
      { id: 'panel-first', roomId: 'field-station', format: 'panel', capacity: 1, start: dayOne('13:30'), end: dayOne('14:00') },
      { id: 'workshop-first', roomId: 'methods-lab', format: 'workshop', capacity: 1, start: dayOne('15:00'), end: dayOne('16:00') },
      { id: 'talk-later', roomId: 'assembly-room', format: 'talk', capacity: 1, start: dayOne('17:00'), end: dayOne('17:30') },
      { id: 'poster-first', roomId: 'poster-gallery', format: 'poster', capacity: 4, start: dayOne('18:00'), end: dayOne('19:00') },
      { id: 'talk-second-day', roomId: 'assembly-room', format: 'talk', capacity: 1, start: dayTwo('13:30'), end: dayTwo('14:00') },
      { id: 'talk-second-day-parallel', roomId: 'methods-lab', format: 'talk', capacity: 1, start: dayTwo('13:30'), end: dayTwo('14:00') },
      { id: 'workshop-second-day', roomId: 'methods-lab', format: 'workshop', capacity: 1, start: dayTwo('14:30'), end: dayTwo('15:15') },
    ],
  },
  draft: { blocks: [], slots: [] },
  bookings: [
    { sessionId: 'public-research', slotId: 'talk-first' },
    { sessionId: 'community-archives', slotId: 'panel-first' },
    { sessionId: 'workflow-lab', slotId: 'workshop-first' },
    { sessionId: 'metadata', slotId: 'poster-first' },
    { sessionId: 'software-maintenance', slotId: 'poster-first' },
    { sessionId: 'citations', slotId: 'talk-second-day', openToSwap: true },
  ],
  meetingUrl: 'https://forum.bycelium.com/',
}

const january: ForumEvent = {
  id: 'january',
  organizerIds: ['asha'],
  phase: 'gathering',
  sessions: [],
  sessionIds: [],
  rooms: [],
  published: { blocks: [], slots: [] },
  draft: { blocks: [], slots: [] },
  bookings: [],
  meetingUrl: '',
}

const januaryProposals: Session[] = [...structuredClone(sessions), {
  id: 'review-labor', title: 'Recognizing the labor of peer review', format: 'panel', ownerId: 'mira',
  speakerCredits: '', panelSpeakers: 'undecided', interested: ['asha'], comments: [],
  description: 'Compare ways to recognize the time reviewers spend checking results and helping authors make corrections.',
}, {
  id: 'negative-results', title: 'Learning from negative results across labs', format: 'workshop', ownerId: 'jules',
  speakerCredits: '', interested: [], comments: [],
  description: 'Bring an unexpected result and work out what another lab would need to learn from it.',
}]

export const seed: ForumData = projectEditionSessions({
  profiles, availability,
  events: [january, { ...assembly, sessions: [], sessionIds: assembly.bookings.map(booking => booking.sessionId) }],
  forums: [{
    id: 'aligned-incentives',
    title: 'Forum for Aligned Scientific Incentives',
    description: 'Explore peer review after publication, how scientific fields make progress, and how funders reward completed work.',
    editionIds: [january.id],
    sessions: januaryProposals,
  }, {
    id: 'assembly-forum',
    title: 'Booking sample',
    description: 'Try claiming, moving, and releasing a slot in this example programme.',
    editionIds: [assembly.id],
    sessions,
  }],
})


const utcDayMs = 86_400_000
const originalAvailabilityStart = Date.parse('2027-01-08')
const originalAssemblyStart = Date.parse('2027-09-16')
const demoTentative: Record<string, Interval[]> = {
  mira: [januarySaturday],
  jules: [on('02-04', '15:00', '16:00')],
  lea: [on('01-18', '14:00', '15:00')],
}

const demoPastProposals: Session[] = [{
  id: 'public-review-records', title: 'Keeping a public record of peer review', format: 'talk', ownerId: 'mira',
  speakerCredits: '', interested: ['asha', 'lea', 'sam'],
  description: 'Compare approaches to recording public reviews, author responses, and links to later corrections.',
  comments: [],
}, {
  id: 'research-summary-workshop', title: 'Writing a summary of open research questions', format: 'workshop', ownerId: 'mira',
  speakerCredits: '', interested: ['jules', 'noor'],
  description: 'Work through a post-publication exchange and summarize the open questions a new reviewer could investigate.',
  comments: [],
}]

function shiftInterval<T extends Interval>(interval: T, offset: number): T {
  return {
    ...interval,
    start: new Date(Date.parse(interval.start) + offset).toISOString(),
    end: new Date(Date.parse(interval.end) + offset).toISOString(),
  }
}

export function createDemoSeed(now: Date): ForumData {
  const today = Math.floor(now.getTime() / utcDayMs) * utcDayMs
  const availabilityOffset = today - originalAvailabilityStart
  const assemblyOffset = today + 14 * utcDayMs - originalAssemblyStart
  const archiveDay = new Date(today - 35 * utcDayMs).toISOString().slice(0, 10)
  const archiveTime = (clock: string) => `${archiveDay}T${clock}:00Z`
  const archive: ForumEvent = {
    id: 'aligned-incentives-archive',
    organizerIds: ['asha'],
    phase: 'live',
    sessions: [],
    sessionIds: demoPastProposals.map(proposal => proposal.id),
    rooms: [{
      id: 'archive-stage', name: 'Main stage', kind: 'room', formats: ['talk', 'panel', 'workshop'], destination: 'Main stage',
    }],
    draft: { slots: [], blocks: [] },
    published: {
      blocks: [
        { id: 'archive-opening', kind: 'opening', title: 'Opening', start: archiveTime('13:30'), end: archiveTime('13:45') },
        { id: 'archive-conclusion', kind: 'closing', title: 'Conclusion', start: archiveTime('15:00'), end: archiveTime('15:15') },
      ],
      slots: [
        { id: 'archive-talk', roomId: 'archive-stage', format: 'talk', capacity: 1, start: archiveTime('13:45'), end: archiveTime('14:15') },
        { id: 'archive-workshop', roomId: 'archive-stage', format: 'workshop', capacity: 1, start: archiveTime('14:15'), end: archiveTime('15:00') },
      ],
    },
    bookings: [
      { sessionId: 'public-review-records', slotId: 'archive-talk' },
      { sessionId: 'research-summary-workshop', slotId: 'archive-workshop', missed: true },
    ],
    meetingUrl: assembly.meetingUrl,
  }
  const data = structuredClone(seed)
  return projectEditionSessions({
    ...data,
    availability: data.availability.map(calendar => {
      const shift = (range: Interval) => shiftInterval(range, Date.parse(range.start) >= originalAssemblyStart ? assemblyOffset : availabilityOffset)
      const tentative = demoTentative[calendar.personId]?.map(shift)
      const byStart = (left: Interval, right: Interval) => Date.parse(left.start) - Date.parse(right.start)
      return {
        ...calendar,
        ranges: calendar.ranges.map(shift).sort(byStart),
        answered: calendar.answered.map(shift).sort(byStart),
        ...(tentative ? { tentative } : {}),
      }
    }),
    events: [archive, ...data.events.map(event => {
      if (event.id !== assembly.id) return event
      return {
        ...event,
        published: {
          slots: event.published.slots.map(slot => shiftInterval(slot, assemblyOffset)),
          blocks: event.published.blocks.map(block => shiftInterval(block, assemblyOffset)),
        },
      }
    })],
    forums: data.forums.map(forum => forum.id !== 'aligned-incentives' ? forum : {
      ...forum,
      editionIds: [archive.id, ...forum.editionIds],
      sessions: [{
        ...demoPastProposals[0],
        comments: [{
          id: 'archive-review-records-comment', personId: 'lea', createdAt: archiveTime('14:00'),
          text: 'Could a public review record also link to the evidence behind an author’s response?',
        }],
      }, demoPastProposals[1], ...forum.sessions],
    }),
  })
}
