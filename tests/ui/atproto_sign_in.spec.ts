import { expect, type Page } from '@playwright/test'
import { callbackUrl } from '../support/atproto_site.ts'
import { test } from './atproto_fixtures.ts'

test.use({ viewport: { width: 390, height: 844 } })

const profileSearch = 'https://public.api.bsky.app/xrpc/app.bsky.actor.searchActorsTypeahead?**'
const profileMatches = [
  { handle: 'atlas.example.org', displayName: 'Atlas Research' },
  { handle: 'atlas-team.example.org', displayName: 'Atlas Team' },
]

function deferredSignal() {
  let resolve = () => {}
  const promise = new Promise<void>(settle => { resolve = settle })
  return { promise, resolve }
}

test.beforeEach(async ({ page }) => {
  await page.route(profileSearch, route => route.fulfill({ json: { actors: [] } }))
})

test('selecting a public match starts sign-in and keeps the preview on a startup error', async ({
  page, authenticationSite,
}) => {
  const { origin, starts } = authenticationSite
  await page.route(profileSearch, route => route.fulfill({
    json: { actors: [{ handle: 'unavailable.example.org', displayName: 'Unreachable account' }] },
  }))
  const requestedStart = deferredSignal()
  const releaseStart = deferredSignal()
  let startRequests = 0
  await page.route(`${origin}/api/auth/start`, async route => {
    startRequests++
    requestedStart.resolve()
    await releaseStart.promise
    await route.continue()
  })
  await page.goto(`${origin}/sign-in`)
  const handle = page.getByRole('combobox', { name: 'ATProto handle' })
  await handle.fill('  @UNAVA  ')
  const match = page.getByRole('option', { name: 'Unreachable account @unavailable.example.org' })
  await expect(match).toBeVisible()
  await match.hover()
  expect(starts).toEqual([])
  await match.click()
  try {
    await requestedStart.promise
    await expect(handle).toHaveValue('unavailable.example.org')
    await expect(page.getByRole('status')).toContainText('Unreachable account')
    await expect(page.getByRole('button', { name: 'Signing in…' })).toBeDisabled()
    await handle.press('Enter')
    await page.getByRole('button', { name: 'Alice @alice.example.org' }).dispatchEvent('click')
  } finally {
    releaseStart.resolve()
  }
  await expect(page.getByRole('alert')).toHaveText('Sign-in could not be started. Check your handle and try again.')
  await expect(page.getByRole('status')).toContainText('Unreachable account')
  expect(starts).toEqual(['unavailable.example.org'])
  expect(startRequests).toBe(1)
})

test('the account list supports keyboard navigation, dismissal, and sign-in', async ({ page, authenticationSite }) => {
  const { origin, starts } = authenticationSite
  await page.route(profileSearch, route => route.fulfill({ json: { actors: profileMatches } }))
  const approved = 'https://accounts.example.test/authorize/1'
  await page.route(approved, route => route.fulfill({
    status: 302,
    headers: { location: callbackUrl(origin, approved) },
  }))
  await page.goto(`${origin}/sign-in`)
  const handle = page.getByRole('combobox', { name: 'ATProto handle' })
  const matches = page.getByRole('listbox', { name: 'Public account matches' })
  const team = matches.getByRole('option', { name: 'Atlas Team @atlas-team.example.org' })
  await handle.fill('atlas')
  await expect(matches).toBeVisible()
  await expect(handle).toHaveAttribute('aria-expanded', 'true')
  await handle.press('ArrowDown')
  await expect(matches.getByRole('option', { name: 'Atlas Research @atlas.example.org' })).toHaveAttribute('aria-selected', 'true')
  await handle.press('ArrowDown')
  await expect(team).toHaveAttribute('aria-selected', 'true')
  await expect(handle).toHaveAttribute('aria-activedescendant', (await team.getAttribute('id'))!)
  await expect(handle).toBeFocused()
  await handle.press('Escape')
  await expect(matches).toBeHidden()
  await expect(handle).toHaveValue('atlas')
  expect(starts).toEqual([])
  await handle.press('ArrowUp')
  await expect(team).toHaveAttribute('aria-selected', 'true')
  await handle.press('Enter')
  await expect(page.getByRole('button', { name: 'Profile for @verified.example.org' })).toBeVisible()
  expect(starts).toEqual(['atlas-team.example.org'])
})

