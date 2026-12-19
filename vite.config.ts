import { defineConfig, type Connect } from 'vite'
import { createForumApi } from './demo/forum_api.ts'

const localServer = { host: '127.0.0.1', strictPort: true, cors: false }

export default defineConfig(({ mode }) => {
  const now = mode === 'walkthrough' ? () => new Date('2026-12-19T09:00:00Z') : undefined

  function registerForumApi(server: { middlewares: Connect.Server }) {
    server.middlewares.use(createForumApi({ now }))
  }

  return {
    plugins: [{
      name: 'forum-demo',
      configureServer: registerForumApi,
      configurePreviewServer: registerForumApi,
    }],
    server: { ...localServer, port: 5173 },
    preview: { ...localServer, port: 4173 },
  }
})
