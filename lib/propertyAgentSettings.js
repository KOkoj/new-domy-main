import { getSupabaseAdminClient } from './supabaseAdmin'

const BUCKET = 'documents'
const SETTINGS_PATH = 'domy-property-agent/settings.json'
export const DEFAULT_AGENT_SETTINGS = Object.freeze({
  regions: ['Toscana', 'Lazio', 'Abruzzo', 'Campania', 'Puglia'],
  maxPrice: 160000,
  enabled: true
})
const ALLOWED_REGIONS = new Set(DEFAULT_AGENT_SETTINGS.regions)

export function sanitizeAgentSettings(input = {}) {
  const regions = Array.isArray(input.regions)
    ? [...new Set(input.regions.filter((region) => ALLOWED_REGIONS.has(region)))]
    : DEFAULT_AGENT_SETTINGS.regions
  const maxPrice = Number(input.maxPrice)
  return {
    regions: regions.length ? regions : DEFAULT_AGENT_SETTINGS.regions,
    maxPrice: Number.isFinite(maxPrice) && maxPrice >= 10000 && maxPrice <= 2000000
      ? Math.round(maxPrice) : DEFAULT_AGENT_SETTINGS.maxPrice,
    enabled: input.enabled !== false
  }
}

export async function getAgentSettings() {
  const client = getSupabaseAdminClient()
  const { data, error } = await client.storage.from(BUCKET).download(SETTINGS_PATH)
  if (error) {
    if (String(error.statusCode || error.status || '') === '404' || /not found/i.test(error.message || '')) {
      return DEFAULT_AGENT_SETTINGS
    }
    throw error
  }
  if (!data) return DEFAULT_AGENT_SETTINGS
  try { return sanitizeAgentSettings(JSON.parse(await data.text())) }
  catch { return DEFAULT_AGENT_SETTINGS }
}

export async function saveAgentSettings(input) {
  const settings = sanitizeAgentSettings(input)
  const client = getSupabaseAdminClient()
  const { error } = await client.storage.from(BUCKET).upload(
    SETTINGS_PATH, Buffer.from(JSON.stringify(settings)),
    { contentType: 'application/json', upsert: true }
  )
  if (error) throw error
  return settings
}