test('public matches float beneath the handle on the author form without moving its actions', async ({
  page, authenticationSite,
}) => {
  const { origin, starts } = authenticationSite
  await page.setViewportSize({ width: 320, height: 540 })
  await page.route(profileSearch, route => route.fulfill({
    json: { actors: [...profileMatches, ...['lab', 'library', 'survey'].map(suffix => ({
      handle: `atlas-research-collective-for-ocean-floor-mapping.${suffix}.example.org`,
      displayName: 'Atlas Research Collective for Ocean Floor Mapping',
    }))] },
  }))
  await page.goto(`${origin}/urban-bird-ecology/propose`)
  const handle = page.getByRole('combobox', { name: 'ATProto handle' })
  const signIn = page.getByRole('button', { name: 'Sign in with ATProto' })
  const demo = page.getByRole('button', { name: 'Alice @alice.example.org' })
  const handleBefore = (await handle.boundingBox())!
  const signInBefore = (await signIn.boundingBox())!
  const demoBefore = await demo.boundingBox()

  await handle.fill('atlas')
  const matches = page.getByRole('listbox', { name: 'Public account matches' })
  await expect(matches).toBeVisible()
  const bounds = (await matches.boundingBox())!
  expect(bounds.x).toBe(handleBefore.x)
  expect(bounds.width).toBe(handleBefore.width)
  expect(bounds.y).toBeGreaterThanOrEqual(handleBefore.y + handleBefore.height)
  expect(bounds.y).toBeLessThan(signInBefore.y)
  expect(bounds.y + bounds.height).toBeGreaterThan(signInBefore.y + signInBefore.height)
  expect(await signIn.boundingBox()).toEqual(signInBefore)
  expect(await demo.boundingBox()).toEqual(demoBefore)
  expect(await matches.evaluate(list => list.scrollHeight)).toBeGreaterThan(bounds.height)
  const last = matches.getByRole('option').last()
  await handle.press('ArrowUp')
  await expect(last).toHaveAttribute('aria-selected', 'true')
  await expect(last.getByText('@atlas-research-collective-for-ocean-floor-mapping.survey.example.org', {
    exact: true,
  })).toBeInViewport({ ratio: 1 })
  await expect(last).toHaveAccessibleName(/@atlas-research-collective-for-ocean-floor-mapping\.survey\.example\.org$/)
  await expect(page.getByText('Choose a Bluesky result to sign in.')).toHaveCount(0)
  expect(starts).toEqual([])
})

test.describe('touch account choices', () => {
  test.use({ hasTouch: true, isMobile: true })

  test('tapping an account match starts sign-in', async ({ page, authenticationSite }) => {
    const { origin, starts } = authenticationSite
    await page.route(profileSearch, route => route.fulfill({ json: { actors: profileMatches } }))
    const approved = 'https://accounts.example.test/authorize/1'
    await page.route(approved, route => route.fulfill({
      status: 302,
      headers: { location: callbackUrl(origin, approved) },
    }))
    await page.goto(`${origin}/sign-in`)
    const handle = page.getByRole('combobox', { name: 'ATProto handle' })
    const matches = page.getByRole('listbox')
    await handle.fill('atlas')
    await expect(matches).toBeVisible()
    await page.getByRole('heading', { name: 'Sign in', exact: true }).tap()
    await expect(matches).toBeHidden()
    await expect(handle).toHaveValue('atlas')
    await handle.tap()
    await expect(matches).toBeVisible()
    expect(starts).toEqual([])
    await page.getByRole('option', { name: 'Atlas Research @atlas.example.org' }).tap()
    await expect(page.getByRole('button', { name: 'Profile for @verified.example.org' })).toBeVisible()
    expect(starts).toEqual(['atlas.example.org'])
  })
})

