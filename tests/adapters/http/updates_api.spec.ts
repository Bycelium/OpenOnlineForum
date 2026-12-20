import { expect, type APIRequestContext } from '@playwright/test'
import { demoApiRequest, test } from '../../support/demo_api_request.ts'

const inbox = '/api/demo/inbox'

test('subscription mail stays with the browser that signed up even across account changes', async ({ request, playwright, baseURL }) => {
  const reader = request
  const publisher = await demoApiRequest(playwright.request, baseURL)
  const anotherReader = await demoApiRequest(playwright.request, baseURL)
  try {
    await signIn(publisher, 'bob')
    const forum = await createForum(publisher, 'Subscription ownership')
    const subscribe = `/api/forums/${forum.id}/subscribe`
    const email = 'alice@example.org'
    await signIn(reader, 'alice')
    await signIn(anotherReader, 'alice')

    expect((await reader.post(subscribe, { data: { email: 'invalid' } })).status()).toBe(400)
    expect((await reader.post(subscribe, { data: { email: 123 } })).status()).toBe(400)
    expect((await reader.post('/api/forums/unknown/subscribe', { data: { email } })).status()).toBe(404)

    await publish(publisher, forum.id, 'Before anyone subscribed')
    const signup = await reader.post(subscribe, { data: { email } })
    expect(signup.status()).toBe(200)
    const duplicate = await anotherReader.post(subscribe, { data: { email: '  ALICE@example.org  ' } })
    expect(duplicate.status()).toBe(200)
    expect(await duplicate.json()).toEqual(await signup.json())
    expect(await (await reader.get(inbox)).json()).toEqual([])

    expect((await publisher.post(`/api/forums/${forum.id}/sessions`, {
      data: { title: 'Rejected session', abstract: '', estimatedDurationMinutes: 5, presentationLanguage: 'French', format: 'talk' },
    })).status()).toBe(400)
    const { id: sessionId } = await publish(publisher, forum.id, 'After subscription')

    const { cookies } = await reader.storageState()
    expect(cookies).toContainEqual(expect.objectContaining({ name: 'open_online_forum_inbox', httpOnly: true, sameSite: 'Strict' }))
    const expectedMessages = [{
      from: 'Open Online Forums',
      forumName: 'Subscription ownership',
      sessionTitle: 'After subscription',
      authorHandle: 'bob.example.org',
      sessionPath: '/subscription-ownership/after-subscription',
      unsubscribePath: expect.stringMatching(/^\/demo\/unsubscribe\?token=/),
      footer: 'You received this email because this address is subscribed to Subscription ownership.\nupdates@example.org\nOpen Online Forums Demo, 100 Example Avenue, Example City, EX 00000',
    }]
    expect(await (await reader.get(inbox)).json()).toEqual(expectedMessages)
    expect(await (await anotherReader.get(inbox, { params: { email } })).json()).toEqual([])
    expect(await (await publisher.get(inbox)).json()).toEqual([])

    const sessionPath = `/api/forums/${forum.id}/sessions/${sessionId}`
    const expectedDid = 'did:plc:bob'
    const edit = await publisher.patch(sessionPath, {
      data: {
        title: 'A revised session', abstract: 'A revised abstract.', estimatedDurationMinutes: 12, presentationLanguage: 'English and French',
        expectedDid, expectedEditedAt: null,
      },
    })
    expect(edit.status()).toBe(200)
    expect(await (await reader.get(inbox)).json()).toEqual(expectedMessages)

    await expect(reader.post('/api/sign-out', { data: { expectedDid: 'did:plc:alice' } })).resolves.toBeOK()
    expect(await (await reader.get(inbox)).json()).toEqual(expectedMessages)
    await signIn(reader, 'bob')
    expect(await (await reader.get(inbox)).json()).toEqual(expectedMessages)
  } finally {
    await Promise.all([publisher.dispose(), anotherReader.dispose()])
  }
})

test('newsletter previews leave delivery on and one-click links affect only their original subscription', async ({ request, playwright, baseURL }) => {
  const reader = request
  const publisher = await demoApiRequest(playwright.request, baseURL)
  try {
    await signIn(publisher, 'bob')
    const forum = await createForum(publisher, 'Newsletter preview')
    const subscribe = `/api/forums/${forum.id}/subscribe`
    const data = { email: 'newsletter@example.org' }
    expect((await reader.post(subscribe, { data })).status()).toBe(200)
    await publish(publisher, forum.id, 'First issue')
    const [{ unsubscribePath }] = await (await reader.get(inbox)).json()
    const action = `/api${unsubscribePath}`

    expect(await (await reader.get(action)).json()).toEqual({ forumName: forum.name, unsubscribed: false })
    expect((await reader.post(action, { form: { 'List-Unsubscribe': 'Preview' } })).status()).toBe(400)
    await publish(publisher, forum.id, 'Second issue')
    expect(await (await reader.get(inbox)).json()).toHaveLength(2)

    expect((await reader.post(action, { form: { 'List-Unsubscribe': 'One-Click' } })).status()).toBe(200)
    expect(await (await reader.get(action)).json()).toEqual({ forumName: forum.name, unsubscribed: true })
    await publish(publisher, forum.id, 'Suppressed issue')
    expect(await (await reader.get(inbox)).json()).toHaveLength(2)

    expect((await reader.post(subscribe, { data })).status()).toBe(200)
    expect((await reader.post(action, { form: { 'List-Unsubscribe': 'One-Click' } })).status()).toBe(200)
    await publish(publisher, forum.id, 'New subscription issue')
    expect(await (await reader.get(inbox)).json()).toHaveLength(3)
  } finally {
    await publisher.dispose()
  }
})

async function signIn(request: APIRequestContext, account: 'alice' | 'bob') {
  const response = await request.post('/api/sign-in', { data: { account } })
  expect(response.status()).toBe(200)
  expect(await response.json()).toEqual({ did: `did:plc:${account}`, handle: `${account}.example.org` })
}

async function createForum(request: APIRequestContext, name: string) {
  const response = await request.post('/api/forums', { data: { name } })
  expect(response.status()).toBe(201)
  return await response.json() as { id: string; name: string }
}

async function publish(request: APIRequestContext, forumId: string, title: string) {
  const response = await request.post(`/api/forums/${forumId}/sessions`, {
    data: { title, abstract: 'A short abstract.', estimatedDurationMinutes: 5, presentationLanguage: 'French', format: 'talk' },
  })
  expect(response.status()).toBe(201)
  return await response.json() as { id: string }
}
