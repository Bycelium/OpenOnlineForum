import { expect, type APIRequestContext } from '@playwright/test'
import { createServer } from 'vite'
import { demoViteConfig } from '../../../vite.config.ts'
import { demoApiRequest } from '../../support/demo_api_request.ts'
import { test } from '../../ui/isolated_demo.ts'

const inbox = '/api/demo/inbox'
const advanceDay = '/api/demo/advance-day'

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
    expect((await reader.get(advanceDay)).status()).toBe(404)
    expect((await fetch(new URL(advanceDay, baseURL), { method: 'POST' })).status).toBe(403)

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
    await publish(publisher, forum.id, 'Another new session')
    expect(await (await reader.get(inbox)).json()).toEqual([])
    await expect(reader.post(advanceDay)).resolves.toBeOK()

    const { cookies } = await reader.storageState()
    expect(cookies).toContainEqual(expect.objectContaining({ name: 'open_online_forum_inbox', httpOnly: true, sameSite: 'Strict' }))
    const expectedMessages = await (await reader.get(inbox)).json()
    expect(expectedMessages).toHaveLength(1)
    const [message] = expectedMessages
    expect(message).toMatchObject({
      kind: 'digest',
      subject: expect.stringContaining('Subscription ownership'),
      oneClickUnsubscribeUrl: expect.stringContaining('/api/email/forum/one-click?token='),
    })
    expect(message.html).toContain('/subscription-ownership/after-subscription')
    expect(message.html).toContain('/subscription-ownership/another-new-session')
    expect(message.html).toContain('/email/forum/unsubscribe?token=')
    expect(message.html).not.toContain('Before anyone subscribed')
    expect(message.html).not.toContain('Rejected session')
    expect(message).not.toHaveProperty('to')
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
    await expect(reader.post(advanceDay)).resolves.toBeOK()
    expect(await (await reader.get(inbox)).json()).toEqual(expectedMessages)

    await expect(reader.post('/api/sign-out', { data: { expectedDid: 'did:plc:alice' } })).resolves.toBeOK()
    expect(await (await reader.get(inbox)).json()).toEqual(expectedMessages)
    await signIn(reader, 'bob')
    expect(await (await reader.get(inbox)).json()).toEqual(expectedMessages)
  } finally {
    await Promise.all([publisher.dispose(), anotherReader.dispose()])
  }
})

