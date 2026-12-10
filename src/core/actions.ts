import { formats } from './model.ts'
import type { Availability, AvailabilityEdit, Command, EventCommand, Format, Forum, ForumCommand, ForumData, ForumEvent, Interval, Phase, Round, Session, Slot } from './model.ts'
import { canSetForumInterest, projectEditionSessions } from './forumPlanning.ts'
import { checkInterval, contains, isUtcDateRange, mergeIntervals, overlaps } from './time.ts'

function requireValue(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

function nonempty(value: string, label: string): string {
  const text = value.trim()
  requireValue(text, `Enter ${label}.`)
  return text
}

function allowedPhase(event: ForumEvent, ...phases: Phase[]): void {
  requireValue(phases.includes(event.phase), 'This action is unavailable in the current phase.')
}

function findSession(event: ForumEvent, id: string): Session {
  const session = event.sessions.find(s => s.id === id)
  requireValue(session, 'Session does not exist in this event.')
  return session
}

function validFormat(format: Format): void {
  requireValue(formats.includes(format), 'Choose a supported session format.')
}

function proposal(author: string, fields: Pick<Session, 'title' | 'description' | 'format' | 'speakers'>): Session {
  validFormat(fields.format)
  return {
    id: crypto.randomUUID(), ownerId: author,
    title: nonempty(fields.title, 'a session title'), description: nonempty(fields.description, 'a session description'),
    format: fields.format,
    speakers: [...new Set(fields.speakers.map(id => nonempty(id, 'a speaker')))].filter(id => id !== author),
    interested: [], comments: [],
  }
}

function withInterest(session: Session, personId: string): Session {
  const interested = session.interested.includes(personId)
    ? session.interested.filter(id => id !== personId) : [...session.interested, personId]
  return { ...session, interested }
}

function withComment(session: Session, personId: string, text: string): Session {
  const comment = { id: crypto.randomUUID(), personId, text: nonempty(text, 'a comment'), createdAt: new Date().toISOString() }
  return { ...session, comments: [...session.comments, comment] }
}

function checkRoomSlot(event: ForumEvent, slot: Slot): void {
  const room = event.rooms.find(r => r.id === slot.roomId)
  requireValue(room, 'Select a room for every slot.')
  validFormat(slot.format)
  requireValue(room.formats.includes(slot.format), `${room.name} does not support this format.`)
  requireValue(Number.isSafeInteger(slot.capacity) && slot.capacity >= 1, 'Capacity must be a positive whole number.')
  if (slot.format !== 'poster') requireValue(slot.capacity === 1, 'Each talk, panel or workshop slot holds one session.')
}

function validateItems(event: ForumEvent, round: Round): void {
  const ids = new Set<string>()
  for (const item of [...round.slots, ...round.blocks]) {
    requireValue(item.id.trim() && !ids.has(item.id), 'Every programme item needs a unique ID.')
    ids.add(item.id)
    checkInterval(item)
    requireValue(event.windows.some(window => contains(window, item)), 'Every programme item must fit in a proposed window.')
  }
  for (const slot of round.slots) checkRoomSlot(event, slot)
  for (const block of round.blocks) {
    requireValue(['opening', 'closing', 'plenary', 'break'].includes(block.kind), 'Choose a global block type.')
    nonempty(block.title, 'a title for every global block')
  }
}

export function mainRoom(event: ForumEvent) {
  return event.rooms.find(room => room.kind === 'room')
}

export function roomsRequiringDestinations(event: ForumEvent) {
  const ids = new Set(event.published.slots.map(slot => slot.roomId))
  const main = mainRoom(event)
  if (main) ids.add(main.id)
  return ids
}

function validateProgramme(event: ForumEvent, round: Round): void {
  validateItems(event, round)
  requireValue(round.slots.length, 'Add at least one bookable slot.')
  const openings = round.blocks.filter(b => b.kind === 'opening')
  const closings = round.blocks.filter(b => b.kind === 'closing')
  requireValue(openings.length === 1 && closings.length === 1, 'Include exactly one opening and one closing plenary.')
  const all = [...round.slots, ...round.blocks]
  for (const block of round.blocks) {
    requireValue(!all.some(other => other.id !== block.id && overlaps(block, other)),
      `Global block “${block.title}” overlaps another programme item.`)
  }
  for (const slot of round.slots) {
    requireValue(!round.slots.some(other => slot.id !== other.id && slot.roomId === other.roomId && overlaps(slot, other)),
      'Two slots overlap in the same room.')
  }
  requireValue(all.every(item => Date.parse(openings[0].start) <= Date.parse(item.start) &&
    Date.parse(closings[0].end) >= Date.parse(item.end)), 'The opening must come first and the closing must come last.')
}

function publishedRound(event: ForumEvent): Round {
  requireValue(event.draft.slots.length + event.draft.blocks.length > 0, 'The draft is empty.')
  if (event.phase === 'planning') return event.draft
  const existingClose = event.published.blocks.find(b => b.kind === 'closing')
  requireValue(existingClose, 'The published programme needs a closing plenary.')
  const proposedClose = event.draft.blocks.filter(b => b.kind === 'closing')
  requireValue(proposedClose.length <= 1, 'Include a single closing plenary.')
  const blocks = [...event.published.blocks, ...event.draft.blocks].filter(b => b.kind !== 'closing')
  const slots = [...event.published.slots, ...event.draft.slots]
  let close = existingClose
  if (proposedClose.length) {
    close = { ...proposedClose[0], id: existingClose.id }
    requireValue(Date.parse(close.start) >= Date.parse(existingClose.start), 'Keep the closing plenary at or after its published start.')
  } else {
    const latest = Math.max(...[...slots, ...blocks].map(item => Date.parse(item.end)))
    if (latest > Date.parse(close.start)) {
      const duration = Date.parse(close.end) - Date.parse(close.start)
      close = { ...close, start: new Date(latest).toISOString(), end: new Date(latest + duration).toISOString() }
    }
  }
  return { slots, blocks: [...blocks, close] }
}

export function bookingProblem(event: ForumEvent, actorId: string | null, sessionId: string, slotId: string): string | null {
  if (!actorId) return 'Sign in to book a slot.'
  if (event.phase !== 'booking' && event.phase !== 'extension') return 'Booking is closed.'
  const session = event.sessions.find(s => s.id === sessionId)
  if (!session || session.ownerId !== actorId) return 'Only the session owner can book or move this session.'
  const slot = event.published.slots.find(s => s.id === slotId)
  if (!slot) return 'Select a published slot.'
  if (slot.format !== session.format) return 'This slot uses another session format.'
  const others = event.bookings.filter(b => b.sessionId !== sessionId)
  if (others.filter(b => b.slotId === slotId).length >= slot.capacity) return 'This slot is full.'
  const presenters = new Set([session.ownerId, ...session.speakers])
  for (const booking of others) {
    const otherSlot = event.published.slots.find(s => s.id === booking.slotId)
    const other = event.sessions.find(s => s.id === booking.sessionId)
    if (other && otherSlot && overlaps(slot, otherSlot) && [other.ownerId, ...other.speakers].some(p => presenters.has(p)))
      return `A presenter is already booked for “${other.title}”.`
  }
  return null
}

export function availabilityParticipants(event: ForumEvent): string[] {
  return [...new Set([...event.organizerIds, ...event.availabilityRespondents, ...event.sessions.flatMap(session =>
    [session.ownerId, ...session.speakers, ...session.interested, ...session.comments.map(comment => comment.personId)])])]
}

export function availabilityForInterval(availability: Availability[], interval: Interval, personIds: string[]) {
  const counts = { full: 0, partial: 0, unavailable: 0, unknown: 0 }
  for (const id of new Set(personIds)) {
    const calendar = availability.find(item => item.personId === id)
    if (calendar?.ranges.some(range => contains(range, interval))) counts.full++
    else if (calendar?.ranges.some(range => overlaps(range, interval))) counts.partial++
    else if (calendar?.answered.some(range => contains(range, interval))) counts.unavailable++
    else counts.unknown++
  }
  return counts
}

export function applyAvailabilityEdit(ranges: Interval[], edit: AvailabilityEdit) {
  if (edit.available) return mergeIntervals([...ranges, ...edit.ranges])

  return edit.ranges.reduce((remaining, removed) => remaining.flatMap(range => {
    if (!overlaps(removed, range)) return [range]
    const kept: Interval[] = []
    if (Date.parse(range.start) < Date.parse(removed.start)) kept.push({ start: range.start, end: removed.start })
    if (Date.parse(range.end) > Date.parse(removed.end)) kept.push({ start: removed.end, end: range.end })
    return kept
  }), mergeIntervals(ranges))
}

export function audienceForSlot(event: ForumEvent, availability: Availability[], sessionId: string, slotId: string) {
  const session = findSession(event, sessionId)
  const slot = event.published.slots.find(s => s.id === slotId)
  requireValue(slot, 'Select a published slot.')
  const counts = availabilityForInterval(availability, slot, session.interested)
  const clashing = new Set<string>()
  const interested = new Set(session.interested)
  const conflicts: { sessionId: string; title: string; count: number }[] = []
  for (const booking of event.bookings) {
    if (booking.sessionId === sessionId || booking.slotId === slotId) continue
    const bookedSlot = event.published.slots.find(s => s.id === booking.slotId)
    if (!bookedSlot || !overlaps(slot, bookedSlot)) continue
    const booked = findSession(event, booking.sessionId)
    const shared = [...new Set(booked.interested)].filter(id => interested.has(id))
    if (shared.length) {
      conflicts.push({ sessionId: booked.id, title: booked.title, count: shared.length })
      shared.forEach(id => clashing.add(id))
    }
  }
  return { ...counts, clashing: clashing.size, conflicts }
}

function meetingLink(value: string): string {
  const url = URL.parse(value.trim())
  requireValue(url && ['https:', 'http:'].includes(url.protocol) && url.hostname,
    'Enter an HTTP or HTTPS meeting URL.')
  return url.href
}

function replaceForum(data: ForumData, updated: Forum): ForumData {
  return projectEditionSessions({ ...data, forums: data.forums.map(forum => forum.id === updated.id ? updated : forum) })
}

function runForumCommand(data: ForumData, actorId: string | null, command: ForumCommand): ForumData {
  requireValue(actorId && data.profiles.some(profile => profile.id === actorId), 'Sign in to make changes.')
  const forum = data.forums.find(item => item.id === command.forumId)
  requireValue(forum, 'This forum is unavailable.')
  switch (command.type) {
    case 'forum-submit':
      return replaceForum(data, { ...forum, sessions: [...forum.sessions, proposal(actorId, command)] })
    case 'forum-interest':
    case 'forum-comment': {
      const session = forum.sessions.find(item => item.id === command.sessionId)
      requireValue(session, 'Session does not exist in this forum.')
      if (command.type === 'forum-interest') {
        requireValue(canSetForumInterest(forum, data.events, session.id), 'Interest is closed for this proposal’s editions.')
      }
      const updated = command.type === 'forum-interest' ? withInterest(session, actorId) : withComment(session, actorId, command.text)
      return replaceForum(data, { ...forum, sessions: forum.sessions.map(item => item === session ? updated : item) })
    }
    case 'enroll-session': {
      const edition = data.events.find(item => item.id === command.editionId && forum.editionIds.includes(item.id))
      requireValue(edition, 'Choose an edition of this forum.')
      allowedPhase(edition, 'gathering', 'planning', 'booking', 'extension')
      const session = forum.sessions.find(item => item.id === command.sessionId)
      requireValue(session, 'Choose a proposal from this forum.')
      requireValue(session.ownerId === actorId, 'Only the proposal owner can choose an edition.')
      requireValue(!edition.sessionIds.includes(session.id), 'This proposal is already in the edition.')
      const updated = { ...edition, sessionIds: [...edition.sessionIds, session.id] }
      return projectEditionSessions({ ...data, events: data.events.map(item => item === edition ? updated : item) })
    }
  }

  requireValue(forum.organizerIds.includes(actorId), 'Only a forum organizer can make this change.')
  if (command.type === 'set-session-target') {
    requireValue(Number.isSafeInteger(command.target) && command.target > 0, 'Enter a positive whole number of sessions.')
    return replaceForum(data, { ...forum, sessionTarget: command.target })
  }

  const id = nonempty(command.id, 'an edition ID')
  requireValue(!data.events.some(item => item.id === id), 'This edition already exists.')
  const edition: ForumEvent = {
    id, title: nonempty(command.title, 'an edition name'), description: '', phase: 'gathering', organizerIds: [...forum.organizerIds],
    windows: [], availabilityRespondents: [], sessions: [], sessionIds: [], rooms: [],
    published: { slots: [], blocks: [] }, draft: { slots: [], blocks: [] }, bookings: [], meetingUrl: '',
  }
  return replaceForum({ ...data, events: [...data.events, edition] }, { ...forum, editionIds: [...forum.editionIds, id] })
}

export function applyForumCommand(data: ForumData, eventId: string | null, actorId: string | null, command: Command): ForumData {
  if ('forumId' in command) return runForumCommand(data, actorId, command)
  const event = data.events.find(item => item.id === eventId)
  requireValue(event, 'This event is unavailable.')

  if (command.type === 'edit-availability') {
    requireValue(actorId && data.profiles.some(profile => profile.id === actorId), 'Sign in to edit your availability.')
    requireValue(command.ranges.length, 'Choose at least one time to edit.')
    const ranges = command.ranges.map(({ start, end }) => ({ start, end }))
    ranges.forEach(checkInterval)

    const previous = data.availability.find(item => item.personId === actorId)
    const calendar: Availability = {
      personId: actorId,
      ranges: applyAvailabilityEdit(previous?.ranges ?? [], { ranges, available: command.available }),
      answered: mergeIntervals([...(previous?.answered ?? []), ...ranges]),
    }
    const availability = previous
      ? data.availability.map(item => item.personId === actorId ? calendar : item)
      : [...data.availability, calendar]
    const events = event.availabilityRespondents.includes(actorId) ? data.events : data.events.map(item =>
      item === event ? { ...event, availabilityRespondents: [...event.availabilityRespondents, actorId] } : item)
    return { ...data, availability, events }
  }

  const next = applyCommand(event, actorId, command)
  return { ...data, events: data.events.map(item => item === event ? next : item) }
}

export function applyCommand(event: ForumEvent, actorId: string | null, command: EventCommand): ForumEvent {
  requireValue(actorId, 'Sign in to make changes.')
  switch (command.type) {
    case 'book': {
      const message = bookingProblem(event, actorId, command.sessionId, command.slotId)
      if (message) throw new Error(message)
      const bookings = event.bookings.filter(b => b.sessionId !== command.sessionId)
      requireValue(!command.unplannedOnly || bookings.length === event.bookings.length, 'This session already has a slot.')
      return { ...event, bookings: [...bookings, { sessionId: command.sessionId, slotId: command.slotId }] }
    }
    case 'release': {
      allowedPhase(event, 'booking', 'extension')
      requireValue(findSession(event, command.sessionId).ownerId === actorId, 'Only the owner can release this booking.')
      return { ...event, bookings: event.bookings.filter(b => b.sessionId !== command.sessionId) }
    }
  }

  requireValue(event.organizerIds.includes(actorId), 'Only an organizer can make this change.')
  switch (command.type) {
    case 'window': {
      allowedPhase(event, 'gathering', 'planning', 'extension')
      const window = { ...command.window, label: nonempty(command.window.label, 'a window label') }
      nonempty(window.id, 'a window ID')
      checkInterval(window)
      requireValue(!window.dateOnly || isUtcDateRange(window), 'A date period must cover whole UTC dates.')
      const saved = event.windows.find(w => w.id === window.id)
      if (saved) {
        const scheduled = [...event.published.slots, ...event.published.blocks, ...event.draft.slots, ...event.draft.blocks]
          .some(item => contains(saved, item))
        if (scheduled) requireValue(Date.parse(saved.start) === Date.parse(window.start) &&
          Date.parse(saved.end) === Date.parse(window.end), 'A window with programme items must keep its times.')
      }
      return { ...event, windows: [...event.windows.filter(w => w.id !== window.id), window] }
    }
    case 'room': {
      allowedPhase(event, 'gathering', 'planning', 'extension')
      const room = { ...command.room, name: nonempty(command.room.name, 'a room name'),
        formats: [...new Set(command.room.formats)], destination: command.room.destination.trim() }
      nonempty(room.id, 'a room ID')
      requireValue(room.kind === 'room' || room.kind === 'poster-hall', 'Choose a room type.')
      requireValue(room.formats.length, 'Enable at least one format for the room.')
      room.formats.forEach(validFormat)
      requireValue(room.kind === 'poster-hall'
        ? room.formats.every(f => f === 'poster') : !room.formats.includes('poster'),
      'Use a poster hall for posters and a standard room for other formats.')
      const old = event.rooms.find(r => r.id === room.id)
      if (old && (event.published.slots.length || event.published.blocks.length) && roomsRequiringDestinations(event).has(room.id)) {
        requireValue(room.name === old.name && room.kind === old.kind && room.formats.length === old.formats.length &&
          room.formats.every(f => old.formats.includes(f)), 'A published room must keep its name, type and formats.')
      }
      const rooms = old ? event.rooms.map(r => r.id === room.id ? room : r) : [...event.rooms, room]
      const updated = { ...event, rooms }
      event.draft.slots.filter(s => s.roomId === room.id).forEach(s => checkRoomSlot(updated, s))
      return updated
    }
    case 'begin-planning':
      allowedPhase(event, 'gathering')
      requireValue(event.windows.length, 'Propose a time window first.')
      return { ...event, phase: 'planning' }
    case 'begin-extension':
      allowedPhase(event, 'booking')
      return { ...event, phase: 'extension' }
    case 'end-empty-extension':
      allowedPhase(event, 'extension')
      requireValue(!event.draft.slots.length && !event.draft.blocks.length, 'Remove the draft programme items before ending the round.')
      return { ...event, phase: 'booking' }
    case 'draft': {
      allowedPhase(event, 'planning', 'extension')
      validateItems(event, command.round)
      return { ...event, draft: structuredClone(command.round) }
    }
    case 'publish': {
      allowedPhase(event, 'planning', 'extension')
      const published = publishedRound(event)
      validateProgramme(event, published)
      return { ...event, phase: 'booking', published, draft: { slots: [], blocks: [] } }
    }
    case 'map-room': {
      allowedPhase(event, 'gathering', 'planning', 'booking', 'extension')
      requireValue(event.rooms.some(r => r.id === command.roomId), 'Select a room in this event.')
      const destination = command.destination.trim()
      return { ...event, rooms: event.rooms.map(r => r.id === command.roomId ? { ...r, destination } : r) }
    }
    case 'meeting': {
      allowedPhase(event, 'gathering', 'planning', 'booking', 'extension')
      return { ...event, meetingUrl: meetingLink(command.url) }
    }
    case 'freeze': {
      allowedPhase(event, 'booking')
      meetingLink(event.meetingUrl)
      const destinations = new Map<string, string>()
      for (const id of roomsRequiringDestinations(event)) {
        const room = event.rooms.find(r => r.id === id)
        requireValue(room && room.destination.trim(), `Set a breakout destination for ${room?.name ?? 'each room'}.`)
        destinations.set(id, room.destination.trim().toLowerCase())
      }
      const bookedIds = new Set(event.bookings.map(b => b.slotId))
      const occupied = event.published.slots.filter(s => bookedIds.has(s.id))
      for (const [index, slot] of occupied.entries()) {
        const conflict = occupied.slice(index + 1).find(other => other.roomId !== slot.roomId &&
          destinations.get(slot.roomId) === destinations.get(other.roomId) && overlaps(slot, other))
        if (conflict) {
          const room = event.rooms.find(r => r.id === slot.roomId)!
          throw new Error(`Two simultaneous sessions use breakout destination “${room.destination}”. Assign separate destinations.`)
        }
      }
      return { ...event, phase: 'live' }
    }
  }
}
