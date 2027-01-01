export const forumHues = ['sea', 'plum', 'forest', 'clay'] as const

export type ForumHue = typeof forumHues[number]

// The hue comes from the forum's permanent slug, so nothing has to be stored and the banner looks the same for everyone.
export function forumHue(slug: string): ForumHue {
  let hash = 0
  for (const character of slug) hash = (hash * 37 + character.codePointAt(0)!) % 7919
  return forumHues[hash % forumHues.length]
}
