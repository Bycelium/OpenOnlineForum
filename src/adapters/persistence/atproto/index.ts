import { isDeepStrictEqual } from 'node:util'
import { forumNamesMatch } from '../../../domain/forum_name.ts'
import { allocateForumSlug, allocateSessionSlug } from '../../../domain/slug.ts'
import { AppViewUnavailable, type Persistence } from '../../../ports/persistence.ts'
import { openAppView } from './app_view.ts'
import { createBookmarkRepository, type ParticipantClients } from './bookmarks.ts'
import { openInterestView } from './interest_view.ts'
import { createPdsClient, isPdsError, PdsError, type PdsOptions } from './pds_client.ts'
import {
  accountCredit, createRecordCodecs, recordId, recordUri, requireRecordId,
  type Collection, type ForumRecord, type TalkRecord,
} from './records.ts'
import { decodeSnapshot } from './snapshot.ts'
import { startBookmarkSync } from './sync_bookmarks.ts'

const maxWriteAttempts = 6
const initialRetryDelay = 1_000
const maxRetryDelay = 30_000

export async function createAtprotoPersistence(
  options: PdsOptions & {
    lexiconNamespace?: string
    appViewPath?: string
    initialSync?: 'background' | 'wait'
    participantClients?: ParticipantClients
  },
): Promise<Persistence & { close(): void }> {
  const { repoDid, lexiconNamespace, appViewPath = ':memory:', initialSync = 'wait' } = options
  const codecs = createRecordCodecs(lexiconNamespace)
  const { forumCollection, talkCollection, decodeForum, decodeTalk, validateRecord } = codecs
  const pds = createPdsClient(options)
  const appView = openAppView(appViewPath, repoDid, forumCollection, talkCollection)

  const interestPath = appViewPath === ':memory:' ? appViewPath : `${appViewPath}.interests`
  let interests: ReturnType<typeof openInterestView>
  try {
    interests = openInterestView(interestPath, recordUri(repoDid, talkCollection, ''), appView.sessionQueries)
  } catch (error) {
    appView.close()
    throw error
  }
  const worker = startBookmarkSync(repoDid, codecs, interests, options.participantClients, options.fetch)

  let pending = Promise.resolve()
  let syncing: Promise<void> | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let retryDelay = initialRetryDelay
  let closed = false

  function serialize<T>(operation: () => Promise<T>): Promise<T> {
    const result = pending.then(operation)
    pending = result.then(() => {}, () => {})
    return result
  }

  async function latestCommit() {
    const { cid } = await pds.get('com.atproto.sync.getLatestCommit', { did: repoDid })
    if (typeof cid !== 'string' || !cid) throw new Error('Invalid PDS commit.')
    return cid
  }

  function synchronize() {
    syncing ??= serialize(async () => {
      clearTimeout(retry)
      if (closed) return
      try {
        const cid = await latestCommit()
        if (closed) return
        if (appView.head() !== cid) {
          const snapshot = await decodeSnapshot(await pds.getRepo(), repoDid, cid, codecs)
          if (closed) return
          appView.replace(snapshot)
        }
        retryDelay = initialRetryDelay
      } catch {
        if (closed) return
        console.error('The forum AppView could not reconcile with the PDS. Retrying in %d ms.', retryDelay)
        retry = setTimeout(() => { void synchronize() }, retryDelay)
        retry.unref()
        retryDelay = Math.min(retryDelay * 2, maxRetryDelay)
      }
    }).finally(() => { syncing = undefined })
    return syncing
  }

  function updateAppView(save: () => void) {
    if (closed) return
    try {
      try {
        save()
      } catch {
        save()
      }
      if (appView.head() !== null) return
    } catch {
      console.error('The PDS saved a record that the forum AppView could not update. Reconciling the AppView.')
    }
    void synchronize()
  }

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

  function requireAppView() {
    if (closed || !appView.ready()) throw new AppViewUnavailable()
  }

  async function writeAtLatestCommit<T>(write: (commitCid: string) => Promise<T>): Promise<T> {
    requireAppView()
    return serialize(async () => {
      if (closed) throw new AppViewUnavailable()
      for (let attempt = 0; attempt < maxWriteAttempts; attempt++) {
        // Read the commit before scanning records. A concurrent write then invalidates the swap.
        const cid = await latestCommit()
        try {
          return await write(cid)
        } catch (error) {
          if (!isPdsError(error, 'InvalidSwap')) throw error
          void synchronize()
        }
      }
      throw new Error('The PDS repository kept changing during the write.')
    })
  }

  async function writeRecord(action: 'create' | 'update', id: string, record: ForumRecord | TalkRecord, swapCommit: string) {
    requireRecordId(id)
    const collection = record.$type
    validateRecord(collection, record)
    const options = { repo: repoDid, validate: false, swapCommit }
    try {
      // The strict update checks the commit even when the current content matches the requested edit.
      const result = action === 'create'
        ? await pds.write('com.atproto.repo.createRecord', { ...options, collection, rkey: id, record })
        : await pds.write('com.atproto.repo.applyWrites', {
            ...options,
            writes: [{ $type: 'com.atproto.repo.applyWrites#update', collection, rkey: id, value: record }],
          })
      if (action === 'create' && result.uri !== recordUri(repoDid, collection, id)) throw new Error('Unexpected PDS record URI.')
      const { commit } = result
      if (commit && typeof commit === 'object' && 'cid' in commit && typeof commit.cid === 'string' && commit.cid) {
        return commit.cid
      }
    } catch (error) {
      if (error instanceof PdsError && error.status < 500) throw error
      // The write may have succeeded even if its response was lost.
      const saved = await getRecord(collection, id).catch(() => null)
      void synchronize()
      if (!isDeepStrictEqual(saved?.value, record)) throw error
    }
  }

  const starting = synchronize()
  if (initialSync === 'wait') {
    if (!appView.ready()) await starting
    await worker.starting
  }

  return {
    bookmarks: createBookmarkRepository(repoDid, codecs, interests, worker.cancel, options.participantClients),
    interestQueries: interests.interestQueries,
    forums: {
      async loadForum(id) {
        requireAppView()
        return loadForum(id)
      },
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
          const nextCommit = await writeRecord('create', draft.id, record, swapCommit)
          const forum = decodeForum(draft.id, record)
          updateAppView(() => appView.saveForum(forum, swapCommit, nextCommit))
          return { ok: true, value: forum }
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
          const nextCommit = await writeRecord('create', draft.id, record, swapCommit)
          const talk = decodeTalk(repoDid, draft.id, record)
          updateAppView(() => appView.saveTalk(talk, swapCommit, nextCommit))
          return talk.session
        })
      },
      async loadSession(forumId, id) {
        requireAppView()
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
          const nextCommit = await writeRecord('update', id, record, swapCommit)
          const updated = decodeTalk(repoDid, id, record)
          updateAppView(() => appView.saveTalk(updated, swapCommit, nextCommit))
          return updated.session
        })
      },
    },
    forumQueries: appView.forumQueries,
    sessionQueries: appView.sessionQueries,
    close() {
      if (closed) return
      closed = true
      clearTimeout(retry)
      worker.close()
      interests.close()
      appView.close()
    },
  }
}
