import { NextResponse } from 'next/server'
import { requireAdminApiAccess } from '@/lib/adminAuth'
import { getListingAgentDashboard, markListingCandidatePublished, rejectListingCandidate, runListingDiscovery, updateListingAgentConfig } from '@/lib/domyListingAgentStore'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

export async function GET() {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response
  try {
    return NextResponse.json(await getListingAgentDashboard(), { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[domy-listings] dashboard failed:', error)
    return NextResponse.json({ error: 'Agent database is not ready. Apply db/setup-domy-listing-agent.sql through the canonical database workflow.' }, { status: 503 })
  }
}

export async function POST(request) {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response
  const body = await request.json().catch(() => ({}))
  if (body.action !== 'search') return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  try {
    const result = await runListingDiscovery()
    return NextResponse.json(result, { status: result.status === 'error' ? 503 : 200 })
  } catch (error) {
    console.error('[domy-listings] manual search failed:', error)
    return NextResponse.json({ error: error.message || 'Search failed' }, { status: 503 })
  }
}

export async function PATCH(request) {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response
  const body = await request.json().catch(() => ({}))
  try {
    if (body.action === 'settings') return NextResponse.json({ config: await updateListingAgentConfig(body) })
    if (body.action === 'reject' && /^[0-9a-f-]{36}$/i.test(body.id || '')) {
      const candidate = await rejectListingCandidate(body.id)
      return candidate ? NextResponse.json({ candidate }) : NextResponse.json({ error: 'Candidate not found' }, { status: 404 })
    }
    if (body.action === 'published' && /^[0-9a-f-]{36}$/i.test(body.id || '')) {
      return NextResponse.json({ candidate: await markListingCandidatePublished(body.id, body.propertyId) })
    }
    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (error) {
    return NextResponse.json({ error: error.message || 'Update failed' }, { status: 400 })
  }
}
