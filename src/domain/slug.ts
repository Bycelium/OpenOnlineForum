export const reservedForumSlugs = new Set([
  'sign-in',
  'create-forum',
  'api',
  'assets',
  'demo',
  'src',
  'node-modules',
  'public',
])

export function allocateSlug(
  text: string,
  fallback: 'forum' | 'session',
  isUnavailable: (slug: string) => boolean,
): string {
  const normalized = text.normalize('NFC').toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
  const base = /[\p{L}\p{N}]/u.test(normalized) ? normalized : fallback
  let slug = base
  for (let suffix = 2; isUnavailable(slug); suffix++) {
    slug = `${base}-${suffix}`
  }
  return slug
}
