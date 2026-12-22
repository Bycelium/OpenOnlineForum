import { once } from 'node:events'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { atprotoCallbackPath, createAtprotoAuthentication } from '../src/adapters/authentication/atproto/index.ts'
import { createLettermintSender } from '../src/adapters/email/lettermint/sender.ts'
import { createLettermintWebhook } from '../src/adapters/email/lettermint/webhook.ts'
import { createAtprotoPersistence } from '../src/adapters/persistence/atproto/index.ts'
import { createForumEmailStore } from '../src/adapters/persistence/forum_emails/index.ts'
import { createForumEmails } from '../src/use_cases/forum_emails/forum_emails.ts'
import { readHostedConfig } from './config.ts'
import { runHostedMailWorker } from './mail_worker.ts'
import { createHostedHandler } from './server.ts'

async function run() {
  const shutdown = new AbortController()
  const stop = () => shutdown.abort()
  const stopping = once(shutdown.signal, 'abort')
  const fetchBeforeShutdown: typeof fetch = (input, init) => fetch(input, {
    ...init,
    signal: init?.signal ? AbortSignal.any([shutdown.signal, init.signal]) : shutdown.signal,
  })
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  let persistence: Awaited<ReturnType<typeof createAtprotoPersistence>> | undefined
  try {
    const config = readHostedConfig(process.env)
    persistence = await createAtprotoPersistence({ ...config.pds, appViewPath: config.appViewPath, initialSync: 'background' })
    const store = createForumEmailStore(config.mail.databaseFile)
    try {
      const emails = createForumEmails({
        forumQueries: persistence.forumQueries,
        sessionQueries: persistence.sessionQueries,
        store,
        origin: config.origin,
        from: config.mail.from,
        replyTo: config.mail.replyTo,
        postalAddress: config.mail.postalAddress,
        sender: createLettermintSender({ ...config.mail, fetch: fetchBeforeShutdown }),
        onHeld: () => console.error('A forum email delivery is on hold pending provider reconciliation.'),
        onRejected: () => console.error('The mail provider permanently rejected a forum email delivery.'),
      })
      const webhook = createLettermintWebhook({
        secret: config.mail.webhookSecret,
        recordFeedback: emails.recordFeedback,
      })
      const handler = await createHostedHandler({
        origin: config.origin,
        lexiconNamespace: config.pds.lexiconNamespace,
        atproto: createAtprotoAuthentication(`${config.origin}${atprotoCallbackPath}`, {
          lexiconNamespace: config.pds.lexiconNamespace,
        }),
        persistence,
        assetsDirectory: fileURLToPath(new URL('../dist/', import.meta.url)),
        mail: { emails, webhook },
      })
      if (shutdown.signal.aborted) return

      const server = createServer({
        headersTimeout: 10_000,
        requestTimeout: 30_000,
        connectionsCheckingInterval: 1_000,
        maxHeaderSize: 16_384,
      }, handler)
      const closed = once(server, 'close')
      let worker: Promise<void> | undefined
      try {
        await Promise.race([once(server.listen(config.port, config.host), 'listening'), closed])
        console.log(`Hosted forums listening on ${config.host} port ${config.port} for ${config.origin}.`)
        worker = runHostedMailWorker({
          emails,
          store,
          signal: shutdown.signal,
          onFailure: () => console.error('The forum email worker could not finish its current run.'),
        })
        await Promise.race([stopping, closed, worker])
      } finally {
        stop()
        try {
          if (server.listening) {
            const deadline = setTimeout(() => server.closeAllConnections(), 10_000).unref()
            try {
              await server[Symbol.asyncDispose]()
            } finally {
              clearTimeout(deadline)
            }
          }
        } finally {
          await worker
        }
      }
    } finally {
      store.close()
    }
  } finally {
    stop()
    persistence?.close()
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
  }
}

try {
  await run()
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Hosted server could not start.')
  process.exitCode = 1
}
