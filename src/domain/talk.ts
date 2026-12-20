import type { Account } from './account.ts'
import { invalidEstimatedDurationMessage, isEstimatedDurationMinutes } from './estimated_duration.ts'

export interface Talk {
  readonly id: string
  readonly slug: string
  readonly forumId: string
  readonly title: string
  readonly abstract: string
  readonly estimatedDurationMinutes: number
  readonly presentationLanguage: string
  readonly format: 'talk'
  readonly author: Account
  readonly publishedAt: string
  readonly editedAt?: string
}

export const maxSessionTitleLength = 160
export const maxSessionAbstractLength = 4_000
export const maxPresentationLanguageLength = 60
export const invalidPresentationLanguageMessage =
  `Enter a presentation language of 1 to ${maxPresentationLanguageLength} characters on one line.`

export type TalkInput = Pick<Talk, 'title' | 'abstract' | 'estimatedDurationMinutes' | 'presentationLanguage'>

export function validateTalkInput(input: TalkInput): { ok: true; value: TalkInput } | { ok: false; message: string } {
  const title = input.title.trim()
  if (!title || title.length > maxSessionTitleLength) {
    return { ok: false, message: `Enter a title of 1 to ${maxSessionTitleLength} characters.` }
  }
  const abstract = input.abstract.trim()
  if (!abstract || abstract.length > maxSessionAbstractLength) {
    return { ok: false, message: `Enter an abstract of 1 to ${maxSessionAbstractLength} characters.` }
  }
  const { estimatedDurationMinutes } = input
  if (!isEstimatedDurationMinutes(estimatedDurationMinutes)) {
    return { ok: false, message: invalidEstimatedDurationMessage }
  }
  const presentationLanguage = input.presentationLanguage.trim()
  if (!presentationLanguage || presentationLanguage.length > maxPresentationLanguageLength ||
    /[\u000a-\u000d\u0085\u2028\u2029]/u.test(input.presentationLanguage)) {
    return { ok: false, message: invalidPresentationLanguageMessage }
  }
  return { ok: true, value: { title, abstract, estimatedDurationMinutes, presentationLanguage } }
}
