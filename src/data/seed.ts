import type { Availability, ForumData, Profile, Session } from '../core/model'
import { forumsFromEvents } from '../core/forumPlanning.ts'
import type { ConferenceData } from '../core/forumPlanning.ts'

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
const roundtableJanuary = { start: '2027-01-14T12:00:00Z', end: '2027-01-14T16:00:00Z' }
const roundtableFebruary = { start: '2027-02-04T16:00:00Z', end: '2027-02-04T19:00:00Z' }

const availability: Availability[] = [
  { personId: 'mira', ranges: [{ start: dayOne('13:00'), end: dayOne('19:00') }], answered: [assemblyThursday] },
  { personId: 'jules', ranges: [{ start: dayOne('13:00'), end: dayOne('20:00') }], answered: [assemblyThursday] },
  { personId: 'lea', ranges: [{ start: dayOne('13:45'), end: dayOne('15:00') }, { start: dayOne('17:00'), end: dayOne('20:00') }], answered: [assemblyThursday] },
  { personId: 'asha', ranges: [{ start: dayOne('16:00'), end: dayOne('21:00') }], answered: [assemblyThursday] },
  { personId: 'rafael', ranges: [{ start: dayTwo('13:00'), end: dayTwo('17:00') }, roundtableJanuary], answered: [assemblyFriday, roundtableJanuary] },
  { personId: 'noor', ranges: [{ start: '2027-01-14T13:00:00Z', end: roundtableJanuary.end }, roundtableFebruary], answered: [roundtableJanuary, roundtableFebruary] },
]

const sessions: Session[] = [
  {
    id: 'public-research', title: 'Peer review after publication', format: 'talk', ownerId: 'mira',
    speakers: ['noor'], interested: ['mira', 'jules', 'lea', 'sam', 'asha'],
    description: 'A reader spots a coding error that changes a paper’s main result. Follow the critique through public review, an author response, and a possible correction. Who should check the evidence and keep readers informed?',
    comments: [{
      id: 'availability-note', personId: 'jules', createdAt: '2027-08-09T15:30:00Z',
      text: 'If the authors and reviewer disagree about whether the error changes the conclusion, who should assess the revised analysis?',
    }],
  },
  {
    id: 'community-archives', title: 'Funding based on scientific work', format: 'panel', ownerId: 'rafael',
    speakers: ['lea', 'jules'], interested: ['mira', 'jules', 'sam', 'noor'],
    description: 'How should a funding panel weigh a tool that other labs use, a careful study that rules out a hypothesis, and a polished proposal for future work? Discuss how researchers can earn funding through their work and how teams early in their careers could qualify.',
    comments: [],
  },
  {
    id: 'workflow-lab', title: 'Test a claim of progress', format: 'workshop', ownerId: 'asha',
    speakers: ['rafael'], interested: ['jules', 'noor'],
    description: 'Compare three studies of a method for teaching reading. Identify what each adds, check whether the studies measure the same outcome, and write down what evidence would show that the field has learned something new.',
    comments: [],
  },
  {
    id: 'metadata', title: 'Tracking published critiques', format: 'poster', ownerId: 'lea',
    speakers: [], interested: ['asha', 'sam'],
    description: 'Compare timelines from a public critique to an author response or correction. For each example, look at what readers can see from the original paper and where they can find questions that are still open.',
    comments: [],
  },
  {
    id: 'citations', title: 'How fields make progress', format: 'talk', ownerId: 'jules',
    speakers: [], interested: ['rafael', 'asha', 'noor'],
    description: 'Use river-flood forecasts to ask what counts as scientific progress. Compare how models predict floods on the same historical record and ask whether any gains carry over to rivers the models have never seen.',
    comments: [],
  },
  {
    id: 'data-stewards', title: 'Design a funding pilot', format: 'workshop', ownerId: 'noor',
    speakers: [], interested: ['asha', 'rafael', 'lea'],
    description: 'Draft a rule for awarding a small grant based on completed work, then score two sample applications. Decide what evidence applicants could submit and how to check whether the rule favors teams that already have funding.',
    comments: [],
  },
  {
    id: 'software-maintenance', title: 'Credit for maintaining research software', format: 'poster', ownerId: 'sam',
    speakers: [], interested: ['lea', 'noor'],
    description: 'Compare how two research projects record the work of fixing bugs, answering users, and keeping software usable. Which contributions could a grant application or hiring committee verify?',
    comments: [],
  },
  {
    id: 'replication-credit', title: 'Who gets credit for replication?', format: 'talk', ownerId: 'mira',
    speakers: [], interested: ['asha', 'rafael', 'lea', 'jules'],
    description: 'Follow an independent team that repeats an influential study and gets a different result. What should journals, funders, and hiring committees count as a contribution, and how could those choices encourage more teams to replicate important work?',
    comments: [],
  },
]

