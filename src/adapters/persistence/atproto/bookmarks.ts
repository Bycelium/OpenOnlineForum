import {
  BookmarkPermissionRequired, type BookmarkFetch, type BookmarkRepository,
} from '../../../ports/repositories/bookmark_repository.ts'
import type { openInterestView } from './interest_view.ts'
import { isPdsError, PdsError, readPdsResponse, type createPdsClient } from './pds_client.ts'
import { recordUri, requireRecordId, type createRecordCodecs } from './records.ts'

export type ParticipantClients = ReadonlyMap<string, Pick<ReturnType<typeof createPdsClient>, 'get' | 'write'>>

function requireCid(cid: unknown) {
  if (typeof cid !== 'string' || !cid) throw new Error('Missing participant record CID.')
  return cid
}

function authorizedClient(fetch: BookmarkFetch) {
  const options = () => ({ redirect: 'error' as const, signal: AbortSignal.timeout(10_000) })
  return {
    async get(method: string, query: Record<string, string>) {
      return readPdsResponse(method, await fetch(`/xrpc/${method}?${new URLSearchParams(query)}`, options()))
    },
    async write(method: string, body: object) {
      return readPdsResponse(method, await fetch(`/xrpc/${method}`, {
        ...options(), method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      }))
    },
  }
}

export function createBookmarkRepository(
  repoDid: string,
  { bookmarkCollection: collection, talkCollection, decodeBookmark, validateRecord }: ReturnType<typeof createRecordCodecs>,
  view: ReturnType<typeof openInterestView>,
  cancelScan: (did: string) => void,
  participants?: ParticipantClients,
): BookmarkRepository {
  const pending = new Map<string, Promise<void>>()

  async function save(did: string, sessionId: string, interested: boolean, write?: BookmarkFetch) {
    requireRecordId(sessionId)
    const client = participants ? participants.get(did) : write && authorizedClient(write)
    if (!client) throw new BookmarkPermissionRequired()
    const target = { repo: did, collection, rkey: sessionId }

    const current = async () => {
      try {
        const { uri, cid, value } = await client.get('com.atproto.repo.getRecord', target)
        const id = decodeBookmark(repoDid, did, uri, value)
        if (id !== sessionId) throw new Error('Unexpected participant record.')
        return requireCid(cid)
      } catch (error) {
        if (isPdsError(error, 'RecordNotFound')) return null
        throw error
      }
    }

    const cid = await current()
    // Persist discovery before a possible lost write receipt. An absent removal introduces no participant.
    if (interested || cid) view.register(did)
    if (Boolean(cid) !== interested) {
      try {
        if (interested) {
          const record = { $type: collection, session: recordUri(repoDid, talkCollection, sessionId) }
          validateRecord(collection, record)
          const receipt = await client.write('com.atproto.repo.createRecord', { ...target, record, validate: false })
          if (receipt.uri !== recordUri(did, collection, sessionId)) throw new Error('Invalid bookmark receipt.')
          requireCid(receipt.cid)
        } else {
          const receipt = await client.write('com.atproto.repo.deleteRecord', { ...target, swapRecord: cid })
          requireCid((receipt.commit as { cid?: unknown } | undefined)?.cid)
        }
      } catch (error) {
        // A concurrent command or a lost receipt can leave the desired state already in place.
        if (Boolean(await current()) !== interested) throw error
      }
    }
    cancelScan(did)
    view.save(did, sessionId, interested)
  }

  return {
    async setInterest(did, sessionId, interested, write) {
      // Order commands for one participant without blocking other accounts.
      const operation = (pending.get(did) ?? Promise.resolve()).then(() => save(did, sessionId, interested, write))
      const completed = operation.catch(() => {})
      pending.set(did, completed)
      try {
        await operation
      } catch (error) {
        if (error instanceof PdsError && (error.status === 401 || error.status === 403)) throw new BookmarkPermissionRequired()
        throw error
      } finally {
        if (pending.get(did) === completed) pending.delete(did)
      }
    },
  }
}
