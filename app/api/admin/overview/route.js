import { NextResponse } from 'next/server'
import { requireAdminApiAccess } from '@/lib/adminAuth'
import { getSupabaseAdminClient } from '@/lib/supabaseAdmin'
import { isImportStale } from '@/lib/availabilityImport.mjs'
import { isMissingColumnError, isMissingTableError, MIGRATIONS, missingMigrationMessage } from '@/lib/dbErrors.mjs'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// Small "what needs attention" summary for the admin menu badge and the
// dashboard tiles. Every part degrades gracefully without migrations.
async function countNewInquiries(db, missing) {
  const byStatus = await db.from('inquiries').select('id', { count: 'exact', head: true }).eq('status', 'new')
  if (!byStatus.error) return byStatus.count || 0
  if (!isMissingColumnError(byStatus.error, ['status'])) throw byStatus.error
  missing.add(MIGRATIONS.inquiryInbox)
  const legacy = await db.from('inquiries').select('id', { count: 'exact', head: true }).eq('responded', false)
  if (!legacy.error) return legacy.count || 0
  return null
}

async function countAutoMarked(db, missing) {
  const since = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString()
  const { count, error } = await db
    .from('property_status_events')
    .select('id', { count: 'exact', head: true })
    .eq('source', 'kontrola')
    .eq('to_status', 'sold')
    .gte('created_at', since)
  if (!error) return count || 0
  if (isMissingTableError(error, 'property_status_events')) {
    missing.add(MIGRATIONS.propertyStatusEvents)
    return null
  }
  throw error
}

async function loadLastImport(db, missing) {
  const { data, error } = await db
    .from('availability_imports')
    .select('id, received_at, reported_at, status, status_reason, summary_cs, problems, origin')
    .in('status', ['ok', 'suspicious', 'applied'])
    .order('received_at', { ascending: false })
    .limit(1)
  if (!error) return data?.[0] || null
  if (isMissingTableError(error, 'availability_imports')) {
    missing.add(MIGRATIONS.availabilityImports)
    return null
  }
  throw error
}

export async function GET() {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response

  try {
    const db = getSupabaseAdminClient()
    const missing = new Set()
    const [newInquiries, autoMarkedLast7Days, lastImport] = await Promise.all([
      countNewInquiries(db, missing),
      countAutoMarked(db, missing),
      loadLastImport(db, missing)
    ])
    return NextResponse.json({
      newInquiries,
      autoMarkedLast7Days,
      availability: {
        lastImport,
        stale: isImportStale(lastImport?.received_at),
        suspicious: lastImport?.status === 'suspicious'
      },
      missingMigrations: [...missing].map(missingMigrationMessage)
    })
  } catch (error) {
    return NextResponse.json({ error: error?.message || 'Přehled se nepodařilo načíst.' }, { status: 500 })
  }
}
