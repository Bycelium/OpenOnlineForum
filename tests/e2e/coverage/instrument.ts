import { createInstrumenter } from 'istanbul-lib-instrument'

export const sources = 'src/**/*.tsx'
export const instrumenter = createInstrumenter({
  esModules: true,
  parserPlugins: ['typescript', 'jsx'],
})
