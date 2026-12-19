import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { FullConfig, FullResult, Reporter, Suite, TestCase } from '@playwright/test/reporter'
import { walkthroughAttachmentPrefix } from './capture.ts'

const journeysDirectory = fileURLToPath(new URL('../../../docs/journeys/', import.meta.url))
const imageReference = /!\[[^\]\n]*\]\((?:\.\/)?(images\/[^/\s)]+\/[^/\s)]+\.png)\)/g

export default class PublishWalkthroughs implements Reporter {
  private tests: TestCase[] = []

  onBegin(_config: FullConfig, suite: Suite) {
    this.tests = suite.allTests()
  }

  async onEnd(result: FullResult) {
    if (result.status !== 'passed') return

    try {
      const journeys = new Set<string>()
      const images = new Map<string, Buffer>()
      for (const test of this.tests) {
        const journey = basename(test.location.file, '.spec.ts')
        journeys.add(journey)
        const run = test.results.at(-1)
        if (run?.status !== 'passed') throw new Error(`Walkthrough ${journey} must pass.`)
        for (const { name, path } of run.attachments) {
          if (!name.startsWith(walkthroughAttachmentPrefix)) continue
          const filename = name.slice(walkthroughAttachmentPrefix.length)
          const image = `images/${journey}/${filename}`
          if (!path || images.has(image)) {
            throw new Error(`Walkthrough ${journey} must capture ${filename} exactly once.`)
          }
          images.set(image, await readFile(path))
        }
      }

      const required = new Set<string>()
      for (const journey of journeys) {
        const markdown = await readFile(join(journeysDirectory, `${journey}.md`), 'utf8')
        const references = Array.from(markdown.matchAll(imageReference), ([, image]) => image)
          .filter(image => image.startsWith(`images/${journey}/`))
        if (references.length === 0) throw new Error(`Walkthrough ${journey} must reference its images.`)
        for (const image of references) required.add(image)
      }

      const missing = [...required].filter(image => !images.has(image))
      const unexpected = [...images.keys()].filter(image => !required.has(image))
      if (missing.length || unexpected.length) {
        throw new Error(`Walkthrough images differ from the journey documents.\nMissing: ${missing.join(', ') || 'none'}\nUnexpected: ${unexpected.join(', ') || 'none'}`)
      }

      for (const [image, png] of images) {
        const path = join(journeysDirectory, image)
        await mkdir(dirname(path), { recursive: true })
        await writeFile(path, png)
      }
    } catch (error) {
      console.error(error)
      return { status: 'failed' as const }
    }
  }
}
