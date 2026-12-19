import { globSync, readFileSync } from 'node:fs'
import type { FullConfig, Reporter, Suite } from '@playwright/test/reporter'
import coverage from 'istanbul-lib-coverage'
import report from 'istanbul-lib-report'
import reports from 'istanbul-reports'
import { instrumenter, sources } from './instrument.ts'

export default class UiCoverage implements Reporter {
  private suite!: Suite

  onBegin(_config: FullConfig, suite: Suite) {
    this.suite = suite
  }

  async onEnd() {
    try {
      const coverageMap = coverage.createCoverageMap({})
      for (const test of this.suite.allTests()) {
        for (const { name, body } of test.results.at(-1)?.attachments ?? []) {
          if (name === 'ui-coverage' && body) coverageMap.merge(JSON.parse(body.toString()))
        }
      }
      if (!coverageMap.files().length) throw new Error('No UI coverage collected.')

      // Files never imported in a browser still count in the report.
      for (const file of globSync(sources)) {
        if (coverageMap.files().includes(file)) continue
        instrumenter.instrumentSync(readFileSync(file, 'utf8'), file)
        coverageMap.addFileCoverage(instrumenter.lastFileCoverage())
      }
      const context = report.createContext({ dir: 'coverage/e2e', coverageMap })
      for (const format of ['html', 'json-summary', 'text-summary'] as const) {
        reports.create(format).execute(context)
      }
    } catch (error) {
      console.error(error)
      return { status: 'failed' as const }
    }
  }
}
