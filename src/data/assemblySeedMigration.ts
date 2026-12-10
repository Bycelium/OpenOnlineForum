import type { GlobalBlock, Interval } from '../core/model.ts'
import type { ConferenceData } from '../core/forumPlanning.ts'
import { contains } from '../core/time.ts'

// Original Open Science Assembly copy and both generations of prior room names.
const originalAssembly = {
  title: 'Open Science Assembly',
  description: 'A working meeting on reproducible research, shared infrastructure, and the communities that sustain them.',
  meetingUrl: '',
  sessions: [
    {
      id: 'public-research', title: 'Research that others can run',
      description: 'A case study in turning a one-off analysis into a reproducible research package. We’ll trace the choices that made a climate dataset and its processing pipeline usable by another lab.',
      comment: {
        id: 'availability-note', personId: 'jules', createdAt: '2027-08-09T15:30:00Z',
        text: 'I’d like to hear how the team handled versioning for the input datasets.',
      },
    },
    {
      id: 'community-archives', title: 'Who maintains the open record?',
      description: 'Repository maintainers and community archivists discuss what it takes to preserve research data after a grant ends, and how institutions can share that responsibility.',
    },
    {
      id: 'workflow-lab', title: 'Build a reproducible workflow',
      description: 'Bring a small analysis script. We’ll work through a sequence of practical steps for pinning dependencies, recording inputs, and checking whether someone else can repeat the run.',
    },
    {
      id: 'metadata', title: 'Community metadata in the wild',
      description: 'A visual comparison of metadata choices made by community biodiversity projects and their impact on reuse across regional collections.',
    },
    {
      id: 'citations', title: 'Citing software across disciplines',
      description: 'An analysis of software citations across published research and a proposal for making contribution and reuse easier to track.',
    },
    {
      id: 'data-stewards', title: 'A playbook for data stewards',
      description: 'Work in small groups to design a workable handoff checklist for a real research dataset, covering consent, documentation, maintenance, and access.',
    },
  ],
  rooms: [
    { id: 'assembly-room', names: ['Assembly Room', 'Main'] },
    { id: 'field-station', names: ['Field Station', 'Panel 1'] },
    { id: 'methods-lab', names: ['Methods Lab', 'Panel 2'] },
    { id: 'poster-gallery', names: ['Poster Gallery', 'Panel 3'] },
  ],
  blocks: [
    { id: 'opening', kind: 'opening', title: 'Opening plenary' },
    { id: 'closing', kind: 'closing', title: 'Closing plenary' },
  ],
}
const previousAssemblyDescription = 'Explore peer review after publication, how to tell whether a field has made progress, and how scientific work can earn funding. Bring an idea or an experiment you’re already running, or join to listen and discuss.'

type ConferenceEvent = ConferenceData['events'][number]
type TitleAndDescription = Pick<ConferenceEvent, 'title' | 'description'>

function refreshText(saved: TitleAndDescription, original: TitleAndDescription, current: TitleAndDescription): void {
  if (saved.title === original.title) saved.title = current.title
  if (saved.description === original.description) saved.description = current.description
}

type TimedItem = Interval & { id: string }

function matchesPublishedItem(a: TimedItem, b: TimedItem): boolean {
  return a.id === b.id && Date.parse(a.start) === Date.parse(b.start) && Date.parse(a.end) === Date.parse(b.end)
}

function addBookingExample(assembly: ConferenceEvent, current: ConferenceEvent): void {
  if (assembly.phase !== 'booking' || assembly.title !== current.title || assembly.description !== current.description ||
      assembly.draft.slots.length || assembly.draft.blocks.length) return

  const session = current.sessions.find(item => item.id === 'replication-credit')
  const slot = current.published.slots.find(item => item.id === 'talk-second-day-parallel')
  if (!session || !slot || assembly.sessions.some(item => item.id === session.id) ||
      assembly.bookings.some(booking => booking.sessionId === session.id || booking.slotId === slot.id)) return

  // Both versions of the prior demo shipped the same published times and rooms.
  const priorSlots = current.published.slots.filter(item => item.id !== slot.id)
  const published = assembly.published
  if (published.slots.length !== priorSlots.length || published.blocks.length !== current.published.blocks.length ||
      !priorSlots.every(expected => published.slots.some(item => matchesPublishedItem(item, expected) &&
        item.roomId === expected.roomId && item.format === expected.format && item.capacity === expected.capacity)) ||
      !current.published.blocks.every(expected => published.blocks.some(item => matchesPublishedItem(item, expected) &&
        item.kind === expected.kind))) return

  const room = assembly.rooms.find(item => item.id === slot.roomId)
  if (room?.kind !== 'room' || !room.formats.includes(slot.format) || !assembly.windows.some(window => contains(window, slot))) return

  assembly.sessions.push(structuredClone(session))
  assembly.published.slots.push(structuredClone(slot))
}

// Update saved Assembly defaults that still match the original seed.
export function refreshAssemblyDefaults(saved: ConferenceEvent[], seed: ConferenceEvent[]): void {
  const assembly = saved.find(event => event.id === 'assembly')
  const current = seed.find(event => event.id === 'assembly')
  if (!assembly || !current) return

  for (const original of originalAssembly.rooms) {
    const room = assembly.rooms.find(item => item.id === original.id)
    const replacement = current.rooms.find(item => item.id === original.id)
    if (room && replacement && original.names.includes(room.name)) room.name = replacement.name
  }

  refreshText(assembly, originalAssembly, current)
  if (assembly.description === previousAssemblyDescription) assembly.description = current.description
  if (assembly.phase === 'live') return

  if (assembly.meetingUrl === originalAssembly.meetingUrl) assembly.meetingUrl = current.meetingUrl
  for (const original of originalAssembly.sessions) {
    const session = assembly.sessions.find(item => item.id === original.id)
    const replacement = current.sessions.find(item => item.id === original.id)
    if (!session || !replacement) continue
    refreshText(session, original, replacement)

    const originalComment = original.comment
    if (originalComment) {
      const comment = session.comments.find(item => item.id === originalComment.id &&
        item.personId === originalComment.personId && item.createdAt === originalComment.createdAt)
      const newComment = replacement.comments.find(item => item.id === originalComment.id)
      if (comment?.text === originalComment.text && newComment) comment.text = newComment.text
    }
  }

  for (const original of originalAssembly.blocks) {
    const matches = (block: GlobalBlock) => block.id === original.id && block.kind === original.kind
    const block = assembly.published.blocks.find(matches)
    const replacement = current.published.blocks.find(matches)
    if (block?.title === original.title && replacement) block.title = replacement.title
  }

  addBookingExample(assembly, current)
}
