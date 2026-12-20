import { isDeepStrictEqual } from 'node:util'
import { forumNamesMatch } from '../../../domain/forum_name.ts'
import { allocateForumSlug, allocateSessionSlug } from '../../../domain/slug.ts'
import type { Persistence } from '../../../ports/persistence.ts'
import { forumView, sessionDetails, sessionSummaries } from '../public_views.ts'
import { createPdsClient, isPdsError, PdsError, type PdsOptions } from './pds_client.ts'
import {
  accountCredit, createRecordCodecs, recordId, recordUri, requireRecordId,
  type Collection, type ForumRecord, type TalkRecord,
} from './records.ts'

const maxWriteAttempts = 6

export async function createAtprotoPersistence(options: PdsOptions & { lexiconNamespace?: string }): Promise<Persistence> {
  const { repoDid, lexiconNamespace } = options
  const { forumCollection, talkCollection, decodeForum, decodeTalk, validateRecord } = createRecordCodecs(lexiconNamespace)
  const pds = createPdsClient(options)

  async function getRecord(collection: Collection, id: string) {
    try {
      const { uri, value } = await pds.get('com.atproto.repo.getRecord', { repo: repoDid, collection, rkey: id })
      if (uri !== recordUri(repoDid, collection, id)) throw new Error('Unexpected PDS record URI.')
      requireRecordId(id)
      return { value }
    } catch (error) {
      if (isPdsError(error, 'RecordNotFound')) return null
      throw error
    }
  }

  async function listRecords(collection: Collection) {
    const result: { id: string; value: unknown }[] = []
    const query: Record<string, string> = { repo: repoDid, collection }
    const seenCursors = new Set<string>()
    while (true) {
      const { records, cursor } = await pds.get('com.atproto.repo.listRecords', query)
      if (!Array.isArray(records)) throw new Error('Invalid PDS record list.')
      for (const record of records as { uri?: unknown; value?: unknown }[]) {
        result.push({ id: recordId(repoDid, collection, record?.uri), value: record.value })
      }
      if (cursor === undefined) return result
      if (typeof cursor !== 'string' || seenCursors.has(cursor)) throw new Error('Invalid PDS record list cursor.')
      seenCursors.add(cursor)
      query.cursor = cursor
    }
  }

  async function loadForum(id: string) {
    const record = await getRecord(forumCollection, id)
    return record && decodeForum(id, record.value)
  }

  async function listForums() {
    return (await listRecords(forumCollection)).map(({ id, value }) => decodeForum(id, value))
  }

  async function findForumByName(name: string) {
    return (await listForums()).find(forum => forumNamesMatch(forum.name, name)) ?? null
  }

  async function talksInForum(forumId: string) {
    return (await listRecords(talkCollection))
      .map(({ id, value }) => decodeTalk(repoDid, id, value))
      .filter(({ session }) => session.forumId === forumId)
  }

  async function loadTalk(forumId: string, id: string) {
    const record = await getRecord(talkCollection, id)
    if (!record) return null
    const talk = decodeTalk(repoDid, id, record.value)
    return talk.session.forumId === forumId ? talk : null
  }

  async function writeAtLatestCommit<T>(write: (commitCid: string) => Promise<T>): Promise<T> {
    for (let attempt = 0; attempt < maxWriteAttempts; attempt++) {
      // Read the commit before scanning records. A concurrent write then invalidates the swap.
      const { cid } = await pds.get('com.atproto.sync.getLatestCommit', { did: repoDid })
      if (typeof cid !== 'string' || !cid) throw new Error('Invalid PDS commit.')
      try {
        return await write(cid)
      } catch (error) {
        if (!isPdsError(error, 'InvalidSwap')) throw error
      }
    }
    throw new Error('The PDS repository kept changing during the write.')
  }

  async function writeRecord(action: 'create' | 'update', id: string, record: ForumRecord | TalkRecord, swapCommit: string) {
    requireRecordId(id)
    const collection = record.$type
    validateRecord(collection, record)
    const options = { repo: repoDid, validate: false, swapCommit }
    try {
      if (action === 'create') {
        const created = await pds.write('com.atproto.repo.createRecord', { ...options, collection, rkey: id, record })
        if (created.uri !== recordUri(repoDid, collection, id)) throw new Error('Unexpected PDS record URI.')
      } else {
        // The strict update checks the commit even when the current content matches the requested edit.
        await pds.write('com.atproto.repo.applyWrites', {
          ...options,
          writes: [{ $type: 'com.atproto.repo.applyWrites#update', collection, rkey: id, value: record }],
        })
      }
    } catch (error) {
      if (error instanceof PdsError && error.status < 500) throw error
      // The write may have succeeded even if its response was lost.
      const saved = await getRecord(collection, id).catch(() => null)
      if (!isDeepStrictEqual(saved?.value, record)) throw error
    }
  }

  return {
    forums: {
      loadForum,
      addForum(draft) {
        return writeAtLatestCommit(async swapCommit => {
          const forums = await listForums()
          const existing = forums.find(forum => forumNamesMatch(forum.name, draft.name))
          if (existing) return { ok: false, forum: existing }
          const usedSlugs = new Set(forums.map(forum => forum.slug))
          const slug = allocateForumSlug(draft.name, usedSlugs)
          const record: ForumRecord = {
            $type: forumCollection, slug, name: draft.name,
            ...(draft.description === undefined ? {} : { description: draft.description }),
            createdBy: accountCredit(draft.createdBy),
          }
          await writeRecord('create', draft.id, record, swapCommit)
          return { ok: true, value: decodeForum(draft.id, record) }
        })
      },
    },
    sessions: {
      addSession(draft) {
        return writeAtLatestCommit(async swapCommit => {
          if (!await loadForum(draft.forumId)) throw new Error('The requested forum could not be opened.')
          const talks = await talksInForum(draft.forumId)
          const usedSlugs = new Set(talks.map(({ session }) => session.slug))
          const slug = allocateSessionSlug(draft.title, usedSlugs)
          const publicationOrder = 1 + talks.reduce((latest, talk) => Math.max(latest, talk.publicationOrder), 0)
          const record: TalkRecord = {
            $type: talkCollection, slug, forum: recordUri(repoDid, forumCollection, draft.forumId),
            title: draft.title, abstract: draft.abstract, estimatedDurationMinutes: draft.estimatedDurationMinutes,
            presentationLanguage: draft.presentationLanguage, author: accountCredit(draft.author),
            publishedAt: draft.publishedAt, publicationOrder,
          }
          await writeRecord('create', draft.id, record, swapCommit)
          return decodeTalk(repoDid, draft.id, record).session
        })
      },
      async loadSession(forumId, id) {
        return (await loadTalk(forumId, id))?.session ?? null
      },
      updateSession(expected, { title, abstract, estimatedDurationMinutes, presentationLanguage, editedAt }) {
        return writeAtLatestCommit(async swapCommit => {
          const { id, forumId } = expected
          const talk = await loadTalk(forumId, id)
          if (!talk || !isDeepStrictEqual(talk.session, expected)) return null
          const { slug, author, publishedAt } = talk.session
          const record: TalkRecord = {
            $type: talkCollection, slug, forum: recordUri(repoDid, forumCollection, forumId),
            title, abstract, estimatedDurationMinutes, presentationLanguage, author: accountCredit(author), publishedAt, editedAt,
            publicationOrder: talk.publicationOrder,
          }
          await writeRecord('update', id, record, swapCommit)
          return decodeTalk(repoDid, id, record).session
        })
      },
    },
    forumQueries: {
      async listForums() {
        return (await listForums()).sort((left, right) => left.name.localeCompare(right.name)).map(forumView)
      },
      async findForumByName(name) {
        const forum = await findForumByName(name)
        return forum && forumView(forum)
      },
      async findForumBySlug(slug) {
        const forum = (await listForums()).find(forum => forum.slug === slug)
        return forum ? forumView(forum) : null
      },
    },
    sessionQueries: {
      async listSessions(forumId) {
        if (!await loadForum(forumId)) return null
        const talks = await talksInForum(forumId)
        talks.sort((left, right) => left.publicationOrder - right.publicationOrder)
        return sessionSummaries(talks.map(({ session }) => session))
      },
      async readSession(forumId, sessionId) {
        const talk = await loadTalk(forumId, sessionId)
        if (!talk) return null
        const forum = await loadForum(forumId)
        return forum && { forum: forumView(forum), session: sessionDetails(talk.session) }
      },
    },
  }
}
