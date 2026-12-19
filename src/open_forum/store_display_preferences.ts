export interface DisplayPreferences {
  readZone(): string
  writeZone(value: string): void
}

export function createDisplayPreferences(storage: Storage, key = 'open-online-forum.display-time-zone'): DisplayPreferences {
  return {
    readZone() {
      try {
        const zone = storage.getItem(key)
        if (!zone || zone === 'system') return 'system'
        new Intl.DateTimeFormat('en', { timeZone: zone })
        return zone
      } catch {
        return 'system'
      }
    },
    writeZone(value) {
      try {
        storage.setItem(key, value)
      } catch { /* The current display zone stays available for this visit. */ }
    },
  }
}
