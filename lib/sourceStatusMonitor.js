import { hasSanityConfig } from '@/lib/propertyApi'
import { client, writeClient } from '@/lib/sanity'
import { getLocalProperties, updateLocalProperty } from '@/lib/localPropertiesStore'
import { canCheckSourceUrl, inferListingState, nextMonitoredStatus } from '@/lib/sourceStatusRules.mjs'

const SOURCE_STATUS_QUERY = `
  *[_type == "listing" && defined(sourceUrl) && sourceUrl != ""] {
    _id, title, slug, status, sourceUrl, sourceStatus, sourceCheckedAt,
    sourceUnavailableCount, sourceLastChangedAt, sourceStatusReason
  }
`

function mergeCollections(primary = [], secondary = []) {
  const seen = new Set()
  return [...primary, ...secondary].filter((property) => {
    const key = property?.slug?.current || property?._id
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export async function loadSourceTrackedProperties() {
  const localProperties = (await getLocalProperties()).filter((property) => property?.sourceUrl)
  if (!hasSanityConfig() || !process.env.SANITY_API_TOKEN) return localProperties
  const sanityProperties = await client.fetch(SOURCE_STATUS_QUERY)
  return mergeCollections(localProperties, Array.isArray(sanityProperties) ? sanityProperties : [])
}

export async function checkSourceListing(url) {
  if (!canCheckSourceUrl(url)) throw new Error('Unsupported or invalid source URL')
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(10000),
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; DomySourceMonitor/1.0; +https://domyvitalii.cz)',
        accept: 'text/html,application/xhtml+xml'
      },
      cache: 'no-store'
    })
    const body = await response.text()
    return {
      ...inferListingState({
        httpStatus: response.status,
        finalUrl: response.url,
        requestedUrl: url,
        bodyText: body
      }),
      httpStatus: response.status,
      finalUrl: response.url
    }
  } catch (error) {
    return { sourceStatus: 'unknown', reason: `network_${error?.name || 'error'}`, httpStatus: null, finalUrl: null }
  }
}

export async function updatePropertySourceStatus(property, monitoringResult) {
  const now = new Date()
  const decision = nextMonitoredStatus(property, monitoringResult, now)
  // Only source* fields are written; the property status stays untouched.
  const update = {
    sourceStatus: monitoringResult.sourceStatus,
    sourceUnavailableCount: decision.sourceUnavailableCount,
    sourceCheckedAt: now.toISOString(),
    sourceStatusReason: monitoringResult.reason,
    sourceHttpStatus: monitoringResult.httpStatus,
    sourceFinalUrl: monitoringResult.finalUrl
  }
  if (property.sourceStatus !== update.sourceStatus) {
    update.sourceLastChangedAt = now.toISOString()
  }
  const isLocalProperty = String(property?._id || '').startsWith('local-')
  if (isLocalProperty || !process.env.SANITY_API_TOKEN || !hasSanityConfig()) {
    const saved = await updateLocalProperty(property._id, update)
    if (!saved) throw new Error(`Property status could not be saved: ${property._id}`)
    return saved
  }
  return writeClient.patch(property._id).set(update).commit()
}

export function canMonitorSource(property) {
  return Boolean(property?.sourceUrl) && canCheckSourceUrl(property.sourceUrl)
}
