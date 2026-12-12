import { NextResponse } from 'next/server'
import { requireAdminApiAccess } from '@/lib/adminAuth'
import { enqueueAgentTask, listAgentTasks, registerApprovedAgentSource, updateDailyAgentTask } from '@/lib/domyAgentTaskStore'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response
  try {
    return NextResponse.json(await listAgentTasks(), { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[domy-tasks] load failed:', error)
    return NextResponse.json({ error: 'La coda dei compiti non è pronta. Applicare db/add-domy-agent-tasks.sql.' }, { status: 503 })
  }
}

export async function POST(request) {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response
  try {
    const body = await request.json()
    if (body.action === 'approve_source') return NextResponse.json({ source: await registerApprovedAgentSource(body) }, { status: 201 })
    return NextResponse.json({ task: await enqueueAgentTask(body) }, { status: 201 })
  } catch (error) {
    return NextResponse.json({ error: error.message || 'Impossibile creare il compito' }, { status: 400 })
  }
}

export async function PATCH(request) {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response
  try {
    return NextResponse.json({ daily: await updateDailyAgentTask(await request.json()) })
  } catch (error) {
    return NextResponse.json({ error: error.message || 'Impossibile aggiornare il calendario' }, { status: 400 })
  }
}
