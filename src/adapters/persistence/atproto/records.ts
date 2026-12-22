import { Lexicons, parseLexiconDoc } from '@atproto/lexicon'
import bookmarkLexicon from '../../../../lexicons/org/example/openonlineforums/bookmark.json' with { type: 'json' }
import forumLexicon from '../../../../lexicons/org/example/openonlineforums/forum.json' with { type: 'json' }
import talkLexicon from '../../../../lexicons/org/example/openonlineforums/talk.json' with { type: 'json' }
import type { Account } from '../../../domain/account.ts'
import type { Forum } from '../../../domain/forum.ts'
import type { Talk } from '../../../domain/talk.ts'

type BookmarkCollection = `${string}.bookmark`
type ForumCollection = `${string}.forum`
type TalkCollection = `${string}.talk`
export type Collection = ForumCollection | TalkCollection

interface BookmarkRecord {
  $type: BookmarkCollection
  session: string
}

export interface ForumRecord {
  $type: ForumCollection
  slug: string
  name: string
  description?: string
  createdBy: Account
}

export interface TalkRecord {
  $type: TalkCollection
  slug: string
  forum: string
  title: string
  abstract: string
  estimatedDurationMinutes: number
  presentationLanguage: string
  author: Account
  publishedAt: string
  editedAt?: string
  publicationOrder: number
}

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/

export function recordUri(repoDid: string, collection: Collection | BookmarkCollection, id: string): string {
  return `at://${repoDid}/${collection}/${id}`
}

export function recordId(repoDid: string, collection: Collection | BookmarkCollection, uri: unknown): string {
  const prefix = recordUri(repoDid, collection, '')
  if (typeof uri !== 'string' || !uri.startsWith(prefix)) {
    throw new Error(`Unexpected record URI for ${collection}.`)
  }
  const id = uri.slice(prefix.length)
  requireRecordId(id)
  return id
}

export function requireRecordId(id: string): void {
  if (!uuid.test(id)) throw new Error('Invalid record ID.')
}

export function accountCredit({ did, handle }: Account): Account {
  return { did, handle }
}

export function createRecordCodecs(namespace = 'org.example.openonlineforums') {
  const bookmarkCollection: BookmarkCollection = `${namespace}.bookmark`
  const bookmark = structuredClone(bookmarkLexicon)
  bookmark.id = bookmarkCollection
  const forumCollection: ForumCollection = `${namespace}.forum`
  const talkCollection: TalkCollection = `${namespace}.talk`
  const forum = structuredClone(forumLexicon)
  forum.id = forumCollection
  const talk = structuredClone(talkLexicon)
  talk.id = talkCollection
  talk.defs.main.record.properties.author.ref = `${forumCollection}#accountCredit`
  const lexicons = new Lexicons([parseLexiconDoc(forum), parseLexiconDoc(talk), parseLexiconDoc(bookmark)])

  function validateRecord(collection: Collection | BookmarkCollection, value: unknown) {
    try {
      const record = lexicons.assertValidRecord(collection, value) as ForumRecord | TalkRecord | BookmarkRecord
      if (record.$type !== collection) throw new Error('Unexpected record type.')
      return record
    } catch {
      throw new Error(`Invalid record for ${collection}.`)
    }
  }

  function decodeForum(id: string, value: unknown): Forum {
    const { slug, name, description, createdBy } = validateRecord(forumCollection, value) as ForumRecord
    return { id, slug, name, ...(description === undefined ? {} : { description }), createdBy: accountCredit(createdBy) }
  }

  function decodeTalk(repoDid: string, id: string, value: unknown): { session: Talk; publicationOrder: number } {
    const {
      forum, slug, title, abstract, estimatedDurationMinutes, presentationLanguage, author, publishedAt, editedAt, publicationOrder,
    } = validateRecord(talkCollection, value) as TalkRecord
    return {
      session: {
        id, slug, forumId: recordId(repoDid, forumCollection, forum), title, abstract,
        estimatedDurationMinutes, presentationLanguage, format: 'talk', author: accountCredit(author), publishedAt,
        ...(editedAt === undefined ? {} : { editedAt }),
      },
      publicationOrder,
    }
  }

  function decodeBookmark(repoDid: string, did: string, uri: unknown, value: unknown) {
    const id = recordId(did, bookmarkCollection, uri)
    const bookmark = validateRecord(bookmarkCollection, value) as BookmarkRecord
    if (bookmark.session !== recordUri(repoDid, talkCollection, id)) {
      throw new Error('Unexpected bookmark target.')
    }
    return id
  }

  return { bookmarkCollection, forumCollection, talkCollection, validateRecord, decodeForum, decodeTalk, decodeBookmark }
}
