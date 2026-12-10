export const timeZones = ['UTC', ...(Intl.supportedValuesOf?.('timeZone') ?? [])]
const regions = [...new Set(timeZones.flatMap(zone => zone.includes('/') ? [zone.split('/')[0]] : []))]
const genericNames = new Map<string, string>()

function searchText(value: string) {
  return value.toLowerCase().replaceAll('_', ' ').trim()
}

export function resolveTimeZone(value: string): string | undefined {
  let candidate = value.trim().replace(/\s*\/\s*/g, '/').replace(/\s+/g, '_')
  if (!candidate) return undefined
  const offset = candidate.match(/^(?:UTC|GMT)?([+-])(\d{1,2})(?::?(\d{2}))?$/i)
  if (offset) {
    const [, sign, hour, minute = '00'] = offset
    candidate = `${sign}${hour.padStart(2, '0')}:${minute}`
  }
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone: candidate }).resolvedOptions().timeZone
  } catch {
    return undefined
  }
}

export function matchingTimeZones(query: string, zones: string[] = timeZones): string[] {
  const search = searchText(query)
  const terms = search.split(/\s+/)
  const matches = zones.filter(zone => {
    const label = searchText(zone)
    return terms.every(term => label.includes(term))
  })
  const exact = resolveTimeZone(query)
  if (exact) return [exact, ...matches.filter(zone => zone.toLowerCase() !== exact.toLowerCase())]
  if (search.length < 3 || query.includes('/')) return matches
  const aliases = matches.length ? [] : regions.flatMap(region => resolveTimeZone(`${region}/${query.trim()}`) ?? [])
  const byName = zones.filter(zone => {
    let name = genericNames.get(zone)
    if (name === undefined) {
      name = new Intl.DateTimeFormat('en', { timeZone: zone, timeZoneName: 'longGeneric' })
        .formatToParts().find(part => part.type === 'timeZoneName')?.value ?? ''
      genericNames.set(zone, name)
    }
    const label = searchText(`${zone} ${name}`)
    return terms.every(term => label.includes(term))
  })
  return [...new Set([...matches, ...aliases, ...byName])]
}