test('digest previews leave delivery on and confirmation links affect only their original subscription', async ({ request, playwright, baseURL }) => {
  const reader = request
  const publisher = await demoApiRequest(playwright.request, baseURL)
  const anotherReader = await demoApiRequest(playwright.request, baseURL)
  try {
    await signIn(publisher, 'bob')
    const forum = await createForum(publisher, 'Digest preview')
    const subscribe = `/api/forums/${forum.id}/subscribe`
    const data = { email: 'digest@example.org' }
    const firstSignup = await reader.post(subscribe, { data })
    expect(firstSignup.status()).toBe(200)
    await publish(publisher, forum.id, 'First issue')
    await expect(reader.post(advanceDay)).resolves.toBeOK()
    const [{ oneClickUnsubscribeUrl }] = await (await reader.get(inbox)).json()
    const unsubscribe = new URL('/api/email/forum/unsubscribe', oneClickUnsubscribeUrl)
    unsubscribe.search = new URL(oneClickUnsubscribeUrl).search

    const preview = await reader.get(unsubscribe.href)
    expect(preview.headers()['referrer-policy']).toBe('no-referrer')
    expect(preview.headers()['cache-control']).toBe('no-store')
    expect(await preview.json()).toEqual({ forumName: forum.name, unsubscribed: false })
    expect((await fetch(unsubscribe, { method: 'POST' })).status).toBe(403)
    expect((await fetch(oneClickUnsubscribeUrl)).status).toBe(405)
    expect((await fetch(oneClickUnsubscribeUrl, {
      method: 'POST', body: new URLSearchParams({ 'List-Unsubscribe': 'Preview' }),
    })).status).toBe(400)
    expect((await fetch(oneClickUnsubscribeUrl, { method: 'POST', body: '{}' })).status).toBe(415)
    const nestedOneClick = new URL(oneClickUnsubscribeUrl)
    nestedOneClick.pathname += '/other'
    expect((await fetch(nestedOneClick, { method: 'POST' })).status).toBe(403)
    await publish(publisher, forum.id, 'Second issue')
    await expect(reader.post(advanceDay)).resolves.toBeOK()
    expect(await (await reader.get(inbox)).json()).toHaveLength(2)

    const form = new FormData()
    form.set('List-Unsubscribe', 'One-Click')
    expect((await fetch(oneClickUnsubscribeUrl, { method: 'POST', body: form })).status).toBe(200)
    expect(await (await reader.get(unsubscribe.href)).json()).toEqual({ forumName: forum.name, unsubscribed: true })
    await publish(publisher, forum.id, 'Suppressed issue')
    await expect(reader.post(advanceDay)).resolves.toBeOK()
    expect(await (await reader.get(inbox)).json()).toHaveLength(2)

    const rejoinSignup = await anotherReader.post(subscribe, { data })
    expect(rejoinSignup.status()).toBe(200)
    expect(await rejoinSignup.json()).toEqual(await firstSignup.json())
    expect(await (await anotherReader.get(inbox)).json()).toEqual([])
    await expect.poll(async () => (await (await reader.get(inbox)).json()).length).toBe(3)
    const [confirmation] = await (await reader.get(inbox)).json()
    expect(confirmation.kind).toBe('rejoin')
    const rejoinPath = confirmation.html.match(/\/email\/forum\/rejoin\?token=[^"<]+/)?.[0]
    expect(rejoinPath).toBeDefined()
    const rejoinUrl = new URL(`/api${rejoinPath}`, baseURL)
    expect(await (await reader.get(rejoinUrl.href)).json()).toEqual({ forumName: forum.name })
    expect(await (await reader.get(rejoinUrl.href)).json()).toEqual({ forumName: forum.name })
    expect((await fetch(rejoinUrl, { method: 'POST' })).status).toBe(403)
    await expect(reader.post(rejoinUrl.href)).resolves.toBeOK()
    expect((await reader.post(rejoinUrl.href)).status()).toBe(404)
    expect((await reader.get(rejoinUrl.href)).status()).toBe(404)

    expect((await fetch(oneClickUnsubscribeUrl, {
      method: 'POST', body: new URLSearchParams({ 'List-Unsubscribe': 'One-Click' }),
    })).status).toBe(200)
    await publish(publisher, forum.id, 'New subscription issue')
    await expect(reader.post(advanceDay)).resolves.toBeOK()
    const messages = await (await reader.get(inbox)).json()
    expect(messages).toHaveLength(4)
    expect(messages[0].html).toContain('New subscription issue')
    expect(messages[0].html).not.toContain('Suppressed issue')
    expect(await (await anotherReader.get(inbox)).json()).toEqual([])
  } finally {
    await Promise.all([publisher.dispose(), anotherReader.dispose()])
  }
})

test('unknown token requests are unavailable and an expired rejoin link cannot subscribe', async ({ request }) => {
  const unknown = '/api/email/forum/unsubscribe?token=unknown'
  expect((await request.get(unknown)).status()).toBe(404)
  expect((await request.post(unknown)).status()).toBe(404)
  expect((await request.post('/api/email/forum/one-click?token=unknown', {
    form: { 'List-Unsubscribe': 'One-Click' },
  })).status()).toBe(404)

  await signIn(request, 'bob')
  const forum = await createForum(request, 'Rejoin link expiry')
  const subscribe = `/api/forums/${forum.id}/subscribe`
  const data = { email: 'expiry@example.org' }
  await expect(request.post(subscribe, { data })).resolves.toBeOK()
  await publish(request, forum.id, 'A new result')
  await expect(request.post(advanceDay)).resolves.toBeOK()
  const [{ oneClickUnsubscribeUrl }] = await (await request.get(inbox)).json()
  await expect(request.post(oneClickUnsubscribeUrl, { form: { 'List-Unsubscribe': 'One-Click' } })).resolves.toBeOK()
  await expect(request.post(subscribe, { data })).resolves.toBeOK()
  await expect.poll(async () => (await (await request.get(inbox)).json()).length).toBe(2)
  const [confirmation] = await (await request.get(inbox)).json()
  const rejoinPath = confirmation.html.match(/\/email\/forum\/rejoin\?token=[^"<]+/)?.[0]
  expect(rejoinPath).toBeDefined()
  await expect(request.get(`/api${rejoinPath}`)).resolves.toBeOK()

  await expect(request.post(advanceDay)).resolves.toBeOK()
  await expect(request.post(advanceDay)).resolves.toBeOK()
  expect((await request.get(`/api${rejoinPath}`)).status()).toBe(404)
  expect((await request.post(`/api${rejoinPath}`)).status()).toBe(404)
})

test('the local delivery override uses only the configured mailbox and keeps the capture inbox empty', async ({ playwright }, testInfo) => {
  const deliveries: { to: string; kind: string }[] = []
  const recipient = 'test-inbox@example.org'
  let advance: (() => Promise<void>) | undefined
  const config = demoViteConfig('walkthrough', { mail: {
    recipient, from: 'Open Online Forums <updates@example.org>',
    replyTo: 'updates@example.org', postalAddress: '100 Example Avenue',
    onReady(delivery) { advance = delivery.advanceDeliveryDay },
    sender: { async send(message) {
      deliveries.push(message)
      return { status: 'accepted', providerMessageId: message.key }
    } },
  } })
  const server = await createServer({
    ...config, configFile: false, cacheDir: testInfo.outputPath('mail-vite-cache'),
    server: { ...config.server, port: 0 },
  })
  try {
    await server.listen()
    const request = await demoApiRequest(playwright.request, server.resolvedUrls?.local[0])
    try {
      await signIn(request, 'bob')
      const forum = await createForum(request, 'Local delivery override')
      const subscribe = `/api/forums/${forum.id}/subscribe`
      const denied = await request.post(subscribe, { data: { email: 'someone-else@example.org' } })
      const allowed = await request.post(subscribe, { data: { email: 'TEST-INBOX@example.org' } })
      expect(denied.status()).toBe(200)
      expect(allowed.status()).toBe(200)
      expect(await denied.json()).toEqual(await allowed.json())
      await publish(request, forum.id, 'Latest local result')
      expect(deliveries).toEqual([])
      expect((await request.post(advanceDay)).status()).toBe(404)
      expect(deliveries).toEqual([])
      if (!advance) throw new Error('The terminal delivery controls are unavailable.')
      await advance()
      expect(deliveries).toEqual([expect.objectContaining({ to: recipient, kind: 'digest' })])
      expect((await request.get(inbox)).status()).toBe(404)
    } finally {
      await request.dispose()
    }
  } finally {
    await server.close()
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
