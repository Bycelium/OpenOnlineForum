import { getAndParseRecord, verifyRepoCar } from '@atproto/repo'
import type { createRecordCodecs } from './records.ts'
import { requireRecordId } from './records.ts'

export async function decodeSnapshot(
  bytes: Uint8Array,
  repoDid: string,
  cid: string,
  { forumCollection, talkCollection, decodeForum, decodeTalk }: ReturnType<typeof createRecordCodecs>,
) {
  const verified = await verifyRepoCar(bytes, repoDid)
  if (verified.commit.cid.toString() !== cid) throw new Error('The PDS repository changed during export.')

  const forums = []
  const talks = []
  for (const record of verified.creates) {
    const { collection, rkey } = record
    if (collection !== forumCollection && collection !== talkCollection) continue
    requireRecordId(rkey)
    const { record: value } = await getAndParseRecord(verified.commit.newBlocks, record.cid)
    if (collection === forumCollection) forums.push(decodeForum(rkey, value))
    else talks.push(decodeTalk(repoDid, rkey, value))
  }
  return { cid, forums, talks }
}
