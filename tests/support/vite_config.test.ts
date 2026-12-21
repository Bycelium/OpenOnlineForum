import assert from 'node:assert/strict'
import { mkdtempDisposable } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { resolveConfig, type InlineConfig } from 'vite'
import { demoViteConfig } from '../../vite.config.ts'

test('the demo dev server denies deployment files alongside Vite defaults', async () => {
  await using root = await mkdtempDisposable(join(tmpdir(), 'forum-vite-'))
  const isolated: InlineConfig = { root: root.path, configFile: false, envDir: false }
  const defaults = await resolveConfig(isolated, 'serve')
  const demo = await resolveConfig({ ...demoViteConfig('development'), ...isolated }, 'serve')

  assert.deepEqual(demo.server.fs.deny, [...defaults.server.fs.deny, '**/infra/.deploy/**'])
})
