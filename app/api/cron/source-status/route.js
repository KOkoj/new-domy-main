import { NextResponse } from 'next/server'
import {
  canMonitorSource,
  checkSourceListing,
  loadSourceTrackedProperties,
  updatePropertySourceStatus
} from '@/lib/sourceStatusMonitor'
import { sourceShard } from '@/lib/sourceStatusRules.mjs'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

function isAuthorized(request) {
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) return false
  return request.headers.get('authorization') === `Bearer ${cronSecret}`
}

async function runSourceStatusCron() {
  const allProperties = await loadSourceTrackedProperties()
  const dayShard = Math.floor(Date.now() / 86400000) % 2
  const monitorableProperties = allProperties.filter((property) =>
    property.status === 'available' && canMonitorSource(property) &&
    sourceShard(property._id || property?.slug?.current) === dayShard
  )

  const summary = {
    checkedAt: new Date().toISOString(),
    shard: dayShard,
    scanned: monitorableProperties.length,
    updated: 0,
    unchanged: 0,
    unknown: 0,
    blocked: 0,
    skipped: Math.max(allProperties.length - monitorableProperties.length, 0),
    errors: []
  }

  async function checkOne(property) {
    try {
      const result = await checkSourceListing(property.sourceUrl)
      if (result.sourceStatus === 'unknown') summary.unknown += 1
      if (result.reason?.startsWith('blocked_or_')) summary.blocked += 1
      const saved = await updatePropertySourceStatus(property, result)
      // The cron records source* fields only; it never changes `status`.
      const sourceChanged = property.sourceStatus !== saved.sourceStatus

      if (sourceChanged) {
        summary.updated += 1
      } else {
        summary.unchanged += 1
      }
    } catch (error) {
      summary.errors.push({
        propertyId: property._id,
        sourceUrl: property.sourceUrl,
        message: error?.message || 'Unknown source check error'
      })
    }
  }

  // Bounded concurrency keeps a full 48-hour cycle within a function run.
  for (let index = 0; index < monitorableProperties.length; index += 8) {
    await Promise.all(monitorableProperties.slice(index, index + 8).map(checkOne))
  }

  return {
    success: summary.errors.length === 0 &&
      (summary.scanned === 0 || summary.unknown < summary.scanned),
    ...summary
  }
}

export async function GET(request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: 'Persistent property storage is not configured' }, { status: 503 })
  }

  try {
    const result = await runSourceStatusCron()
    return NextResponse.json(result, { status: result.success ? 200 : 503 })
  } catch (error) {
    return NextResponse.json(
      { error: error?.message || 'Source status cron failed' },
      { status: 500 }
    )
  }
}
