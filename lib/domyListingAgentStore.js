import { getSupabaseAdminClient } from './supabaseAdmin'
import { getLocalProperties, getLocalPropertyBySlug } from './localPropertiesStore'
import { client as sanityClient } from './sanity'
import { AVAILABLE_SEARCH_REGIONS, canonicalListingUrl, discoverListingCandidates } from './domyListingDiscovery.mjs'
import { canonicalApprovedUrl } from './domyAgentTask.mjs'

const CONFIG_TABLE = 'domy_listing_agent_config'
const CANDIDATE_TABLE = 'domy_listing_candidates'
const RUN_TABLE = 'domy_listing_agent_runs'

function client() {
  return getSupabaseAdminClient()
}

function assertResult(result) {
  if (result.error) throw result.error
  return result.data
}

export async function getListingAgentDashboard() {
  const db = client()
  const [config, candidates, runs] = await Promise.all([
    db.from(CONFIG_TABLE).select('id, enabled, regions, max_price_eur, region_preferences, updated_at').eq('id', 1).single(),
    db.from(CANDIDATE_TABLE).select('id, source_url, source_permission_url, region, region_verified, title_it, price_eur, source_excerpt, source_state, source_http_status, review_status, first_seen_at, published_property_id').order('first_seen_at', { ascending: false }).limit(200),
    db.from(RUN_TABLE).select('id, started_at, finished_at, status, searches, direct_results, candidates_created, region_results, errors').order('started_at', { ascending: false }).limit(10)
  ])
  return { config: assertResult(config), candidates: assertResult(candidates) || [], runs: assertResult(runs) || [], configured: Boolean(process.env.TAVILY_API_KEY) }
}

export async function updateListingAgentConfig(data) {
  const update = {}
  if (typeof data.enabled === 'boolean') update.enabled = data.enabled
  if (Array.isArray(data.regions)) {
    const allowed = new Set(AVAILABLE_SEARCH_REGIONS)
    if (!data.regions.length || data.regions.some((region) => !allowed.has(region))) throw new Error('Invalid regions')
    update.regions = [...new Set(data.regions)]
  }
  if (data.max_price_eur !== undefined) {
    const price = Number(data.max_price_eur)
    if (!Number.isInteger(price) || price < 10000 || price > 1000000) throw new Error('Invalid maximum price')
    update.max_price_eur = price
  }
  if (data.region_preferences !== undefined) {
    if (!data.region_preferences || typeof data.region_preferences !== 'object' || Array.isArray(data.region_preferences)) throw new Error('Invalid regional criteria')
    const allowed = new Set(AVAILABLE_SEARCH_REGIONS)
    const preferences = {}
    for (const [region, preference] of Object.entries(data.region_preferences)) {
      if (!allowed.has(region) || !preference || typeof preference !== 'object' || Array.isArray(preference)) throw new Error('Invalid regional criteria')
      const price = Number(preference.max_price_eur)
      const requirements = preference.requirements_it
      if (!Number.isInteger(price) || price < 10000 || price > 1000000) throw new Error(`Invalid maximum price for ${region}`)
      if (typeof requirements !== 'string' || requirements.length > 500) throw new Error(`Invalid characteristics for ${region}`)
      preferences[region] = { max_price_eur: price, requirements_it: requirements.trim() }
    }
    update.region_preferences = preferences
  }
  if (!Object.keys(update).length) throw new Error('No settings supplied')
  update.updated_at = new Date().toISOString()
  return assertResult(await client().from(CONFIG_TABLE).update(update).eq('id', 1).select('id, enabled, regions, max_price_eur, region_preferences, updated_at').single())
}

export async function rejectListingCandidate(id) {
  const result = await client().from(CANDIDATE_TABLE)
    .update({ review_status: 'rejected', reviewed_at: new Date().toISOString() })
    .eq('id', id).eq('review_status', 'pending')
    .select('id, review_status').maybeSingle()
  return assertResult(result)
}

