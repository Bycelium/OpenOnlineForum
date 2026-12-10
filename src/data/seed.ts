import type { ForumEvent, Profile, Session } from '../core/model'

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

const sessions: Session[] = [
  {
    id: 'public-research', title: 'Research that others can run', format: 'talk', ownerId: 'mira',
    speakers: ['noor'], interested: ['mira', 'jules', 'lea', 'sam', 'asha'],
    description: 'A case study in turning a one-off analysis into a reproducible research package. We’ll trace the choices that made a climate dataset and its processing pipeline usable by another lab.',
    comments: [{
      id: 'availability-note', personId: 'jules', createdAt: '2027-08-09T15:30:00Z',
      text: 'I’d like to hear how the team handled versioning for the input datasets.',
    }],
  },
  {
    id: 'community-archives', title: 'Who maintains the open record?', format: 'panel', ownerId: 'rafael',
    speakers: ['lea', 'jules'], interested: ['mira', 'jules', 'sam', 'noor'],
    description: 'Repository maintainers and community archivists discuss what it takes to preserve research data after a grant ends, and how institutions can share that responsibility.',
    comments: [],
  },
  {
    id: 'workflow-lab', title: 'Build a reproducible workflow', format: 'workshop', ownerId: 'asha',
    speakers: ['rafael'], interested: ['jules', 'noor'],
    description: 'Bring a small analysis script. We’ll work through a sequence of practical steps for pinning dependencies, recording inputs, and checking whether someone else can repeat the run.',
    comments: [],
  },
  {
    id: 'metadata', title: 'Community metadata in the wild', format: 'poster', ownerId: 'lea',
    speakers: [], interested: ['asha', 'sam'],
    description: 'A visual comparison of metadata choices made by community biodiversity projects and their impact on reuse across regional collections.',
    comments: [],
  },
  {
    id: 'citations', title: 'Citing software across disciplines', format: 'talk', ownerId: 'jules',
    speakers: [], interested: ['rafael', 'asha', 'noor'],
    description: 'An analysis of software citations across published research and a proposal for making contribution and reuse easier to track.',
    comments: [],
  },
  {
    id: 'data-stewards', title: 'A playbook for data stewards', format: 'workshop', ownerId: 'noor',
    speakers: [], interested: ['asha', 'rafael', 'lea'],
    description: 'Work in small groups to design a workable handoff checklist for a real research dataset, covering consent, documentation, maintenance, and access.',
    comments: [],
  },
]

