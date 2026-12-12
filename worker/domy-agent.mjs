import os from 'node:os'
import { chromium } from 'playwright'
import { canonicalApprovedUrl } from '../lib/domyAgentTask.mjs'
import { priceFromSearchResult } from '../lib/domyListingDiscovery.mjs'

const origin = process.env.DOMY_SITE_ORIGIN?.replace(/\/$/, '')
const token = process.env.DOMY_AGENT_WORKER_TOKEN
const workerId = `domy-${os.hostname().replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 80)}`
const once = process.argv.includes('--once')

if (!origin || new URL(origin).protocol !== 'https:' || !token || token.length < 32) {
  throw new Error('Set DOMY_SITE_ORIGIN (HTTPS) and DOMY_AGENT_WORKER_TOKEN (at least 32 characters).')
}

async function site(path, options = {}) {
  const response = await fetch(`${origin}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...options.headers },
    signal: AbortSignal.timeout(30000)
  })
  if (response.status === 204) return null
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(`Site API ${response.status}: ${body.error || 'request failed'}`)
  return body
}

async function planSearch(prompt) {
  const apiKey = process.env.OPENAI_API_KEY
  const model = process.env.DOMY_AGENT_MODEL
  if (!apiKey || !model) throw new Error('Set OPENAI_API_KEY and DOMY_AGENT_MODEL on the dedicated computer.')
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      store: false,
      input: [
        { role: 'system', content: 'Extract real-estate search criteria from the user request. Do not invent restrictions. Return Italian region names, zero price when no maximum is specified, and a short Italian requirements phrase.' },
        { role: 'user', content: prompt }
      ],
      text: { format: { type: 'json_schema', name: 'domy_property_search', strict: true,
        schema: { type: 'object', additionalProperties: false,
          properties: {
            regions: { type: 'array', items: { type: 'string' } },
            max_price_eur: { type: 'integer' },
            requirements_it: { type: 'string' }
          }, required: ['regions', 'max_price_eur', 'requirements_it']
        }
      } }
    }),
    signal: AbortSignal.timeout(45000)
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(`OpenAI planning failed (${response.status})`)
  if (body.status !== 'completed') throw new Error('AI planning did not complete')
  const text = body.output?.flatMap((item) => item.content || []).find((item) => item.type === 'output_text')?.text
  if (!text) throw new Error('AI planning returned no structured text')
  const plan = JSON.parse(text)
  if (!Array.isArray(plan.regions) || !Number.isInteger(plan.max_price_eur) || typeof plan.requirements_it !== 'string') {
    throw new Error('Invalid AI search plan')
  }
  return {
    regions: plan.regions.map((item) => String(item).trim().slice(0, 80)).filter(Boolean).slice(0, 5),
    maxPrice: Math.max(0, Math.min(10000000, plan.max_price_eur)),
    requirements: plan.requirements_it.slice(0, 300)
  }
}

async function searchTavily(query, domain) {
  const key = process.env.TAVILY_API_KEY
  if (!key) throw new Error('Set TAVILY_API_KEY on the dedicated computer.')
  const response = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, search_depth: 'advanced', max_results: 20,
      include_domains: [domain], include_domains_mode: 'restrict', language: 'it', include_raw_content: false }),
    signal: AbortSignal.timeout(25000)
  })
  if (!response.ok) throw new Error(`Search provider returned HTTP ${response.status}`)
  const body = await response.json()
  return Array.isArray(body.results) ? body.results : []
}

async function inspectWithBrowser(browser, sourceUrl, domains) {
  const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: false })
  await context.route('**/*', (route) => {
    try {
      const url = new URL(route.request().url())
      const host = url.hostname.toLowerCase().replace(/^www\./, '')
      if (url.protocol === 'https:' && domains.includes(host)) return route.continue()
    } catch { /* blocked below */ }
    return route.abort()
  })
  const page = await context.newPage()
  try {
    const response = await page.goto(sourceUrl, { waitUntil: 'domcontentloaded', timeout: 15000 })
    const finalUrl = canonicalApprovedUrl(page.url(), domains)
    if (!response || response.status() !== 200 || finalUrl !== sourceUrl) return null
    const details = await page.evaluate(() => ({
      title: document.querySelector('h1')?.textContent?.trim() || document.title,
      text: document.body?.innerText?.slice(0, 6000) || ''
    }))
    if (/captcha|verify you are human|access denied|annuncio non disponibile|annuncio rimosso/i.test(details.text.slice(0, 2500))) return null
    return details
  } catch {
    return null
  } finally {
    await context.close()
  }
}

async function execute(task, sources) {
  const plan = await planSearch(task.prompt)
  const domains = sources.map((source) => source.domain)
  const regions = plan.regions.length ? plan.regions : ['Italia']
  const searches = regions.flatMap((region) => domains.map((domain) => ({ region, domain }))).slice(0, 20)
  const errors = []
  const found = new Map()
  for (const { region, domain } of searches) {
    const query = `site:${domain} immobile in vendita ${region} ${plan.maxPrice ? `fino a ${plan.maxPrice} euro` : ''} ${plan.requirements}`.trim()
    try {
      for (const result of await searchTavily(query, domain)) {
        const url = canonicalApprovedUrl(result.url, domains)
        if (url && !found.has(url)) found.set(url, { result, region })
      }
    } catch (error) {
      errors.push(`${domain}: ${error.message}`)
    }
  }
  const browser = await chromium.launch({ headless: true })
  const candidates = []
  try {
    for (const [source_url, lead] of found) {
      if (candidates.length >= task.target_count) break
      const details = await inspectWithBrowser(browser, source_url, domains)
      if (!details) continue
      const price = priceFromSearchResult({ title: details.title, content: details.text })
        || priceFromSearchResult(lead.result)
      if (!price || (plan.maxPrice && price > plan.maxPrice)) continue
      candidates.push({ source_url, region: lead.region, title_it: details.title,
        price_eur: price, source_excerpt: details.text.slice(0, 2000) })
    }
  } finally {
    await browser.close()
  }
  return { candidates, errors }
}

async function runOnce() {
  const claim = await site(`/api/worker/domy-tasks?worker_id=${encodeURIComponent(workerId)}`)
  if (!claim?.task) return false
  const { task, sources } = claim
  let candidates = []
  let errors = []
  try {
    ({ candidates, errors } = await execute(task, sources))
  } catch (error) {
    errors = [String(error.message || error)]
  }
  const result = await site('/api/worker/domy-tasks', {
    method: 'POST', body: JSON.stringify({ taskId: task.id, workerId, candidates, errors })
  })
  console.log(`Task ${task.id}: ${result.result.candidates_created} private candidates`)
  return true
}

do {
  try {
    await runOnce()
  } catch (error) {
    console.error(error.message || error)
    if (once) process.exitCode = 1
  }
  if (!once) await new Promise((resolve) => setTimeout(resolve, 120000))
} while (!once)
