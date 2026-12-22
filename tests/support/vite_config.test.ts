import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtempDisposable, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setImmediate as nextTurn } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { resolveConfig, type InlineConfig, type Plugin, type ViteDevServer } from 'vite'
import { demoViteConfig, projectViteConfig } from '../../vite.config.ts'

test('the demo dev server denies private files and keeps dotenv settings out of the client', async () => {
  await using root = await mkdtempDisposable(join(tmpdir(), 'forum-vite-'))
  await writeFile(join(root.path, '.env'), 'VITE_MAIL_ENV_PROBE=private-setting-for-tests\n')
  const isolated: InlineConfig = { root: root.path, configFile: false }
  const defaults = await resolveConfig(isolated, 'serve')
  const demo = await resolveConfig({ ...demoViteConfig('development'), ...isolated }, 'serve')

  assert.deepEqual(demo.server.fs.deny, [...defaults.server.fs.deny, '**/infra/.deploy/**'])
  assert.ok(demo.server.fs.deny.includes('.env'))
  assert.equal(defaults.env.VITE_MAIL_ENV_PROBE, 'private-setting-for-tests')
  assert.equal(demo.env.VITE_MAIL_ENV_PROBE, undefined)
})

test('only the manual development command reads the local Lettermint configuration', async context => {
  await using root = await mkdtempDisposable(join(tmpdir(), 'forum-mail-mode-'))
  const file = pathToFileURL(join(root.path, '.env'))
  await writeFile(file, 'LETTERMINT_TOKEN=private-setting-for-tests\n')
  const warn = context.mock.method(console, 'warn', () => {})

  await projectViteConfig({ command: 'serve', mode: 'development' }, file)
  await projectViteConfig({ command: 'serve', mode: 'walkthrough' }, file)
  await projectViteConfig({ command: 'serve', mode: 'demo', isPreview: true }, file)
  await projectViteConfig({ command: 'build', mode: 'demo' }, file)
  await projectViteConfig({ command: 'build', mode: 'production' }, file)
  assert.equal(warn.mock.callCount(), 0)

  await projectViteConfig({ command: 'serve', mode: 'demo' }, file)
  assert.equal(warn.mock.callCount(), 1)
  const notice = warn.mock.calls[0].arguments.join(' ')
  assert.match(notice, /pnpm run setup.*Capturing mail locally/)
  assert.doesNotMatch(notice, /private-setting-for-tests/)
})

test('demo mail instructions follow the Local URL and link to the forum on the listening port', async context => {
  const config = demoViteConfig('demo', { terminal: true })
  const configureServer = (config.plugins as Plugin[]).find(plugin => plugin.name === 'forum-demo')?.configureServer
  assert.ok(typeof configureServer === 'function')
  const localUrl = 'http://127.0.0.1:49173/'
  const output: string[] = []
  context.mock.method(console, 'log', (line: string) => { output.push(line) })
  const bindCLIShortcuts = context.mock.fn<ViteDevServer['bindCLIShortcuts']>()
  const httpServer = Object.assign(new EventEmitter(), { listening: true })
  const server = { config, httpServer, middlewares: { use() {} }, resolvedUrls: { local: [localUrl], network: [] }, bindCLIShortcuts }
  configureServer.call(undefined as never, server as unknown as ViteDevServer)

  httpServer.emit('listening')
  output.push(`Local: ${localUrl}`)
  await nextTurn()

  assert.deepEqual(output.slice(0, 1), [`Local: ${localUrl}`], output.join('\n'))
  const guidance = output.slice(1).join('\n')
  assert.ok(guidance.includes(new URL('urban-bird-ecology', localUrl).href))
  assert.doesNotMatch(guidance, /\/api\/demo\/inbox/)
  assert.match(guidance, /Notify me by email[\s\S]*publish[\s\S]*next-day/)
  assert.equal(bindCLIShortcuts.mock.calls[0].arguments[0]?.customShortcuts?.[0].key, 'next-day')
})
