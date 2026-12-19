import { slotAvailability } from '../src/share_availability/calendar.ts'
import type { Availability, AvailabilityStatus } from '../src/share_availability/model.ts'
import { applyForumCommand } from '../src/open_forum/apply_forum_command.ts'
import type { ForumData } from '../src/open_forum/data.ts'
import type { Format, Forum, Profile, Session } from '../src/open_forum/model.ts'
import { projectEditionSessions, withForumSessions } from '../src/open_forum/project_sessions.ts'
import { editionStage, isBookingOpen } from '../src/plan_edition/edition_stage.ts'
import { audienceForSlot, bookingProblem, presenterConflict, sessionBookings, sessionStatus } from '../src/claim_slot/check_booking.ts'
import { quarterHour, type Interval } from '../src/time.ts'
import { proposals } from './proposals.ts'

const forumId = 'aligned-incentives'
export const organizerId = 'simulation-organizer'

const batchSize = 10
const responseRate = 0.7
const firstNames = ['Amina', 'Clara', 'Diego', 'Hana', 'Inez', 'Jonah', 'Kai', 'Leila', 'Maya', 'Nadia', 'Ravi', 'Sofia']
const lastNames = ['Adeyemi', 'Alvarez', 'Costa', 'Das', 'Fischer', 'Hassan', 'Kim', 'Nguyen', 'Okoro', 'Patel', 'Tran', 'Wu']
const dayLength = 86_400_000
const quartersPerDay = dayLength / quarterHour

type Random = () => number

export function emptySimulation(): ForumData {
  return {
    profiles: [{ id: organizerId, name: 'Forum organizer', handle: 'organizer.example.org' }],
    availability: [],
    events: [],
    forums: [{
      id: forumId, title: 'Forum for Aligned Scientific Incentives',
      description: 'Explore peer review after publication, how scientific fields make progress, and how funders reward completed work.',
      editionIds: [], sessions: [],
    }],
  }
}

function participantNumber(id: string) {
  return Number(/^simulation-author-([1-9]\d*)$/.exec(id)?.[1] ?? 0)
}

function simulatedSessions(data: ForumData, forum: Forum) {
  const participants = new Set(data.profiles.filter(profile =>
    participantNumber(profile.id) && profile.id !== organizerId).map(profile => profile.id))
  return forum.sessions.filter(session => participants.has(session.ownerId))
}

function shuffled<T>(items: T[], random: Random) {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1))
    const current = result[index]
    result[index] = result[other]
    result[other] = current
  }
  return result
}

function upcomingAvailability(personId: string, now: number, random: Random): Availability {
  const tentative: Interval[] = []
  const calendar: Availability = { personId, ranges: [], answered: [], tentative }
  const dayStart = Math.floor(now / dayLength) * dayLength
  const nextQuarter = Math.ceil(now / quarterHour) * quarterHour
  const nextWednesday = (3 - new Date(dayStart).getUTCDay() + 7) % 7 || 7
  const preferredDay = nextWednesday + (random() < 0.65 ? 0 : 1)
  const offset = (day: number, quarter: number) => new Date(day + quarter * quarterHour).toISOString()
  const numberInRange = (min: number, max: number) => min + Math.floor(random() * (max - min + 1))
  for (let index = 0; index < 28; index++) {
    const day = dayStart + index * dayLength
    const firstQuarter = Math.max(0, (nextQuarter - day) / quarterHour)
    const preferred = index === preferredDay
    if (firstQuarter >= quartersPerDay || (!preferred && random() < 0.12)) continue
    calendar.answered.push({ start: offset(day, firstQuarter), end: offset(day, quartersPerDay) })

    const weekday = new Date(day).getUTCDay()
    const popular = weekday === 3 || weekday === 4
    const weekend = weekday === 0 || weekday === 6
    const availabilityChance = popular ? 0.9 : weekend ? 0.28 : 0.58
    if (!preferred && random() >= availabilityChance) continue
    const start = popular ? numberInRange(48, 54) : numberInRange(32, 72)
    const end = start + (popular ? numberInRange(16, 20) : numberInRange(8, 16))
    if (end <= firstQuarter) continue
    const range = { start: offset(day, Math.max(start, firstQuarter)), end: offset(day, end) }
    if (!preferred && random() < 0.16) tentative.push(range)
    else calendar.ranges.push(range)
  }
  return calendar
}

function nextProposal(format: Format, occupiedTitles: Set<string>, random: Random) {
  const choices = shuffled(proposals[format], random)
  const unused = choices.find(choice => !occupiedTitles.has(choice.title))
  if (unused) return unused
  const template = choices[0]
  let version = 2
  while (occupiedTitles.has(`${template.title} (case ${version})`)) version++
  return { ...template, title: `${template.title} (case ${version})` }
}

