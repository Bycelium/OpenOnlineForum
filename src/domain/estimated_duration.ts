export const minEstimatedDurationMinutes = 1
export const maxEstimatedDurationMinutes = 90

export const invalidEstimatedDurationMessage =
  `Enter an estimated duration of ${minEstimatedDurationMinutes} to ${maxEstimatedDurationMinutes} whole minutes.`

export function isEstimatedDurationMinutes(minutes: number): boolean {
  return Number.isInteger(minutes) && minutes >= minEstimatedDurationMinutes && minutes <= maxEstimatedDurationMinutes
}
