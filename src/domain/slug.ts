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

type UsedSlugs = Pick<ReadonlySet<string>, 'has'>

export function allocateForumSlug(name: string, usedSlugs: UsedSlugs): string {
  return allocateSlug(name, 'forum', slug => reservedForumSlugs.has(slug) || usedSlugs.has(slug))
}

export function allocateProposalSlug(title: string, usedSlugs: UsedSlugs): string {
  return allocateSlug(title, 'session', slug => slug === 'propose' || usedSlugs.has(slug))
}

function allocateSlug(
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
