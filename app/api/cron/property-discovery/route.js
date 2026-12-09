import { NextResponse } from 'next/server'
import { runPropertyDiscovery } from '@/lib/propertyAgent'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

export async function GET(request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try { return NextResponse.json(await runPropertyDiscovery()) }
  catch (error) {
    console.error('[PROPERTY_DISCOVERY]', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
