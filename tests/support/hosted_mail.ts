import { join } from 'node:path'

export const testHostedMail = {
  from: 'Open Online Forums <digest@example.org>',
  replyTo: 'mail@example.org',
  postalAddress: '100 Example Avenue',
  token: 'provider-token-for-tests',
  broadcastRoute: 'digests',
  transactionalRoute: 'confirmation',
  webhookSecret: 'signing-secret-for-tests',
}

export function hostedMailTestEnvironment(directory: string) {
  return {
    MAIL_FROM: testHostedMail.from,
    MAIL_REPLY_TO: testHostedMail.replyTo,
    MAIL_POSTAL_ADDRESS: testHostedMail.postalAddress,
    LETTERMINT_TOKEN: testHostedMail.token,
    LETTERMINT_BROADCAST_ROUTE: testHostedMail.broadcastRoute,
    LETTERMINT_TRANSACTIONAL_ROUTE: testHostedMail.transactionalRoute,
    LETTERMINT_WEBHOOK_SECRET: testHostedMail.webhookSecret,
    MAIL_DATABASE_FILE: join(directory, 'mail.sqlite'),
  }
}
