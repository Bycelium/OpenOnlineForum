import { deferredPanelSpeakerStatuses, validFormat } from '../open_forum/model.ts'
import type { Session, SessionProposal } from '../open_forum/model.ts'
import { nonempty, requireValue } from '../validation.ts'
import { speakerCreditLine } from './speaker_credits.ts'

export function createProposal(author: string, fields: SessionProposal): Session {
  validFormat(fields.format)
  const { panelSpeakers } = fields
  const speakerCredits = speakerCreditLine(fields.speakerCredits)
  if (panelSpeakers !== undefined) {
    requireValue(fields.format === 'panel' && deferredPanelSpeakerStatuses.includes(panelSpeakers), 'Choose a supported panel speaker status.')
    requireValue(!speakerCredits, 'Publish speaker names when you announce them.')
  }
  return {
    id: crypto.randomUUID(), ownerId: author,
    title: nonempty(fields.title, 'a session title'), description: nonempty(fields.description, 'a session description'),
    format: fields.format,
    speakerCredits, ...(panelSpeakers === undefined ? {} : { panelSpeakers }),
    interested: [author], comments: [],
  }
}
