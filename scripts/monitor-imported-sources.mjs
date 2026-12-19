import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { inferListingState, nextMonitoredStatus } from '../lib/sourceStatusRules.mjs'

const inventoryPath = new URL('../data/local-properties.json', import.meta.url)
const idsPath = new URL('../data/monitored-source-listings.json', import.meta.url)

async function checkListing(url, fetchListing) {
  try {
    const response = await fetchListing(url, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(15000),
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; DomySourceMonitor/1.0; +https://domyvitalii.cz)',
        accept: 'text/html,application/xhtml+xml'
      }
    })
    return inferListingState({
      httpStatus: response.status,
      finalUrl: response.url,
      requestedUrl: url,
      bodyText: await response.text()
    })
  } catch (error) {
    return { sourceStatus: 'unknown', reason: `network_${error?.name || 'error'}` }
  }
}

export async function scanImportedSources(properties, sourceIds, {
  fetchListing = fetch,
  now = new Date()
} = {}) {
  const results = []
  const seen = new Set()
  let changed = false

  for (const id of sourceIds) {
    if (seen.has(id)) throw new Error(`Duplicate monitored source ID: ${id}`)
    seen.add(id)
    const matches = properties.filter((property) => {
      try {
        const url = new URL(property.sourceUrl)
        return url.hostname === 'www.immobiliare.it' && url.pathname === `/annunci/${id}/`
      } catch {
        return false
      }
    })
    if (matches.length !== 1) throw new Error(`Expected one property for source ID ${id}, found ${matches.length}`)
    const property = matches[0]
    if (property.status !== 'available') {
      results.push({ id, slug: property.slug.current, result: 'already_terminal', changed: false })
      continue
    }

    const result = await checkListing(property.sourceUrl, fetchListing)
    const decision = nextMonitoredStatus(property, result, now)
    const shouldSave = result.sourceStatus === 'sold' ||
      (result.sourceStatus === 'unavailable' &&
        (property.sourceStatus !== 'unavailable' || decision.status === 'sold')) ||
      (result.sourceStatus === 'active' && property.sourceStatus === 'unavailable')

    if (shouldSave) {
      property.status = decision.status
      property.sourceStatus = result.sourceStatus
      property.sourceUnavailableCount = decision.sourceUnavailableCount
      property.sourceCheckedAt = now.toISOString()
      property.sourceStatusReason = result.reason
      property._updatedAt = now.toISOString()
      changed = true
    }
    results.push({ id, slug: property.slug.current, result: result.sourceStatus, reason: result.reason, changed: shouldSave })
  }

  return { properties, results, changed }
}

async function main() {
  const raw = await readFile(inventoryPath, 'utf8')
  const properties = JSON.parse(raw)
  const ids = JSON.parse(await readFile(idsPath, 'utf8'))
  const { results, changed } = await scanImportedSources(properties, ids)
  if (changed) {
    const newline = raw.includes('\r\n') ? '\r\n' : '\n'
    await writeFile(inventoryPath, `${JSON.stringify(properties, null, 2).replaceAll('\n', newline)}${newline}`)
  }

  const counts = Object.groupBy(results, (item) => item.result)
  const summary = [
    '## Weekly source status check',
    '',
    `Checked: ${results.length}; active: ${counts.active?.length || 0}; unavailable: ${counts.unavailable?.length || 0}; sold notice: ${counts.sold?.length || 0}; inconclusive: ${counts.unknown?.length || 0}.`,
    '',
    '| Source ID | Result | Reason | Inventory changed |',
    '| --- | --- | --- | --- |',
    ...results.map((item) => `| ${item.id} | ${item.result} | ${item.reason || ''} | ${item.changed ? 'yes' : 'no'} |`),
    ''
  ].join('\n')
  console.log(summary)
  if (process.env.GITHUB_STEP_SUMMARY) await writeFile(process.env.GITHUB_STEP_SUMMARY, summary, { flag: 'a' })
  if (results.length && results.every((item) => item.result === 'unknown')) {
    console.error('All source requests were inconclusive; automatic sold detection is currently blocked.')
    process.exitCode = 2
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  await main()
}