test('typing an exact handle previews the profile and falls back if its avatar cannot load', async ({
  page, authenticationSite,
}) => {
  const { origin, starts } = authenticationSite
  const avatar = 'https://cdn.bsky.app/img/avatar/plain/atlas/avatar@jpeg'
  const avatarRequestPattern = /^https:\/\/cdn\.bsky\.app\/img\/avatar(?:_thumbnail)?\/plain\/atlas\/avatar@jpeg$/
  await page.route(avatarRequestPattern, route => route.abort())
  await page.route(profileSearch, route => route.fulfill({
    json: { actors: [{ ...profileMatches[0], avatar }, profileMatches[1]] },
  }))
  await page.goto(`${origin}/sign-in`)
  const handle = page.getByRole('combobox', { name: 'ATProto handle' })
  const preview = page.getByRole('status')
  const avatarRequest = page.waitForRequest(avatarRequestPattern)
  await handle.fill('@Atlas.Example.Org')
  await avatarRequest
  await expect(preview).toContainText('Atlas Research')
  await expect(preview).toContainText('@atlas.example.org')
  await expect(preview.locator('img')).toHaveCount(0)
  await expect(preview.getByText('A', { exact: true })).toBeVisible()
  await expect(handle).toHaveValue('@Atlas.Example.Org')
  await expect(page.getByRole('listbox')).toBeHidden()
  expect(starts).toEqual([])
  await handle.fill('atl')
  await expect(preview).toBeHidden()
  await expect(page.getByRole('listbox')).toBeVisible()
  await handle.press('Tab')
  await expect(page.getByRole('listbox')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Sign in with ATProto' })).toBeFocused()
  await handle.focus()
  await expect(page.getByRole('listbox')).toBeVisible()
  await page.getByRole('heading', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('listbox')).toBeHidden()
  expect(starts).toEqual([])
})

test('lookup starts at three handle characters, waits 100 ms for edits, and cancels stale requests', async ({ page }) => {
  const finishFirst = deferredSignal()
  const firstResponse = deferredSignal()
  const queries: Array<[string | null, string | null]> = []
  await page.route(profileSearch, async route => {
    const { searchParams } = new URL(route.request().url())
    const query = searchParams.get('q')
    queries.push([query, searchParams.get('limit')])
    if (query === 'atl') {
      await finishFirst.promise
      try {
        await route.fulfill({ json: { actors: [profileMatches[0]] } })
      } finally {
        firstResponse.resolve()
      }
      return
    }
    await route.fulfill({
      json: { actors: [{ handle: 'atlas-team.example.org', displayName: '@Atlas-Team.Example.Org' }] },
    })
  })
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(1000)
  await page.goto('/sign-in')
  const handle = page.getByRole('combobox', { name: 'ATProto handle' })
  for (const input of ['a', '@at', 'reader@example.org', 'https://example.org', 'private words']) {
    await handle.fill(input)
    await page.clock.runFor(300)
  }
  expect(queries).toEqual([])

  const requestFor = (query: string) => page.waitForRequest(request =>
    request.url().includes(`searchActorsTypeahead?q=${query}&`), { timeout: 3000 })
  const firstRequest = requestFor('atl')
  try {
    await handle.fill('  @ATL  ')
    await firstRequest
    const cancelled = page.waitForEvent('requestfailed', request =>
      request.url().includes('searchActorsTypeahead?q=atl&'))
    await handle.fill('atlas')
    await page.clock.runFor(99)
    expect(queries).toEqual([['atl', '5']])
    const requestAt100ms = requestFor('atlas')
    await page.clock.runFor(1)
    await requestAt100ms
    await cancelled
    const current = page.getByRole('option', { name: '@atlas-team.example.org', exact: true })
    await expect(current).toBeVisible()
    await expect(current.getByText('A', { exact: true })).toBeVisible()
  } finally {
    finishFirst.resolve()
  }
  await firstResponse.promise
  await expect(page.getByRole('option')).toHaveAccessibleName('@atlas-team.example.org')
  expect(queries).toEqual([['atl', '5'], ['atlas', '5']])
  for (const input of ['@at', '', 'private words']) {
    await handle.fill(input)
    await expect(page.getByRole('listbox')).toBeHidden()
    const immediateRequest = requestFor('atlas')
    await handle.fill('atlas')
    await immediateRequest
    await expect(page.getByRole('listbox')).toBeVisible()
  }
  expect(queries).toEqual([['atl', '5'], ['atlas', '5'], ['atlas', '5'], ['atlas', '5'], ['atlas', '5']])
})

test('a typed handle can be submitted after dismissing matches, with Enter, or when lookup fails', async ({
  page, authenticationSite,
}) => {
  const { origin, starts } = authenticationSite
  let lookupUnavailable = false
  await page.route(profileSearch, route => lookupUnavailable
    ? route.abort()
    : route.fulfill({ json: { actors: profileMatches } }))
  await page.goto(`${origin}/sign-in`)
  const handle = page.getByRole('combobox', { name: 'ATProto handle' })
  const matches = page.getByRole('listbox')
  const signIn = page.getByRole('button', { name: 'Sign in with ATProto' })
  await handle.fill('unavailable.example.org')
  await expect(matches).toBeVisible()
  await page.getByRole('heading', { name: 'Sign in', exact: true }).click()
  await expect(matches).toBeHidden()
  expect(starts).toEqual([])
  await signIn.click()
  await expect(page.getByRole('alert')).toBeVisible()
  expect(starts).toEqual(['unavailable.example.org'])
  await handle.fill(' unavailable.example.org ')
  await expect(matches).toBeVisible()
  await handle.press('Enter')
  await expect(page.getByRole('alert')).toBeVisible()
  expect(starts).toEqual(['unavailable.example.org', 'unavailable.example.org'])

  lookupUnavailable = true
  const failure = page.waitForEvent('requestfailed', request => request.url().includes('searchActorsTypeahead'))
  const approved = 'https://accounts.example.test/authorize/3'
  await page.route(approved, route => route.fulfill({
    status: 302,
    headers: { location: callbackUrl(origin, approved) },
  }))
  await handle.fill('reader.example.org')
  await failure
  await expect(matches).toBeHidden()
  await signIn.click()
  await expect(page.getByRole('button', { name: 'Profile for @verified.example.org' })).toBeVisible()
  expect(starts).toEqual(['unavailable.example.org', 'unavailable.example.org', 'reader.example.org'])
})

test('demo sign-in remains available while account matches are shown', async ({ page, authenticationSite }) => {
  const { origin, starts } = authenticationSite
  await page.route(profileSearch, route => route.fulfill({ json: { actors: profileMatches } }))
  await page.goto(`${origin}/sign-in`)
  await page.getByRole('combobox', { name: 'ATProto handle' }).fill('atlas')
  await expect(page.getByRole('listbox')).toBeVisible()
  await page.getByRole('button', { name: 'Bob @bob.example.org' }).click()
  await expect(page.getByRole('button', { name: 'Profile for @bob.example.org' })).toBeVisible()
  expect(starts).toEqual([])
})

async function expectSignInOptions(page: Page) {
  const options = page.getByRole('combobox', { name: 'ATProto handle' })
    .or(page.getByRole('button', { name: 'Sign in with ATProto', exact: true }))
    .or(page.getByText('Demo accounts', { exact: true }))
    .or(page.getByRole('button', { name: 'Alice @alice.example.org' }))
    .or(page.getByRole('button', { name: 'Bob @bob.example.org' }))
  await expect(options).toHaveCount(5)
  await expect(options.nth(0)).toHaveAccessibleName('ATProto handle')
  await expect(options.nth(1)).toHaveAccessibleName('Sign in with ATProto')
  await expect(options.nth(2)).toHaveText('Demo accounts')
  await expect(options.nth(3)).toHaveAccessibleName('Alice @alice.example.org')
  await expect(options.nth(4)).toHaveAccessibleName('Bob @bob.example.org')
}

test('the default demo offers ATproto and both example accounts in one sign-in page', async ({ page }) => {
  let lookups = 0
  await page.route(profileSearch, route => {
    lookups++
    return route.abort()
  })
  await page.goto('/')
  await page.getByRole('link', { name: 'Sign in' }).click()
  await expectSignInOptions(page)
  await page.getByRole('button', { name: 'Alice @alice.example.org' }).click()
  await expect(page.getByRole('button', { name: 'Profile for @alice.example.org' })).toBeVisible()
  expect(lookups).toBe(0)
})

test('a visitor can retry ATproto sign-in on the author form', async ({ page, authenticationSite }) => {
  const { origin, starts } = authenticationSite
  const returnTo = '/urban-bird-ecology/propose'
  await page.goto(`${origin}${returnTo}`)
  await expectSignInOptions(page)
  const handle = page.getByRole('combobox', { name: 'ATProto handle' })
  const signInButton = page.getByRole('button', { name: 'Sign in with ATProto' })

  await handle.fill('unavailable.example.org')
  await handle.press('Enter')
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(handle).toBeEditable()

  const denied = 'https://accounts.example.test/authorize/2'
  await page.route(denied, route => route.fulfill({
    status: 302,
    headers: { location: callbackUrl(origin, denied, 'error=access_denied') },
  }))
  await handle.fill('@valid.example.org')
  await signInButton.click()
  await expect(page).toHaveURL(`${origin}${returnTo}?signInError=1`)
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(handle).toBeEditable()

  const approved = 'https://accounts.example.test/authorize/3'
  await page.route(approved, route => route.fulfill({
    status: 302,
    headers: { location: callbackUrl(origin, approved) },
  }))
  await handle.fill('@valid.example.org')
  await signInButton.click()
  await expect(page).toHaveURL(`${origin}${returnTo}`)
  await expect(page.getByRole('heading', { name: 'Add a session' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Session title' })).toBeVisible()
  expect(starts.map(value => value.replace(/^@/, ''))).toEqual(['unavailable.example.org', 'valid.example.org', 'valid.example.org'])
})

test('a reader returns to the exact public talk after signing in', async ({ page, authenticationSite }) => {
  const { origin } = authenticationSite
  const talk = `${origin}/mapping-the-ocean-floor/what-a-sonar-pass-can-miss`
  const sessionHeading = page.getByRole('heading', { name: 'What a sonar pass can miss' })
  await page.goto(talk)
  await expect(sessionHeading).toBeVisible()
  await page.getByRole('link', { name: 'Sign in' }).click()
  await expectSignInOptions(page)

  const approved = 'https://accounts.example.test/authorize/1'
  await page.route(approved, route => route.fulfill({
    status: 302,
    headers: { location: callbackUrl(origin, approved) },
  }))
  await page.getByRole('combobox', { name: 'ATProto handle' }).fill('reader.example.org')
  await page.getByRole('button', { name: 'Sign in with ATProto' }).click()
  await expect(page).toHaveURL(talk)
  await expect(sessionHeading).toBeVisible()
  await expect(page.getByRole('button', { name: 'Profile for @verified.example.org' })).toBeVisible()
})

test('the example handle rolls only while the empty field is unfocused', async ({ page }) => {
  await page.goto('/sign-in')
  const handle = page.getByRole('combobox', { name: 'ATProto handle' })
  const examples = page.locator('.handle-example')
  const track = examples.locator('.handle-example-track')
  await expect(handle).toHaveAttribute('placeholder', 'yourname.aster.id')
  await expect(examples).toHaveAttribute('aria-hidden', 'true')
  await expect(track.locator('span')).toHaveText([
    'yourname.aster.id', 'yourname.bsky.social', 'yourname.eurosky.social', 'yourname.aster.id',
  ])
  const alignments = await track.evaluate(element => {
    const animation = element.getAnimations()[0]
    animation.pause()
    const container = element.parentElement!
    const rows = element.querySelectorAll('span')
    return [0, 2000, 4000, 6000].map((time, index) => {
      animation.currentTime = time
      return rows[index === 3 ? 0 : index].getBoundingClientRect().top - container.getBoundingClientRect().top
    })
  })
  for (const alignment of alignments) expect(Math.abs(alignment)).toBeLessThan(1)
  await handle.focus()
  await expect(examples).toBeHidden()
  await handle.fill('@researcher.example')
  await handle.blur()
  await expect(examples).toBeHidden()
  await expect(handle).toHaveValue('@researcher.example')
  await handle.fill('')
  await handle.blur()
  await expect(examples).toBeVisible()
})

test('reduced motion keeps a static example handle', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/sign-in')
  const handle = page.getByRole('combobox', { name: 'ATProto handle' })
  await expect(handle).toHaveAttribute('placeholder', 'yourname.aster.id')
  await expect(page.locator('.handle-example')).toBeHidden()
})
