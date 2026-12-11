export const DEFAULT_SEARCH_REGIONS = ['Toscana', 'Lazio', 'Abruzzo', 'Campania', 'Puglia']
export const DEFAULT_MAX_PRICE_EUR = 160000
export const AVAILABLE_SEARCH_REGIONS = [
  'Abruzzo', 'Basilicata', 'Calabria', 'Campania', 'Emilia-Romagna',
  'Friuli-Venezia Giulia', 'Lazio', 'Liguria', 'Lombardia', 'Marche',
  'Molise', 'Piemonte', 'Puglia', 'Sardegna', 'Sicilia', 'Toscana',
  'Trentino-Alto Adige', 'Umbria', "Valle d'Aosta", 'Veneto'
]

const PORTALS = [
  { domain: 'immobiliare.it', path: 'annunci' },
  { domain: 'idealista.it', path: 'immobile' }
]

export function canonicalListingUrl(value) {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    const portal = PORTALS.find((item) => item.domain === host)
    if (!portal) return null
    const match = url.pathname.match(new RegExp(`(?:^|/)${portal.path}/(\\d+)(?:/|$)`))
    return match ? `https://www.${portal.domain}/${portal.path}/${match[1]}/` : null
  } catch {
    return null
  }
}

export function priceFromSearchResult(result) {
  const text = `${result?.title || ''} ${result?.content || ''}`
    .replace(/&euro;|&#8364;/gi, '€')
    .replace(/\u00a0/g, ' ')
  const patterns = [
    /(?:prezzo|price)\s*[:\-]?\s*€\s*([\d.,]+)/i,
    /(?:prezzo|price)\s*[:\-]?\s*([\d.,]+)\s*€/i,
    /€\s*([\d.,]+)/,
    /([\d.,]+)\s*€(?!\s*\/\s*m)/i
  ]
  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (!match) continue
    const amount = Number(match[1].replace(/[.,]/g, ''))
    if (Number.isInteger(amount) && amount >= 10000 && amount <= 10000000) return amount
  }
  return null
}

export function sourceStateFromResponse(status, finalUrl, sourceUrl, body = '') {
  if (status === 404 || status === 410) return 'missing'
  if (status === 403 || status === 429 || status >= 500) return 'blocked'
  if (status !== 200) return 'unverified'
  if (canonicalListingUrl(finalUrl) !== sourceUrl) return 'missing'
  const sample = String(body).slice(0, 200000)
  if (/annuncio non (?:(?:più|piu) )?disponibile|annuncio rimosso|immobile non (?:più|piu) disponibile/i.test(sample)) return 'missing'
  if (/captcha|verify you are human|access denied|javascript challenge/i.test(sample)) return 'blocked'
  return 'active'
}

async function postSearch(apiKey, query, domain, fetchImpl) {
  const response = await fetchImpl('https://api.tavily.com/search', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query,
      search_depth: 'advanced',
      max_results: 10,
      include_domains: [domain],
      include_domains_mode: 'restrict',
      language: 'it',
      include_raw_content: false
    }),
    signal: AbortSignal.timeout(20000)
  })
  if (!response.ok) throw new Error(`Tavily search returned HTTP ${response.status}`)
  const data = await response.json()
  return Array.isArray(data.results) ? data.results : []
}

export async function inspectListingSource(sourceUrl, fetchImpl = fetch) {
  try {
    const response = await fetchImpl(sourceUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DomyListingReview/1.0)' },
      redirect: 'follow',
      signal: AbortSignal.timeout(9000)
    })
    const body = response.status === 200 ? await response.text() : ''
    return { source_state: sourceStateFromResponse(response.status, response.url, sourceUrl, body), source_http_status: response.status }
  } catch {
    return { source_state: 'unverified', source_http_status: null }
  }
}

export async function discoverListingCandidates({ apiKey, regions = DEFAULT_SEARCH_REGIONS, maxPriceEur = DEFAULT_MAX_PRICE_EUR, regionPreferences = {}, existingUrls = [], fetchImpl = fetch }) {
  if (!apiKey) throw new Error('TAVILY_API_KEY is not configured')
  const seen = new Set(existingUrls.map(canonicalListingUrl).filter(Boolean))
  const pools = Object.fromEntries(regions.map((region) => [region, []]))
  const portalCounts = Object.fromEntries(regions.map((region) => [region, {}]))
  const regionResults = {}
  const errors = []
  let directResults = 0
  const jobs = regions.flatMap((region) => PORTALS.map((portal) => ({ region, portal })))

  for (let index = 0; index < jobs.length; index += 10) {
    const batch = jobs.slice(index, index + 10)
    const responses = await Promise.all(batch.map(async ({ region, portal }) => {
      const preference = regionPreferences[region] || {}
      const budget = preference.max_price_eur || maxPriceEur
      const requirements = String(preference.requirements_it || '').trim().slice(0, 500)
      const query = `site:${portal.domain}/${portal.path}/ casa in vendita ${region} prezzo fino a ${budget} euro ${requirements}`.trim()
      try {
        return { region, portal, results: await postSearch(apiKey, query, portal.domain, fetchImpl) }
      } catch (error) {
        return { region, portal, error: error.message, results: [] }
      }
    }))
    for (const { region, portal, results, error } of responses) {
      if (error) errors.push(`${region} / ${portal.domain}: ${error}`)
      for (const result of results) {
        const sourceUrl = canonicalListingUrl(result.url)
        if (!sourceUrl) continue
        directResults++
        if (seen.has(sourceUrl) || (portalCounts[region][portal.domain] || 0) >= 2) continue
        const price = priceFromSearchResult(result)
        const budget = regionPreferences[region]?.max_price_eur || maxPriceEur
        if (price === null || price > budget) continue
        seen.add(sourceUrl)
        portalCounts[region][portal.domain] = (portalCounts[region][portal.domain] || 0) + 1
        pools[region].push({
          source_url: sourceUrl,
          region,
          region_verified: false,
          title_it: String(result.title || '').slice(0, 300),
          price_eur: price,
          source_excerpt: String(result.content || '').slice(0, 2500),
          search_provider: 'tavily',
          source_state: 'unverified',
          source_http_status: null
        })
      }
    }
  }

  const pool = Object.values(pools).flat()
  for (let index = 0; index < pool.length; index += 10) {
    const batch = pool.slice(index, index + 10)
    await Promise.all(batch.map(async (candidate) => {
      Object.assign(candidate, await inspectListingSource(candidate.source_url, fetchImpl))
    }))
  }

  const candidates = []
  for (const region of regions) {
    const usable = pools[region].filter((candidate) => candidate.source_state !== 'missing')
    const selected = usable.find((candidate) => candidate.source_state === 'active') || usable[0]
    if (selected) candidates.push(selected)
    regionResults[region] = selected
      ? { status: 'candidate', source_state: selected.source_state, source_url: selected.source_url }
      : { status: errors.filter((error) => error.startsWith(`${region} /`)).length === PORTALS.length ? 'search_error' : 'no_match' }
  }
  return {
    candidates,
    regionResults,
    directResults,
    errors,
    searches: jobs.length
  }
}
