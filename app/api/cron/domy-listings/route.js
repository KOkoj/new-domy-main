import { NextResponse } from 'next/server'
import { runListingDiscovery } from '@/lib/domyListingAgentStore'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

export async function GET(request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const result = await runListingDiscovery()
    return NextResponse.json(result, { status: result.status === 'error' ? 503 : 200 })
  } catch (error) {
    console.error('[domy-listings] scheduled search failed:', error)
    return NextResponse.json({ error: 'Search failed; see admin run history' }, { status: 503 })
  }
}