function newInterests(profiles: Profile[], added: Session[], existing: Session[], random: Random) {
  const popular = new Set(shuffled(added, random).slice(0, 2).map(session => session.id))
  const candidates = [...added, ...existing]
  const interests = new Map<string, string[]>()
  for (const profile of profiles) {
    const bookmarks = candidates.filter(session => session.ownerId !== profile.id).map(session => ({
      session,
      interest: random() + (popular.has(session.id) ? 0.5 : 0),
    })).sort((left, right) => right.interest - left.interest).slice(0, 2 + Math.floor(random() * 4))
    for (const { session } of bookmarks) {
      const interested = interests.get(session.id) ?? []
      interested.push(profile.id)
      interests.set(session.id, interested)
    }
  }
  return interests
}

export function addParticipants(data: ForumData, now = Date.now(), random = Math.random): ForumData {
  const forum = data.forums.find(item => item.id === forumId)
  if (!forum) return data

  const lastNumber = data.profiles.reduce((highest, profile) => Math.max(highest, participantNumber(profile.id)), 0)
  const firstNumber = Math.ceil(lastNumber / batchSize) * batchSize + 1
  const occupiedNames = new Set(data.profiles.map(profile => profile.name))
  const names = shuffled(firstNames.flatMap(first => lastNames.map(last => `${first} ${last}`))
    .filter(name => !occupiedNames.has(name)), random)
  const profiles = Array.from({ length: batchSize }, (_, index) => {
    const number = firstNumber + index
    return {
      id: `simulation-author-${number}`,
      name: names[index] ?? `${firstNames[index]} ${lastNames[index]} (${number})`,
      handle: `participant-${number}.example.org`,
    }
  })
  const occupiedTitles = new Set(forum.sessions.map(session => session.title))
  const formats = shuffled<Format>(['talk', 'talk', 'talk', 'panel', 'panel', 'workshop', 'workshop', 'workshop', 'poster', 'poster'], random)
  const added = formats.map((format, index): Session => {
    const ownerId = profiles[index].id
    const template = nextProposal(format, occupiedTitles, random)
    occupiedTitles.add(template.title)
    return {
      id: `simulation-proposal-${firstNumber + index}`, ...template, ownerId, format,
      speakerCredits: '', ...(format === 'panel' ? { panelSpeakers: 'later' as const } : {}),
      interested: [ownerId], comments: [],
    }
  })
  const editions = data.events.filter(edition => forum.editionIds.includes(edition.id))
  const prior = simulatedSessions(data, forum).filter(session => sessionStatus(sessionBookings(editions, session.id), now) !== 'Past')
  const interests = newInterests(profiles, added, prior, random)
  const sessions = [...forum.sessions, ...added].map(session => {
    const interested = interests.get(session.id)
    return interested ? { ...session, interested: [...session.interested, ...interested] } : session
  })
  return projectEditionSessions({
    ...data,
    profiles: [...data.profiles, ...profiles],
    availability: [...data.availability, ...profiles.map(profile => upcomingAvailability(profile.id, now, random))],
    forums: data.forums.map(item => item === forum ? { ...item, sessions } : item),
  })
}

function context(data: ForumData, editionId: string) {
  const forum = data.forums.find(item => item.id === forumId && item.editionIds.includes(editionId))
  const storedEdition = data.events.find(item => item.id === editionId)
  if (!forum || !storedEdition) return null
  const edition = withForumSessions(storedEdition, forum)
  const editions = data.events.filter(item => forum.editionIds.includes(item.id))
    .map(item => item === storedEdition ? edition : item)
  return { forum, edition, editions }
}

const availabilityRank: Record<AvailabilityStatus, number> = { available: 3, maybe: 2, unknown: 1, unavailable: 0 }

function respond(data: ForumData, planning: NonNullable<ReturnType<typeof context>>, session: Session,
  now: number, random: Random): ForumData {
  const { edition, editions } = planning
  const rooms = new Map(edition.rooms.map(room => [room.id, room]))
  const futureCompatibleSlots = edition.published.slots.filter(slot => {
    const room = rooms.get(slot.roomId)
    return Date.parse(slot.start) >= now && slot.format === session.format && room?.formats.includes(slot.format) &&
      (room.kind === 'poster-hall') === (slot.format === 'poster')
  })
  let suitableTimeIsFull = false
  const choices = futureCompatibleSlots.flatMap(slot => {
    const status = slotAvailability(data.availability, session.ownerId, slot)
    if (status === 'unavailable') return []
    if (bookingProblem(edition, session.ownerId, session.id, slot.id, now, editions)) {
      const full = edition.bookings.filter(booking => booking.slotId === slot.id && !booking.missed).length >= slot.capacity
      if (full && !editions.some(item => presenterConflict(item, session, slot, now))) {
        suitableTimeIsFull = true
      }
      return []
    }
    const audience = audienceForSlot(edition, data.availability, session.id, slot.id, now, editions)
    return [{
      slot, status, availability: availabilityRank[status],
      clashes: audience.clashing, demand: 2 * audience.full + audience.partial + 0.5 * audience.maybe,
      tieBreak: random(),
    }]
  }).sort((left, right) => right.availability - left.availability || left.clashes - right.clashes ||
    right.demand - left.demand || left.tieBreak - right.tieBreak)

  const best = choices[0]
  if (best) {
    if (best.status !== 'available') {
      const range = { start: best.slot.start, end: best.slot.end }
      data = applyForumCommand(data, null, session.ownerId, { type: 'edit-availability', ranges: [range], status: 'available' }, now)
    }
    return applyForumCommand(data, edition.id, session.ownerId,
      { type: 'book', sessionId: session.id, slotId: best.slot.id, unplannedOnly: true }, now)
  }

  if (edition.slotRequests?.some(request => request.personId === session.ownerId)) return data
  return applyForumCommand(data, edition.id, session.ownerId,
    { type: 'request-slots', sessionId: session.id, choice: suitableTimeIsFull ? 'rooms' : 'time' }, now)
}

