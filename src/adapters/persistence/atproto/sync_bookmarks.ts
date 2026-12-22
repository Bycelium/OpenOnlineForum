import { createSafeFetch } from '@atproto-labs/fetch-node'
import { asAtprotoDid, DidResolverCommon, extractPdsUrl } from '@atproto/oauth-client-node'
import type { ParticipantClients } from './bookmarks.ts'
import type { openInterestView } from './interest_view.ts'
import { readPdsResponse } from './pds_client.ts'
import { recordUri, type createRecordCodecs } from './records.ts'

const interval = 15 * 60_000
const listRecords = 'com.atproto.repo.listRecords'

export function startBookmarkSync(
  repoDid: string,
  { bookmarkCollection: collection, decodeBookmark }: ReturnType<typeof createRecordCodecs>,
  view: ReturnType<typeof openInterestView>,
  participants?: ParticipantClients,
  fetch?: typeof globalThis.fetch,
) {
  const safeFetch = createSafeFetch({ fetch, allowCustomPort: true })
  const resolver = new DidResolverCommon({ fetch: safeFetch, allowHttp: false })
  const scans = new Map<string, AbortController>()
  const shutdown = new AbortController()

  async function publicReader(did: string, signal: AbortSignal) {
    const document = await resolver.resolve(asAtprotoDid(did), { signal })
    const service = extractPdsUrl(document)
    return async (method: string, query: Record<string, string>) => {
      const url = new URL(`/xrpc/${method}`, service)
      url.search = new URLSearchParams(query).toString()
      return readPdsResponse(method, await safeFetch(url, { redirect: 'error', signal }))
    }
  }

  async function scan(did: string) {
    const controller = new AbortController()
    scans.set(did, controller)
    const signal = AbortSignal.any([shutdown.signal, controller.signal, AbortSignal.timeout(30_000)])
    try {
      const get = participants?.get(did)?.get ?? await publicReader(did, signal)
      const query: Record<string, string> = { repo: did, collection }
      const cursors = new Set<string>()
      const ids = new Set<string>()
      while (true) {
        signal.throwIfAborted()
        const { records, cursor } = await get(listRecords, query)
        if (!Array.isArray(records)) throw new Error('Invalid bookmark list.')
        for (const record of records) {
          if (!record?.uri?.startsWith(recordUri(did, collection, ''))) throw new Error('Unexpected bookmark repository.')
          try {
            ids.add(decodeBookmark(repoDid, did, record.uri, record.value))
          } catch {
            // Other applications can store unrelated or malformed records in this collection.
          }
        }
        if (cursor === undefined) break
        if (typeof cursor !== 'string' || !cursor || cursors.has(cursor)) throw new Error('Invalid bookmark cursor.')
        cursors.add(cursor)
        query.cursor = cursor
      }
      // A command confirmed while this scan was in flight supersedes the entire older scan.
      signal.throwIfAborted()
      view.replace(did, ids)
    } catch {
      if (!controller.signal.aborted && !shutdown.signal.aborted) {
        console.error('A participant bookmark collection could not be refreshed. Retaining the previous interests.')
      }
    } finally {
      scans.delete(did)
    }
  }

  async function refresh() {
    const accounts = (participants ? [...participants.keys()] : view.participants()).values()
    // Share the iterator so a slow PDS cannot hold up every other participant.
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (const did of accounts) {
        if (shutdown.signal.aborted) break
        await scan(did)
      }
    }))
  }

  if (participants) for (const did of participants.keys()) view.register(did)
  const starting = refresh()
  const timer = setInterval(() => {
    if (!scans.size) void refresh()
  }, interval)
  timer.unref()
  return {
    starting,
    cancel(did: string) { scans.get(did)?.abort() },
    close() {
      clearInterval(timer)
      shutdown.abort()
      void safeFetch[Symbol.asyncDispose]()
    },
  }
}
