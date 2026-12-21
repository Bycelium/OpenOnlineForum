import assert from 'node:assert/strict'
import { blocksToCarFile, MemoryBlockstore, Repo, WriteOpAction, type RecordCreateOp } from '@atproto/repo'

export const forumCollection = 'org.example.openonlineforums.forum'
export const talkCollection = 'org.example.openonlineforums.talk'
export const repoDid = 'did:plc:forum-owner'
export const service = new URL('https://pds.example.org')
export const password = 'local-test-password'

interface Write {
  collection: RecordCreateOp['collection']
  rkey: string
  repo: string
  record: RecordCreateOp['record']
  swapCommit: string
  validate: boolean
}

interface StoredRecord {
  collection: RecordCreateOp['collection']
  rkey: string
  uri: string
  cid: string
  value: RecordCreateOp['record']
}

interface Update extends Pick<Write, 'repo' | 'swapCommit' | 'validate'> {
  writes: Array<{
    $type: 'com.atproto.repo.applyWrites#update'
    collection: Write['collection']
    rkey: string
    value: Write['record']
  }>
}

export const xrpcError = (error: string, status = 400) => Response.json({ error }, { status })
export const recordUri = (collection: string, id: string) => `at://${repoDid}/${collection}/${id}`

async function readWrite(request: Request, updating: boolean): Promise<Write> {
  const input = await request.json()
  if (!updating) return input as Write
  const { repo, swapCommit, validate, writes } = input as Update
  assert.equal(writes.length, 1)
  const [{ $type, collection, rkey, value }] = writes
  assert.equal($type, 'com.atproto.repo.applyWrites#update')
  return { repo, swapCommit, validate, collection, rkey, record: value }
}

export function givenTransport() {
  let revision = 0
  let sessionNumber = 0
  const records = new Map<string, StoredRecord>()
  const writes: Write[] = []
  const calls: { method: string; url: URL; authorization: string | null }[] = []
  let exportedRevision = -1
  let exported: ReturnType<typeof formatExport>
  async function formatExport() {
    const keypair = { jwtAlg: 'test', did: () => repoDid, sign: async () => new Uint8Array(64) }
    const initialWrites = [...records.values()].map(({ collection, rkey, value }): RecordCreateOp => (
      { action: WriteOpAction.Create, collection, rkey, record: value }
    ))
    return Repo.formatInitCommit(new MemoryBlockstore(), repoDid, keypair, initialWrites)
  }
  function exportCommit() {
    if (exportedRevision !== revision) {
      exportedRevision = revision
      exported = formatExport()
    }
    return exported
  }
  const store = (collection: Write['collection'], rkey: string, value: Write['record']) => {
    const uri = recordUri(collection, rkey)
    const record = { collection, rkey, uri, cid: `record-${++revision}`, value }
    records.set(uri, record)
    return record
  }
  const session = () => ({ did: repoDid, accessJwt: `access-${sessionNumber}`, refreshJwt: `refresh-${sessionNumber}` })
  const transport = {
    writes,
    calls,
    store,
    intercept: undefined as ((url: URL, request: Request) => Response | Promise<Response | undefined> | undefined) | undefined,
    beforeWrite: undefined as ((write: Write) => void) | undefined,
    afterWrite: undefined as ((record: StoredRecord) => Response | undefined) | undefined,
    expireAccess: false,
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init)
      const url = new URL(request.url)
      const method = url.pathname.slice('/xrpc/'.length)
      const authorization = request.headers.get('authorization')
      calls.push({ method, url, authorization })
      assert.equal(url.origin, service.origin)
      const override = await transport.intercept?.(url, request.clone())
      if (override) return override

      if (method === 'com.atproto.server.createSession') {
        assert.equal(request.method, 'POST')
        assert.equal(authorization, null)
        assert.deepEqual(await request.json(), { identifier: repoDid, password })
        sessionNumber++
        return Response.json(session())
      }
      if (method === 'com.atproto.server.refreshSession') {
        assert.equal(request.method, 'POST')
        assert.equal(authorization, `Bearer refresh-${sessionNumber}`)
        sessionNumber++
        transport.expireAccess = false
        return Response.json(session())
      }
      const updating = method === 'com.atproto.repo.applyWrites'
      if (method === 'com.atproto.repo.createRecord' || updating) {
        assert.equal(request.method, 'POST')
        const write = await readWrite(request, updating)
        assert.equal(write.repo, repoDid)
        assert.equal(write.validate, false)
        writes.push(write)
        if (transport.expireAccess || authorization !== `Bearer access-${sessionNumber}`) {
          return xrpcError('ExpiredToken', 401)
        }
        transport.beforeWrite?.(write)
        const expectedRevision = revision
        const previous = await exportCommit()
        if (revision !== expectedRevision || write.swapCommit !== previous.cid.toString()) return xrpcError('InvalidSwap')
        if (records.has(recordUri(write.collection, write.rkey)) !== updating) return xrpcError('InvalidRequest')
        const saved = store(write.collection, write.rkey, write.record)
        const after = transport.afterWrite?.(saved)
        if (after) return after
        const actual = await exportCommit()
        const commit = { cid: actual.cid.toString(), rev: actual.rev }
        return Response.json(updating ? { commit } : { uri: saved.uri, cid: saved.cid, commit })
      }

      assert.equal(request.method, 'GET')
      assert.equal(authorization, null)
      if (method === 'com.atproto.sync.getLatestCommit') {
        assert.equal(url.searchParams.get('did'), repoDid)
        const commit = await exportCommit()
        return Response.json({ cid: commit.cid.toString(), rev: commit.rev })
      }
      if (method === 'com.atproto.sync.getRepo') {
        assert.equal(url.searchParams.get('did'), repoDid)
        const commit = await exportCommit()
        const car = await blocksToCarFile(commit.cid, commit.newBlocks)
        return new Response(Buffer.from(car), { headers: { 'Content-Type': 'application/vnd.ipld.car' } })
      }
      assert.equal(url.searchParams.get('repo'), repoDid)
      const collection = url.searchParams.get('collection')!
      if (method === 'com.atproto.repo.getRecord') {
        const record = records.get(recordUri(collection, url.searchParams.get('rkey')!))
        return record ? Response.json({ uri: record.uri, cid: record.cid, value: record.value }) : xrpcError('RecordNotFound')
      }
      assert.equal(method, 'com.atproto.repo.listRecords')
      const all = [...records.values()]
        .filter(record => record.uri.startsWith(recordUri(collection, '')))
        .sort((left, right) => left.uri.localeCompare(right.uri))
      const offset = Number(url.searchParams.get('cursor') ?? 0)
      return Response.json({
        records: all.slice(offset, offset + 1),
        ...(offset + 1 < all.length ? { cursor: String(offset + 1) } : {}),
      })
    },
  }
  return transport
}
