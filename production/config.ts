import { constants } from 'node:fs'
import { open } from 'node:fs/promises'
import { isIP } from 'node:net'
import { isValidDid, isValidHandle, isValidNsid } from '@atproto/syntax'

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]
  if (!value || value !== value.trim()) throw new Error(`${name} is required.`)
  return value
}

function httpsOrigin(value: string, name: string): URL {
  const url = URL.parse(value)
  if (!url || url.protocol !== 'https:' || url.href !== `${url.origin}/`) {
    throw new Error(`${name} must be an HTTPS origin.`)
  }
  return url
}

function isAtprotoAccountDid(value: string): boolean {
  return isValidDid(value) && (/^did:plc:[a-z2-7]{24}$/.test(value) ||
    (value.startsWith('did:web:') && isValidHandle(value.slice('did:web:'.length))))
}

async function readPassword(env: NodeJS.ProcessEnv): Promise<string> {
  const direct = env.PDS_APP_PASSWORD
  const filePath = env.PDS_APP_PASSWORD_FILE
  if ((direct === undefined) === (filePath === undefined)) {
    throw new Error('Set exactly one of PDS_APP_PASSWORD and PDS_APP_PASSWORD_FILE.')
  }

  let password = direct
  if (filePath !== undefined) {
    try {
      await using file = await open(filePath, constants.O_RDONLY | constants.O_NONBLOCK)
      const info = await file.stat()
      if (!info.isFile() || info.size > 4096) throw new Error('Expected a password file.')
      password = (await file.readFile('utf8')).replace(/\r?\n$/, '')
    } catch {
      throw new Error('Could not read PDS_APP_PASSWORD_FILE.')
    }
  }
  if (!password || password !== password.trim() || /[\x00-\x1f\x7f]/.test(password)) {
    throw new Error('PDS_APP_PASSWORD must be a nonempty single-line secret.')
  }
  return password
}

export async function readHostedConfig(env: NodeJS.ProcessEnv) {
  const publicUrl = httpsOrigin(required(env, 'ORIGIN'), 'ORIGIN')
  if (publicUrl.port || !isValidHandle(publicUrl.hostname)) {
    throw new Error('ORIGIN must use a public hostname and the default HTTPS port.')
  }
  const host = env.HOST ?? '127.0.0.1'
  if (!isIP(host) && host !== 'localhost' && !isValidHandle(host)) {
    throw new Error('HOST must be an IP address or hostname.')
  }
  const portValue = env.PORT ?? '3000'
  const port = Number(portValue)
  if (!/^\d{1,5}$/.test(portValue) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer from 1 through 65535.')
  }

  const service = httpsOrigin(required(env, 'PDS_URL'), 'PDS_URL').origin
  const repoDid = required(env, 'PDS_DID')
  if (!isAtprotoAccountDid(repoDid)) throw new Error('PDS_DID must be an ATproto account DID.')

  const lexiconNamespace = required(env, 'LEXICON_NAMESPACE')
  if (lexiconNamespace !== lexiconNamespace.toLowerCase() ||
    !isValidNsid(`${lexiconNamespace}.forum`) ||
    /^(org\.example|com\.example|net\.example)(\.|$)/.test(lexiconNamespace)) {
    throw new Error('LEXICON_NAMESPACE must be a lowercase reverse-DNS namespace for the deployment.')
  }

  const password = await readPassword(env)
  const appViewPath = env.APPVIEW_PATH ?? './appview.sqlite'
  if (!appViewPath.trim() || appViewPath.includes('\0')) throw new Error('APPVIEW_PATH must be a nonempty path.')
  return { origin: publicUrl.origin, host, port, appViewPath, pds: { service, repoDid, password, lexiconNamespace } }
}
