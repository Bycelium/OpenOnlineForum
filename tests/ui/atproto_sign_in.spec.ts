import { expect, type Page } from '@playwright/test'
import { callbackUrl } from '../support/atproto_site.ts'
import { test } from './atproto_fixtures.ts'

test.use({ viewport: { width: 390, height: 844 } })

async function expectSignInOptions(page: Page) {
  const options = page.getByRole('textbox', { name: 'ATProto handle' })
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
  await page.goto('/')
  await page.getByRole('link', { name: 'Sign in' }).click()
  await expectSignInOptions(page)
  await page.getByRole('button', { name: 'Alice @alice.example.org' }).click()
  await expect(page.getByRole('button', { name: 'Profile for @alice.example.org' })).toBeVisible()
})

test('a visitor can retry ATproto sign-in on the author form', async ({ page, authenticationSite }) => {
  const { origin, starts } = authenticationSite
  const returnTo = '/urban-bird-ecology/propose'
  await page.goto(`${origin}${returnTo}`)
  await expectSignInOptions(page)
  const handle = page.getByRole('textbox', { name: 'ATProto handle' })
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
  await expect(page.getByRole('heading', { name: 'Propose a session' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Session title' })).toBeVisible()
  expect(starts.map(value => value.replace(/^@/, ''))).toEqual(['unavailable.example.org', 'valid.example.org', 'valid.example.org'])
})

test('a reader returns to the exact public talk after signing in', async ({ page, authenticationSite }) => {
  const { origin } = authenticationSite
  const talk = `${origin}/mapping-the-ocean-floor/what-a-sonar-pass-can-miss`
  const proposalHeading = page.getByRole('heading', { name: 'What a sonar pass can miss' })
  await page.goto(talk)
  await expect(proposalHeading).toBeVisible()
  await page.getByRole('link', { name: 'Sign in' }).click()
  await expectSignInOptions(page)

  const approved = 'https://accounts.example.test/authorize/1'
  await page.route(approved, route => route.fulfill({
    status: 302,
    headers: { location: callbackUrl(origin, approved) },
  }))
  await page.getByRole('textbox', { name: 'ATProto handle' }).fill('reader.example.org')
  await page.getByRole('button', { name: 'Sign in with ATProto' }).click()
  await expect(page).toHaveURL(talk)
  await expect(proposalHeading).toBeVisible()
  await expect(page.getByRole('button', { name: 'Profile for @verified.example.org' })).toBeVisible()
})

test('the example handle rolls only while the empty field is unfocused', async ({ page }) => {
  await page.goto('/sign-in')
  const handle = page.getByRole('textbox', { name: 'ATProto handle' })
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
  const handle = page.getByRole('textbox', { name: 'ATProto handle' })
  await expect(handle).toHaveAttribute('placeholder', 'yourname.aster.id')
  await expect(page.locator('.handle-example')).toBeHidden()
})