export async function markListingCandidatePublished(id, propertyId) {
  if (!propertyId || typeof propertyId !== 'string') throw new Error('Missing published property ID')
  const db = client()
  const candidate = assertResult(await db.from(CANDIDATE_TABLE).select('source_url, source_permission_url, review_status, search_provider').eq('id', id).single())
  if (candidate.review_status === 'published') return candidate
  if (candidate.review_status !== 'pending') throw new Error('Candidate is not pending')
  if (!candidate.source_permission_url) throw new Error('Candidate has no recorded republication permission')

  let property = await getLocalPropertyBySlug(propertyId)
  if (!property && process.env.NEXT_PUBLIC_SANITY_PROJECT_ID && process.env.NEXT_PUBLIC_SANITY_PROJECT_ID !== 'placeholder') {
    property = await sanityClient.fetch('*[_type == "listing" && _id == $id][0]{_id, sourceUrl}', { id: propertyId })
  }
  let sourceHost = ''
  try { sourceHost = new URL(candidate.source_url).hostname.toLowerCase().replace(/^www\./, '') } catch { /* invalid source rejected below */ }
  const expectedUrl = candidate.search_provider === 'domy_browser_worker'
    ? canonicalApprovedUrl(candidate.source_url, [sourceHost]) : canonicalListingUrl(candidate.source_url)
  const actualUrl = candidate.search_provider === 'domy_browser_worker'
    ? canonicalApprovedUrl(property?.sourceUrl, [sourceHost]) : canonicalListingUrl(property?.sourceUrl)
  if (!property || actualUrl !== expectedUrl) {
    throw new Error('Published property does not match the candidate source URL')
  }
  return assertResult(await db.from(CANDIDATE_TABLE)
    .update({ review_status: 'published', published_property_id: propertyId, reviewed_at: new Date().toISOString() })
    .eq('id', id).eq('review_status', 'pending')
    .select('id, review_status, published_property_id').single())
}

export async function runListingDiscovery() {
  const db = client()
  const config = assertResult(await db.from(CONFIG_TABLE).select('enabled, regions, max_price_eur, region_preferences').eq('id', 1).single())
  if (!config.enabled) return { skipped: 'disabled' }
  if (!process.env.TAVILY_API_KEY) throw new Error('TAVILY_API_KEY is not configured')

  const now = new Date().toISOString()
  const recent = assertResult(await db.from(RUN_TABLE).select('started_at, status').order('started_at', { ascending: false }).limit(1))?.[0]
  if (recent && Date.now() - Date.parse(recent.started_at) < 10 * 60 * 1000) return { skipped: 'recent-run' }

  const run = assertResult(await db.from(RUN_TABLE).insert({ started_at: now, status: 'running' }).select('id').single())
  try {
    const [existingProperties, existingCandidates, sanityProperties] = await Promise.all([
      getLocalProperties(),
      db.from(CANDIDATE_TABLE).select('source_url').limit(1000).then(assertResult),
      process.env.NEXT_PUBLIC_SANITY_PROJECT_ID && process.env.NEXT_PUBLIC_SANITY_PROJECT_ID !== 'placeholder'
        ? sanityClient.fetch('*[_type == "listing" && defined(sourceUrl)]{sourceUrl}').catch(() => [])
        : Promise.resolve([])
    ])
    const existingUrls = [
      ...existingProperties.map((property) => property.sourceUrl).filter(Boolean),
      ...(existingCandidates || []).map((candidate) => candidate.source_url),
      ...(sanityProperties || []).map((property) => property.sourceUrl)
    ].map(canonicalListingUrl).filter(Boolean)
    const discovery = await discoverListingCandidates({
      apiKey: process.env.TAVILY_API_KEY,
      regions: config.regions,
      maxPriceEur: config.max_price_eur,
      regionPreferences: config.region_preferences || {},
      existingUrls
    })
    let created = 0
    if (discovery.candidates.length) {
      const inserted = assertResult(await db.from(CANDIDATE_TABLE)
        .upsert(discovery.candidates, { onConflict: 'source_url', ignoreDuplicates: true })
        .select('id'))
      created = inserted?.length || 0
    }
    const status = discovery.errors.length === discovery.searches ? 'error' : discovery.errors.length ? 'partial' : 'ok'
    const summary = {
      status,
      searches: discovery.searches,
      direct_results: discovery.directResults,
      candidates_created: created,
      region_results: discovery.regionResults,
      errors: discovery.errors
    }
    assertResult(await db.from(RUN_TABLE).update({ ...summary, finished_at: new Date().toISOString() }).eq('id', run.id))
    return summary
  } catch (error) {
    await db.from(RUN_TABLE).update({ status: 'error', errors: [String(error.message || error)], finished_at: new Date().toISOString() }).eq('id', run.id)
    throw error
  }
}