function invitationResponses(data: ForumData, planning: NonNullable<ReturnType<typeof context>>, now: number, random: Random) {
  const { forum, edition, editions } = planning
  const sessions = simulatedSessions(data, forum)
  const bookedIds = new Set(edition.bookings.filter(booking => !booking.missed).map(booking => booking.sessionId))
  const booked = new Set(sessions.filter(session => bookedIds.has(session.id)).map(session => session.ownerId))
  const requests = new Map(edition.slotRequests?.map(request => [request.personId, request]))
  const unplanned = new Map<string, Session>()
  for (const session of sessions) {
    const preferred = !unplanned.has(session.ownerId) || requests.get(session.ownerId)?.sessionId === session.id
    if (!booked.has(session.ownerId) && preferred &&
      sessionStatus(sessionBookings(editions, session.id), now) === 'Unplanned') {
      unplanned.set(session.ownerId, session)
    }
  }

  const retries = [...unplanned.values()].filter(session => requests.has(session.ownerId))
  const otherAuthors = shuffled([...unplanned.values()].filter(session => !requests.has(session.ownerId)), random)
  const responseTarget = Math.round((unplanned.size + booked.size) * responseRate)
  const newResponses = Math.max(0, responseTarget - booked.size - retries.length)
  // A first programme with only talk slots should still attract some proposals.
  const talks = !booked.size && !retries.length
    ? otherAuthors.filter(session => session.format === 'talk').slice(0, Math.min(2, newResponses)) : []
  const others = otherAuthors.filter(session => !talks.includes(session)).slice(0, newResponses - talks.length)
  return [...shuffled(retries, random), ...shuffled([...talks, ...others], random)]
}

export function respondToInvitations(data: ForumData, editionId: string, now = Date.now(), random = Math.random): ForumData {
  const planning = context(data, editionId)
  if (!planning || !isBookingOpen(planning.edition, now)) return data

  for (const session of invitationResponses(data, planning, now, random)) {
    data = respond(data, context(data, editionId)!, session, now, random)
  }
  return data
}

interface ClashingPair {
  firstTitle: string
  secondTitle: string
  sharedPeople: number
}

function clashingPairs(data: ForumData, planning: NonNullable<ReturnType<typeof context>>, simulated: Set<string>) {
  const { edition, editions } = planning
  const titles = new Map(edition.sessions.map(session => [session.id, session.title]))
  const pairs = new Map<string, ClashingPair>()
  for (const booking of edition.bookings) {
    if (booking.missed || !titles.has(booking.sessionId)) continue
    const audience = audienceForSlot(edition, data.availability, booking.sessionId, booking.slotId, Number.NEGATIVE_INFINITY, editions)
    for (const conflict of audience.conflicts) {
      if (!simulated.has(booking.sessionId) && !simulated.has(conflict.sessionId)) continue
      const key = JSON.stringify([booking.sessionId, conflict.sessionId].sort())
      if (pairs.has(key)) continue
      pairs.set(key, { firstTitle: titles.get(booking.sessionId)!, secondTitle: conflict.title, sharedPeople: conflict.count })
    }
  }
  return [...pairs.values()]
}

export function simulationResults(data: ForumData, editionId: string, now = Date.now()) {
  const planning = context(data, editionId)
  const empty = { invited: 0, responded: 0, booked: 0, needTime: 0, needRoom: 0, clashes: 0, clashingPairs: [] as ClashingPair[] }
  if (!planning || editionStage(planning.edition, now) === 'draft') return empty

  const { forum, edition, editions } = planning
  const simulated = simulatedSessions(data, forum)
  const bookedIds = new Set(edition.bookings.filter(booking => !booking.missed).map(booking => booking.sessionId))
  const booked = new Set(simulated.filter(session => bookedIds.has(session.id)).map(session => session.ownerId))
  const invited = new Set(simulated.filter(session => booked.has(session.ownerId) ||
    sessionStatus(sessionBookings(editions, session.id), now) === 'Unplanned').map(session => session.ownerId))
  const requests = (edition.slotRequests ?? []).filter(request => invited.has(request.personId) && !booked.has(request.personId))
  const needTime = requests.filter(request => request.choice === 'time').length
  const needRoom = requests.filter(request => request.choice === 'rooms').length
  const clashes = clashingPairs(data, planning, new Set(simulated.map(session => session.id)))
  return {
    invited: invited.size, responded: booked.size + needTime + needRoom, booked: booked.size, needTime, needRoom,
    clashes: clashes.length, clashingPairs: clashes,
  }
}
