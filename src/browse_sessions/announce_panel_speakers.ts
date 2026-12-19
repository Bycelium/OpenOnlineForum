import type { Session } from '../open_forum/model.ts'
import { speakerCreditLine } from '../propose_session/speaker_credits.ts'
import { requireValue } from '../validation.ts'

export function confirmPanelSpeakers(session: Session, actorId: string, credits: string): Session {
  requireValue(session.ownerId === actorId, 'Only the panel organizer can announce its speakers.')
  requireValue(session.format === 'panel' && session.panelSpeakers, 'This proposal is not awaiting a speaker announcement.')
  const speakerCredits = speakerCreditLine(credits)
  requireValue(speakerCredits, 'Enter at least one panel speaker.')
  const { panelSpeakers: _deferred, ...details } = session
  return { ...details, speakerCredits }
}
