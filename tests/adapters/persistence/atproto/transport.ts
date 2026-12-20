import assert from 'node:assert/strict'

export const forumCollection = 'org.example.openonlineforums.forum'
export const talkCollection = 'org.example.openonlineforums.talk'
export const repoDid = 'did:plc:forum-owner'
export const service = new URL('https://pds.example.org')
export const password = 'local-test-password'

interface Write {
  collection: string
  rkey: string
  repo: string
  record: Record<string, unknown>
  swapCommit: string
  validate: boolean
}

interface StoredRecord {
  uri: string
  cid: string
  value: Record<string, unknown>
}

interface Update extends Pick<Write, 'repo' | 'swapCommit' | 'validate'> {
  writes: Array<{
    $type: 'com.atproto.repo.applyWrites#update'
    collection: string
    rkey: string
    value: Record<string, unknown>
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
  const commit = () => `commit-${revision}`
  const store = (collection: string, id: string, value: Record<string, unknown>) => {
    const uri = recordUri(collection, id)
    const record = { uri, cid: `record-${++revision}`, value }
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
        if (write.swapCommit !== commit()) return xrpcError('InvalidSwap')
        if (records.has(recordUri(write.collection, write.rkey)) !== updating) return xrpcError('InvalidRequest')
        const saved = store(write.collection, write.rkey, write.record)
        return transport.afterWrite?.(saved) ?? Response.json(updating ? { commit: { cid: commit() } } : { uri: saved.uri, cid: saved.cid })
      }

      assert.equal(request.method, 'GET')
      assert.equal(authorization, null)
      if (method === 'com.atproto.sync.getLatestCommit') {
        assert.equal(url.searchParams.get('did'), repoDid)
        return Response.json({ cid: commit(), rev: '3l4vbplfvkk2a' })
      }
      assert.equal(url.searchParams.get('repo'), repoDid)
      const collection = url.searchParams.get('collection')!
      if (method === 'com.atproto.repo.getRecord') {
        const record = records.get(recordUri(collection, url.searchParams.get('rkey')!))
        return record ? Response.json(record) : xrpcError('RecordNotFound')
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
