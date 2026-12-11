import { NextResponse } from 'next/server'
import { requireAdminApiAccess } from '@/lib/adminAuth'
import { getLocalProperties } from '@/lib/localPropertiesStore'
import { getPropertyImage } from '@/lib/getPropertyImage'
import { getLocalizedValue, getPropertyRegionName } from '@/lib/propertyDisplay'
import { getSupabaseAdminClient } from '@/lib/supabaseAdmin'
import { extractImmobiliareId } from '@/lib/availabilityImport.mjs'
import { isMissingTableError } from '@/lib/dbErrors.mjs'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

async function loadFindingsBySlug() {
  try {
    const client = getSupabaseAdminClient()
    const { data, error } = await client
      .from('availability_findings')
      .select('immo_id, property_slug, check_status, confirmed_removed_at, back_live_at, updated_at')
    if (error) {
      if (!isMissingTableError(error, 'availability_findings')) {
        console.error('[ADMIN_PROPERTIES] Findings not loaded:', error.message)
      }
      return new Map()
    }
    return new Map((data || []).map((row) => [row.immo_id, row]))
  } catch {
    return new Map()
  }
}

function toRow(property, findingsByImmoId) {
  const slug = property?.slug?.current || property?._id
  const immoId = extractImmobiliareId(property?.sourceUrl)
  const finding = immoId ? findingsByImmoId.get(immoId) || null : null
  const sourceGone = ['unavailable', 'sold'].includes(property?.sourceStatus) || finding?.check_status === 'removed'
  return {
    id: property._id,
    slug,
    title: getLocalizedValue(property?.title, 'cs', slug),
    city: getLocalizedValue(property?.location?.city?.name, 'cs', ''),
    region: getPropertyRegionName(property, 'cs'),
    price: Number(property?.price?.amount) || null,
    currency: property?.price?.currency || 'EUR',
    status: property?.status || 'available',
    statusOverride: property?.statusOverride || null,
    image: getPropertyImage(property) || null,
    sourceUrl: property?.sourceUrl || null,
    sourceStatus: property?.sourceStatus || null,
    sourceCheckedAt: property?.sourceCheckedAt || null,
    immoId,
    availability: finding
      ? {
          checkStatus: finding.check_status,
          confirmedRemovedAt: finding.confirmed_removed_at,
          backLiveAt: finding.back_live_at,
          updatedAt: finding.updated_at
        }
      : null,
    sourceGone
  }
}

export async function GET() {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response

  try {
    const [properties, findings] = await Promise.all([getLocalProperties(), loadFindingsBySlug()])
    const rows = (properties || []).filter((property) => property?._id).map((property) => toRow(property, findings))
    rows.sort((a, b) => a.title.localeCompare(b.title, 'cs'))
    return NextResponse.json({ properties: rows })
  } catch (error) {
    return NextResponse.json({ error: error?.message || 'Domy se nepodařilo načíst.' }, { status: 500 })
  }
}
