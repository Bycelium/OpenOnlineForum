export function normalizeDeliveryEmail(input: string): string | null {
  const email = input.trim().toLowerCase()
  if (email.length > 254) return null

  const parts = email.split('@')
  if (parts.length !== 2) return null
  const [local, domain] = parts
  if (local.length > 64 || !/^[a-z0-9!#$%&'*+\/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+\/=?^_`{|}~-]+)*$/.test(local)) return null

  const validDomain = domain.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
  return validDomain ? email : null
}
