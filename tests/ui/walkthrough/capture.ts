import type { Page, TestInfo } from '@playwright/test'

export const walkthroughAttachmentPrefix = 'walkthrough:'

export async function captureWalkthrough(
  page: Page, name: string, testInfo: TestInfo, { fullViewport = false }: { fullViewport?: boolean } = {},
) {
  if (testInfo.config.metadata.captureWalkthrough !== true) return
  if (!/^[a-z0-9_-]+$/.test(name)) throw new Error(`Invalid walkthrough image name ${name}.`)

  await page.mouse.move(0, 0)
  const clip = await page.evaluate(async fullViewport => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    window.scrollTo(0, 0)
    await document.fonts.ready
    if (fullViewport) return

    const main = document.querySelector('main')
    if (!main || document.querySelector('dialog:modal') || window.scrollY || window.scrollX) return

    let bottom = main.getBoundingClientRect().bottom
    for (const dialog of document.querySelectorAll('dialog, [role="dialog"]')) {
      if (dialog.checkVisibility({ visibilityProperty: true })) {
        bottom = Math.max(bottom, dialog.getBoundingClientRect().bottom + 16)
      }
    }
    const height = Math.ceil(bottom)
    if (height <= 0 || height >= window.innerHeight || window.innerWidth <= 0) return
    return { x: 0, y: 0, width: window.innerWidth, height }
  }, fullViewport)
  const filename = `${name}.png`
  const path = testInfo.outputPath(filename)
  await page.screenshot({ path, clip, animations: 'disabled', caret: 'hide', scale: 'css' })
  await testInfo.attach(walkthroughAttachmentPrefix + filename, { path, contentType: 'image/png' })
}
