import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { canCheckSourceUrl, inferListingState, nextMonitoredStatus } from '../lib/sourceStatusRules.mjs'

const inventoryPath = new URL('../data/local-properties.json', import.meta.url)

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

export async function scanAllSources(properties, {
  fetchListing = fetch,
  now = new Date(),
  concurrency = 4
} = {}) {
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new Error('Concurrency must be a positive integer')
  const results = Array(properties.length)
  const candidates = []
  const seenSlugs = new Set()
  let changed = false

  properties.forEach((property, index) => {
    const slug = property?.slug?.current
    if (!slug || seenSlugs.has(slug)) throw new Error(`Missing or duplicate property slug: ${slug || '(empty)'}`)
    seenSlugs.add(slug)
    if (property.status !== 'available') {
      results[index] = { slug, result: 'already_terminal', changed: false }
    } else if (!property.sourceUrl) {
      results[index] = { slug, result: 'missing_source_url', changed: false }
    } else if (!canCheckSourceUrl(property.sourceUrl)) {
      results[index] = { slug, result: 'unsupported_source_url', sourceUrl: property.sourceUrl, changed: false }
    } else {
      candidates.push({ property, index, slug })
    }
  })

  async function checkOne({ property, index, slug }) {
    const result = await checkListing(property.sourceUrl, fetchListing)
    const decision = nextMonitoredStatus(property, result, now)
    const shouldSave = result.sourceStatus === 'sold' ||
      (result.sourceStatus === 'unavailable' &&
        (property.sourceStatus !== 'unavailable' ||
          Number(property.sourceUnavailableCount || 0) !== decision.sourceUnavailableCount)) ||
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
    results[index] = { slug, sourceUrl: property.sourceUrl, result: result.sourceStatus, reason: result.reason, changed: shouldSave }
  }

  for (let index = 0; index < candidates.length; index += concurrency) {
    await Promise.all(candidates.slice(index, index + concurrency).map(checkOne))
  }

  return { properties, results, changed, checked: candidates.length }
}

async function main() {
  const raw = await readFile(inventoryPath, 'utf8')
  const properties = JSON.parse(raw)
  const checkedAt = new Date()
  const { results, changed, checked } = await scanAllSources(properties, { now: checkedAt })
  if (changed) {
    const newline = raw.includes('\r\n') ? '\r\n' : '\n'
    await writeFile(inventoryPath, `${JSON.stringify(properties, null, 2).replaceAll('\n', newline)}${newline}`)
  }

  const counts = Object.groupBy(results, (item) => item.result)
  const summary = [
    '## Weekly source status check',
    '',
    `Inventory: ${results.length}; checked: ${checked}; active: ${counts.active?.length || 0}; unavailable: ${counts.unavailable?.length || 0}; sold notice: ${counts.sold?.length || 0}; inconclusive: ${counts.unknown?.length || 0}; missing source URL: ${counts.missing_source_url?.length || 0}; unsupported source URL: ${counts.unsupported_source_url?.length || 0}.`,
    '',
    '| Property slug | Result | Reason | Inventory changed |',
    '| --- | --- | --- | --- |',
    ...results.map((item) => `| ${item.slug} | ${item.result} | ${item.reason || ''} | ${item.changed ? 'yes' : 'no'} |`),
    ''
  ].join('\n')
  console.log(summary)
  if (process.env.GITHUB_STEP_SUMMARY) await writeFile(process.env.GITHUB_STEP_SUMMARY, summary, { flag: 'a' })
  if (process.env.SOURCE_STATUS_REPORT) {
    await writeFile(process.env.SOURCE_STATUS_REPORT, JSON.stringify({ checkedAt: checkedAt.toISOString(), checked, results }, null, 2))
  }
  if (checked > 0 && (counts.unknown?.length || 0) === checked) {
    console.error('All source requests were inconclusive; automatic sold detection is currently blocked.')
    process.exitCode = 2
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  await main()
}
