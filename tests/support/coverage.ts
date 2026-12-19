import { globSync } from 'node:fs'

const root = new URL('../../', import.meta.url)
const sources = globSync('src/{domain,use_cases}/**/*.ts', { cwd: root })

// Node reports coverage only for loaded modules.
await Promise.all(sources.map(source => import(new URL(source, root).href)))
