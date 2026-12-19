import { requireValue } from '../validation.ts'

export function isSpeakerCreditLine(value: unknown): value is string {
  return typeof value === 'string' && !/[\r\n\u2028\u2029]/.test(value)
}

export function speakerCreditLine(value: string): string {
  requireValue(isSpeakerCreditLine(value), 'Enter speaker credits on one line.')
  return value.trim()
}