const assembly: ForumEvent = {
  id: 'assembly',
  title: 'Open Science Assembly',
  description: 'A working meeting on reproducible research, shared infrastructure, and the communities that sustain them.',
  timezone: 'America/New_York',
  organizerIds: ['asha'],
  phase: 'booking',
  windows: [
    { id: 'assembly-one', label: 'Thursday window', start: dayOne('13:00'), end: dayOne('21:00') },
    { id: 'assembly-two', label: 'Friday window', start: dayTwo('13:00'), end: dayTwo('21:00') },
    { id: 'assembly-extra', label: 'Monday reserve window', start: '2027-09-20T13:00:00Z', end: '2027-09-20T19:00:00Z' },
  ],
  availability: [
    { personId: 'mira', windowId: 'assembly-one', ranges: [{ start: dayOne('13:00'), end: dayOne('19:00') }] },
    { personId: 'jules', windowId: 'assembly-one', ranges: [{ start: dayOne('13:00'), end: dayOne('20:00') }] },
    { personId: 'lea', windowId: 'assembly-one', ranges: [{ start: dayOne('13:45'), end: dayOne('15:00') }, { start: dayOne('17:00'), end: dayOne('20:00') }] },
    { personId: 'asha', windowId: 'assembly-one', ranges: [{ start: dayOne('16:00'), end: dayOne('21:00') }] },
    { personId: 'rafael', windowId: 'assembly-two', ranges: [{ start: dayTwo('13:00'), end: dayTwo('17:00') }] },
  ],
  sessions,
  rooms: [
    { id: 'assembly-room', name: 'Assembly Room', kind: 'room', formats: ['talk', 'panel'], destination: 'Main stage' },
    { id: 'field-station', name: 'Field Station', kind: 'room', formats: ['panel', 'workshop'], destination: 'Breakout room 1' },
    { id: 'methods-lab', name: 'Methods Lab', kind: 'room', formats: ['talk', 'workshop'], destination: 'Breakout room 2' },
    { id: 'poster-gallery', name: 'Poster Gallery', kind: 'poster-hall', formats: ['poster'], destination: 'Breakout hall' },
  ],
  published: {
    blocks: [
      { id: 'opening', title: 'Opening plenary', kind: 'opening', start: dayOne('13:00'), end: dayOne('13:30') },
      { id: 'coffee', title: 'Coffee break', kind: 'break', start: dayOne('14:30'), end: dayOne('15:00') },
      { id: 'lunch', title: 'Midday break', kind: 'break', start: dayOne('16:00'), end: dayOne('17:00') },
      { id: 'closing', title: 'Closing plenary', kind: 'closing', start: dayTwo('16:00'), end: dayTwo('16:30') },
    ],
    slots: [
      { id: 'talk-first', roomId: 'assembly-room', format: 'talk', capacity: 1, start: dayOne('13:30'), end: dayOne('14:00') },
      { id: 'panel-first', roomId: 'field-station', format: 'panel', capacity: 1, start: dayOne('13:30'), end: dayOne('14:00') },
      { id: 'workshop-first', roomId: 'methods-lab', format: 'workshop', capacity: 1, start: dayOne('15:00'), end: dayOne('16:00') },
      { id: 'talk-later', roomId: 'assembly-room', format: 'talk', capacity: 1, start: dayOne('17:00'), end: dayOne('17:30') },
      { id: 'poster-first', roomId: 'poster-gallery', format: 'poster', capacity: 4, start: dayOne('18:00'), end: dayOne('19:00') },
      { id: 'talk-second-day', roomId: 'assembly-room', format: 'talk', capacity: 1, start: dayTwo('13:30'), end: dayTwo('14:00') },
      { id: 'workshop-second-day', roomId: 'methods-lab', format: 'workshop', capacity: 1, start: dayTwo('14:30'), end: dayTwo('15:15') },
    ],
  },
  draft: { blocks: [], slots: [] },
  bookings: [
    { sessionId: 'public-research', slotId: 'talk-first' },
    { sessionId: 'community-archives', slotId: 'panel-first' },
    { sessionId: 'workflow-lab', slotId: 'workshop-first' },
    { sessionId: 'metadata', slotId: 'poster-first' },
    { sessionId: 'citations', slotId: 'talk-second-day' },
  ],
  meetingUrl: '',
}

const roundtable: ForumEvent = {
  id: 'roundtable',
  title: 'Community Data Roundtable',
  description: 'A forum for communities setting the rules for how their data is collected, shared, and reused.',
  timezone: 'Europe/London',
  organizerIds: ['asha', 'rafael'],
  phase: 'gathering',
  windows: [
    { id: 'roundtable-one', label: 'Thursday afternoon', start: '2027-10-21T12:00:00Z', end: '2027-10-21T16:00:00Z' },
    { id: 'roundtable-two', label: 'Friday afternoon', start: '2027-10-22T12:00:00Z', end: '2027-10-22T16:00:00Z' },
  ],
  availability: [
    { personId: 'rafael', windowId: 'roundtable-one', ranges: [{ start: '2027-10-21T12:00:00Z', end: '2027-10-21T16:00:00Z' }] },
    { personId: 'noor', windowId: 'roundtable-one', ranges: [{ start: '2027-10-21T13:00:00Z', end: '2027-10-21T16:00:00Z' }] },
  ],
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

export const seed: { events: ForumEvent[]; profiles: Profile[] } = { events: [assembly, roundtable], profiles }
