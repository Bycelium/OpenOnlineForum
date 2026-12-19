export const demoInboxPath = '/demo/inbox'
export const demoUnsubscribePath = '/demo/unsubscribe'

export function unsubscribePath(token: string): string {
  return `${demoUnsubscribePath}?${new URLSearchParams({ token })}`
}
