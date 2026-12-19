import { defineConfig, type Connect } from 'vite'
import { createForumApi } from './demo/forum_api.ts'

function registerForumApi(server: { middlewares: Connect.Server }) {
  server.middlewares.use(createForumApi())
}

const localServer = { host: '127.0.0.1', strictPort: true, cors: false }

export default defineConfig({
  plugins: [{
    name: 'forum-demo',
    configureServer: registerForumApi,
    configurePreviewServer: registerForumApi,
  }],
  server: { ...localServer, port: 5173 },
  preview: { ...localServer, port: 4173 },
})
