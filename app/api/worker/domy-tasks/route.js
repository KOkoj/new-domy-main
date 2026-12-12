import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { claimAgentTask, finishAgentTask } from '@/lib/domyAgentTaskStore'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

function authorize(request) {
  const secret = process.env.DOMY_AGENT_WORKER_TOKEN
  if (!secret || secret.length < 32) return NextResponse.json({ error: 'Worker is not configured' }, { status: 503 })
  const supplied = request.headers.get('authorization')?.replace(/^Bearer /, '') || ''
  const expected = Buffer.from(secret)
  const actual = Buffer.from(supplied)
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return null
}

export async function GET(request) {
  const denied = authorize(request)
  if (denied) return denied
  const workerId = new URL(request.url).searchParams.get('worker_id') || ''
  if (!/^[a-zA-Z0-9._-]{1,100}$/.test(workerId)) return NextResponse.json({ error: 'Invalid worker ID' }, { status: 400 })
  try {
    const claim = await claimAgentTask(workerId)
    return NextResponse.json(claim, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[domy-worker] claim failed:', error)
    return NextResponse.json({ error: 'Could not claim task' }, { status: 503 })
  }
}

export async function POST(request) {
  const denied = authorize(request)
  if (denied) return denied
  try {
    const body = await request.json()
    return NextResponse.json({ result: await finishAgentTask(body) })
  } catch (error) {
    return NextResponse.json({ error: error.message || 'Could not finish task' }, { status: 400 })
  }
}
