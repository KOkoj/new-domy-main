import { getSupabaseAdminClient } from './supabaseAdmin'
import { dailyTaskKey, normalizeAgentTask, normalizeWorkerCandidate } from './domyAgentTask.mjs'

const TABLE = 'domy_agent_tasks'

function value(result) {
  if (result.error) throw result.error
  return result.data
}

export async function listAgentTasks() {
  const db = getSupabaseAdminClient()
  const [tasks, sources, daily] = await Promise.all([
    db.from(TABLE)
    .select('id, prompt, target_count, status, result, created_at, started_at, finished_at')
    .order('created_at', { ascending: false }).limit(30),
    db.from('domy_agent_approved_sources').select('domain, permission_url, permission_note, enabled, can_republish_text, can_republish_photos').order('domain'),
    db.from('domy_agent_daily_config').select('enabled, prompt, target_count, hour_local, updated_at').eq('id', 1).single()
  ])
  return { tasks: value(tasks) || [], sources: value(sources) || [], daily: value(daily), workerConfigured: (process.env.DOMY_AGENT_WORKER_TOKEN?.length || 0) >= 32 }
}

export async function enqueueAgentTask(input) {
  const task = normalizeAgentTask(input)
  return value(await getSupabaseAdminClient().from(TABLE).insert(task)
    .select('id, prompt, target_count, status, created_at').single())
}

export async function updateDailyAgentTask(input) {
  const task = normalizeAgentTask(input)
  const hour = Number(input?.hour_local)
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) throw new Error('L’ora deve essere tra 0 e 23.')
  if (typeof input?.enabled !== 'boolean') throw new Error('Stato del calendario non valido.')
  return value(await getSupabaseAdminClient().from('domy_agent_daily_config')
    .update({ enabled: input.enabled, prompt: task.prompt, target_count: task.target_count,
      hour_local: hour, updated_at: new Date().toISOString() })
    .eq('id', 1).select('enabled, prompt, target_count, hour_local, updated_at').single())
}

async function enqueueDueDailyTask(db) {
  const daily = value(await db.from('domy_agent_daily_config')
    .select('enabled, prompt, target_count, hour_local').eq('id', 1).single())
  if (!daily.enabled) return
  const key = dailyTaskKey(new Date(), daily.hour_local)
  if (!key) return
  value(await db.from(TABLE).upsert({ prompt: daily.prompt, target_count: daily.target_count,
    task_type: 'property_discovery', scheduled_key: key }, { onConflict: 'scheduled_key', ignoreDuplicates: true }))
}

export async function registerApprovedAgentSource(input) {
  const domain = String(input?.domain || '').trim().toLowerCase().replace(/^www\./, '')
  const permissionUrl = String(input?.permission_url || '').trim()
  const note = String(input?.permission_note || '').trim()
  if (!/^[a-z0-9][a-z0-9.-]{2,250}[a-z0-9]$/.test(domain) || !domain.includes('.') || domain.includes('..') || domain === 'localhost' || domain.endsWith('.local') || /^\d+(?:\.\d+){3}$/.test(domain)) {
    throw new Error('Dominio non valido')
  }
  let evidence
  try { evidence = new URL(permissionUrl) } catch { /* rejected below */ }
  if (evidence?.protocol !== 'https:' || evidence.username || evidence.password || note.length < 20 || note.length > 1000) {
    throw new Error('Inserire un link HTTPS alla prova dei permessi e una nota di almeno 20 caratteri.')
  }
  if (input?.confirm_text_rights !== true || input?.confirm_photo_rights !== true) {
    throw new Error('Occorre confermare i permessi espliciti per testi e fotografie.')
  }
  return value(await getSupabaseAdminClient().from('domy_agent_approved_sources').upsert({
    domain, permission_url: permissionUrl, permission_note: note,
    can_republish_text: true, can_republish_photos: true, enabled: true
  }, { onConflict: 'domain' }).select('domain, permission_url, permission_note, enabled').single())
}

export async function claimAgentTask(workerId) {
  const db = getSupabaseAdminClient()
  const sources = value(await db.from('domy_agent_approved_sources')
    .select('domain, permission_url').eq('enabled', true).eq('can_republish_text', true).eq('can_republish_photos', true))
  if (!sources?.length) return { task: null, sources: [], reason: 'no_approved_sources' }
  await enqueueDueDailyTask(db)
  const rows = value(await db.rpc('claim_domy_agent_task', { p_worker_id: workerId }))
  return { task: rows?.[0] || null, sources }
}

export async function finishAgentTask({ taskId, workerId, candidates, errors = [] }) {
  if (!/^[0-9a-f-]{36}$/i.test(taskId || '')) throw new Error('Invalid task ID')
  if (typeof workerId !== 'string' || workerId.length < 1 || workerId.length > 100) throw new Error('Invalid worker ID')
  if (!Array.isArray(candidates) || candidates.length > 100) throw new Error('Invalid candidates')
  if (!Array.isArray(errors) || errors.length > 20) throw new Error('Invalid errors')
  const db = getSupabaseAdminClient()
  const task = value(await db.from(TABLE)
    .select('id, status, target_count, worker_id, lease_until, result')
    .eq('id', taskId).single())
  if (task.status === 'completed' || task.status === 'partial' || task.status === 'failed') return task.result
  if (task.status !== 'running' || task.worker_id !== workerId || Date.parse(task.lease_until) < Date.now()) {
    throw new Error('Task lease is no longer valid')
  }
  const sources = value(await db.from('domy_agent_approved_sources').select('domain, permission_url')
    .eq('enabled', true).eq('can_republish_text', true).eq('can_republish_photos', true))
  const approvedDomains = (sources || []).map((source) => source.domain)
  const evidenceByDomain = new Map((sources || []).map((source) => [source.domain, source.permission_url]))
  const normalized = candidates.map((item) => normalizeWorkerCandidate(item, approvedDomains)).filter(Boolean)
  const seen = new Set()
  const unique = normalized.filter((item) => {
    if (seen.has(item.source_url)) return false
    seen.add(item.source_url)
    return true
  }).slice(0, task.target_count)
  if (unique.length) value(await db.from('domy_listing_candidates')
    .upsert(unique.map((item) => ({ ...item, agent_task_id: taskId,
      source_permission_url: evidenceByDomain.get(new URL(item.source_url).hostname) })), { onConflict: 'source_url', ignoreDuplicates: true })
    .select('id'))
  const countResult = await db.from('domy_listing_candidates')
    .select('id', { count: 'exact', head: true }).eq('agent_task_id', taskId)
  if (countResult.error) throw countResult.error
  const created = countResult.count || 0
  const result = {
    candidates_created: created,
    candidates_accepted: unique.length,
    candidates_rejected: candidates.length - normalized.length,
    errors: errors.map((item) => String(item).slice(0, 300))
  }
  const status = errors.length && created === 0 ? 'failed' : created >= task.target_count ? 'completed' : 'partial'
  value(await db.from(TABLE).update({ status, result, finished_at: new Date().toISOString(), lease_until: null })
    .eq('id', taskId).eq('status', 'running').eq('worker_id', workerId).select('id').single())
  return result
}
