export type CommentText = { text: string; href?: string }

function trimLink(text: string) {
  let end = text.length
  while (end > 0) {
    const last = text[end - 1]
    if (/[.,!?;:]/.test(last)) {
      end--
      continue
    }
    const opening = last === ')' ? '(' : last === ']' ? '[' : last === '}' ? '{' : null
    if (!opening) break
    const candidate = text.slice(0, end)
    if (candidate.split(last).length <= candidate.split(opening).length) break
    end--
  }
  return text.slice(0, end)
}

export function linkCommentText(text: string): CommentText[] {
  const links = /(^|[\s([{])(https?:\/\/[^\s<>"'`]+)/giu
  const parts: CommentText[] = []
  let cursor = 0
  for (const match of text.matchAll(links)) {
    const start = match.index + match[1].length
    const label = trimLink(match[2])
    const url = URL.parse(label)
    if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password || label.includes('\\')) continue
    if (start > cursor) parts.push({ text: text.slice(cursor, start) })
    parts.push({ text: label, href: url.href })
    cursor = start + label.length
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor) })
  return parts
}
