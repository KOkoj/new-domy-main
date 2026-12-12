export const MAX_TASK_TARGET = 50

export function dailyTaskKey(now, hourLocal, timeZone = 'Europe/Budapest') {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23'
  }).formatToParts(now).map((part) => [part.type, part.value]))
  if (Number(parts.hour) < hourLocal) return null
  return `daily:${parts.year}-${parts.month}-${parts.day}`
}

export function normalizeAgentTask(input) {
  const prompt = String(input?.prompt || '').trim()
  const target = Number(input?.target_count ?? 20)
  if (prompt.length < 15 || prompt.length > 2000) throw new Error('Il compito deve contenere da 15 a 2000 caratteri.')
  if (!Number.isInteger(target) || target < 1 || target > MAX_TASK_TARGET) throw new Error('Il numero di annunci deve essere tra 1 e 50.')
  return { prompt, target_count: target, task_type: 'property_discovery' }
}

export function canonicalApprovedUrl(value, approvedDomains = []) {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password) return null
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    if (!approvedDomains.includes(host)) return null
    if (url.pathname === '/') return null
    url.hostname = host
    url.pathname = url.pathname.replace(/\/+$/, '') || '/'
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|ref$|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key)
    }
    url.searchParams.sort()
    url.hash = ''
    return url.toString()
  } catch {
    return null
  }
}

export function normalizeWorkerCandidate(input, approvedDomains) {
  const source_url = canonicalApprovedUrl(input?.source_url, approvedDomains)
  if (!source_url) return null
  const price = Number(input?.price_eur)
  if (!Number.isInteger(price) || price < 10000 || price > 10000000) return null
  const title_it = String(input?.title_it || '').trim().slice(0, 300)
  if (!title_it) return null
  return {
    source_url,
    region: String(input?.region || 'Da verificare').trim().slice(0, 100),
    region_verified: false,
    title_it,
    price_eur: price,
    source_excerpt: String(input?.source_excerpt || '').trim().slice(0, 2500),
    search_provider: 'domy_browser_worker',
    source_state: 'unverified',
    source_http_status: null
  }
}
