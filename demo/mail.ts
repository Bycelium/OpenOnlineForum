import { constants } from 'node:fs'
import { open } from 'node:fs/promises'
import { parseLocalMailConfig } from '../src/adapters/email/lettermint/config.ts'
import { createLettermintSender } from '../src/adapters/email/lettermint/sender.ts'
import type { ForumEmailMessage, ForumEmailOutcome, ForumEmailSender } from '../src/ports/forum_email_delivery.ts'
import { lettermintTestRecipient } from './forum_api.ts'

const lettermintEmailsUrl = 'https://app.lettermint.co/emails'

function printOutcome(kind: ForumEmailMessage['kind'], status: ForumEmailOutcome['status']) {
  const message = kind === 'digest' ? 'digest' : 'rejoin confirmation'
  switch (status) {
    case 'accepted':
      console.log(`Lettermint accepted the ${message}.`)
      console.log(lettermintEmailsUrl)
      console.log(`Select the latest ${message} for ${lettermintTestRecipient} → Preview.`)
      console.log(kind === 'digest'
        ? 'Choose Unsubscribe in the footer, confirm, then subscribe again.'
        : 'Open the rejoin link and select Confirm rejoin.')
      break
    case 'rejected':
      console.error(`The demo recorded the ${message} as rejected. Check the diagnostic above.`)
      console.error(kind === 'digest'
        ? 'After a provider-side fix, enter next-day. After editing .env, restart pnpm dev and repeat the demo.'
        : 'After fixing the issue, restart pnpm dev and repeat the walkthrough for a fresh rejoin.')
      break
    case 'temporary':
    case 'quota':
      console.log(kind === 'digest'
        ? 'The digest is queued. Enter next-day to advance the demo clock and process it when due.'
        : 'The rejoin confirmation is queued. After resolving the provider issue, restart pnpm dev and repeat the walkthrough.')
      break
    case 'held':
    case 'unknown':
      console.log(`Delivery of the ${message} is unconfirmed. Check Lettermint Emails before trying again.`)
      console.log(lettermintEmailsUrl)
      break
  }
}

export async function readDemoMail(path: URL) {
  let input: string
  try {
    await using file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    if (!(await file.stat()).isFile()) throw new Error()
    input = await file.readFile('utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.warn('Could not read the project .env. Run pnpm run setup to enable Lettermint previews. Capturing mail locally.')
    }
    return
  }

  let mail: ReturnType<typeof parseLocalMailConfig>
  try {
    mail = parseLocalMailConfig(input)
  } catch (error) {
    console.warn(`${(error as Error).message} Edit .env or run pnpm run setup to add missing settings. Capturing mail locally.`)
    return
  }
  if (!mail) return

  const provider = createLettermintSender({
    ...mail, useHostedUnsubscribe: true,
    onDiagnostic: message => console.error(`Lettermint: ${message}`),
  })
  const sender: ForumEmailSender = {
    async send(message) {
      if (message.to !== lettermintTestRecipient) return { status: 'rejected' }
      const outcome = await provider.send(message)
      printOutcome(message.kind, outcome.status)
      return outcome
    },
  }

  const { from, replyTo, postalAddress } = mail
  return { sender, from, replyTo, postalAddress }
}