const assembly: ConferenceData['events'][number] = {
  id: 'assembly',
  title: 'Forum for Aligned Scientific Incentives',
  description: 'Explore peer review after publication, how scientific fields make progress, and how funders reward completed work.',
  organizerIds: ['asha'],
  phase: 'booking',
  windows: [
    { id: 'assembly-one', label: 'Thursday window', ...assemblyThursday },
    { id: 'assembly-two', label: 'Friday window', ...assemblyFriday },
    { id: 'assembly-extra', label: 'Monday reserve window', start: '2027-09-20T13:00:00Z', end: '2027-09-20T19:00:00Z' },
  ],
  availabilityRespondents: ['mira', 'jules', 'lea', 'asha', 'rafael'],
  sessions,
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
    { sessionId: 'citations', slotId: 'talk-second-day' },
  ],
  meetingUrl: 'https://forum.bycelium.com/',
}

const roundtable: ConferenceData['events'][number] = {
  id: 'roundtable',
  title: 'Community Data Roundtable',
  description: 'A forum for communities setting the rules for how their data is collected, shared, and reused.',
  organizerIds: ['asha', 'rafael'],
  phase: 'gathering',
  windows: [
    { id: 'roundtable-one', label: 'Mid-January', dateOnly: true, start: '2027-01-11T00:00:00Z', end: '2027-01-18T00:00:00Z' },
    { id: 'roundtable-two', label: 'Early February', dateOnly: true, start: '2027-02-01T00:00:00Z', end: '2027-02-08T00:00:00Z' },
  ],
  availabilityRespondents: ['rafael', 'noor'],
  sessions: [{
    id: 'community-consent', title: 'What does ongoing consent look like?', format: 'panel', ownerId: 'rafael',
    speakers: ['lea'], interested: ['asha', 'noor'], comments: [],
    description: 'A discussion of how community data projects revisit consent when new audiences, uses, or risks emerge.',
  }],
  rooms: [
    { id: 'roundtable-main', name: 'Roundtable Room', kind: 'room', formats: ['talk', 'panel', 'workshop'], destination: '' },
    { id: 'roundtable-posters', name: 'Poster Gallery', kind: 'poster-hall', formats: ['poster'], destination: '' },
  ],
  published: { blocks: [], slots: [] },
  draft: { blocks: [], slots: [] },
  bookings: [],
  meetingUrl: '',
}

export const seed: ForumData = forumsFromEvents({ events: [assembly, roundtable], profiles, availability })

seed.forums[0].sessions = [...seed.forums[0].sessions, {
  id: 'review-labor', title: 'Recognizing the labor of peer review', format: 'panel', ownerId: 'mira',
  speakers: [], interested: ['asha'], comments: [],
  description: 'Compare ways to recognize the time reviewers spend checking results and helping authors make corrections.',
}, {
  id: 'negative-results', title: 'Learning from negative results across labs', format: 'workshop', ownerId: 'jules',
  speakers: [], interested: [], comments: [],
  description: 'Bring an unexpected result and work out what another lab would need to learn from it.',
}]
