const nameCollator = new Intl.Collator('en', { sensitivity: 'accent', ignorePunctuation: false })

function normalizeForumName(name: string): string {
  return name.normalize('NFC').trim().replace(/\s+/gu, ' ')
}

export function forumNamesMatch(left: string, right: string): boolean {
  return nameCollator.compare(normalizeForumName(left), normalizeForumName(right)) === 0
}
