import { matchesGlob, relative } from 'node:path'
import { defineConfig, mergeConfig, type Plugin } from 'vite'
import demo from '../../../vite.config.ts'
import { instrumenter, sources } from './instrument.ts'

export function instrumentUi(): Plugin {
  return {
    name: 'instrument-ui',
    enforce: 'pre',
    transform(code, id) {
      const file = relative(process.cwd(), id)
      if (matchesGlob(file, sources)) return instrumenter.instrumentSync(code, file)
    },
    // Keep each tab's counters through full navigations and reloads.
    transformIndexHtml() {
      return [{
        tag: 'script',
        children: `
          window.__coverage__ = JSON.parse(sessionStorage.getItem('coverage') ?? '{}')
          addEventListener('pagehide', () => {
            sessionStorage.setItem('coverage', JSON.stringify(window.__coverage__))
          })
        `,
      }]
    },
  }
}

export default defineConfig(async env => mergeConfig(await demo(env), {
  plugins: [instrumentUi()],
}))
