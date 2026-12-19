import type { Page, TestInfo } from '@playwright/test'

export const walkthroughAttachmentPrefix = 'walkthrough:'

export async function captureWalkthrough(page: Page, name: string, testInfo: TestInfo) {
  if (testInfo.config.metadata.captureWalkthrough !== true) return
  if (!/^[a-z0-9_-]+$/.test(name)) throw new Error(`Invalid walkthrough image name ${name}.`)

  await page.mouse.move(0, 0)
  await page.evaluate(async () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    window.scrollTo(0, 0)
    await document.fonts.ready
  })
  const filename = `${name}.png`
  const path = testInfo.outputPath(filename)
  await page.screenshot({ path, animations: 'disabled', caret: 'hide', scale: 'css' })
  await testInfo.attach(walkthroughAttachmentPrefix + filename, { path, contentType: 'image/png' })
}
