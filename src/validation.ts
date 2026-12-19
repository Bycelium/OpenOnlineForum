export function requireValue(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

export function nonempty(value: string, label: string): string {
  const text = value.trim()
  requireValue(text, `Enter ${label}.`)
  return text
}
