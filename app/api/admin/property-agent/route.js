import { NextResponse } from 'next/server'
import { requireAdminApiAccess } from '@/lib/adminAuth'
import { getSupabaseAdminClient } from '@/lib/supabaseAdmin'
import { getAgentSettings, saveAgentSettings } from '@/lib/propertyAgentSettings'
import { runPropertyDiscovery } from '@/lib/propertyAgent'
import { normalizeListingUrl } from '@/lib/propertyAgentSource'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

async function loadAgentProperty(id) {
  const { data, error } = await getSupabaseAdminClient().from('local_properties')
    .select('data').eq('id', id).maybeSingle()
  if (error) throw error
  return data?.data || null
}

function isOwnedPhoto(url, id) {
  try {
    const parsed = new URL(url)
    const storage = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
    return parsed.protocol === 'https:' && parsed.hostname === storage.hostname &&
      parsed.pathname.startsWith(`/storage/v1/object/public/documents/domy-property-agent/${id}/`)
  } catch { return false }
}

export async function GET() {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response
  try {
    const [settings, result] = await Promise.all([
      getAgentSettings(),
      getSupabaseAdminClient().from('local_properties').select('data, updated_at')
        .like('id', 'agent-%').order('updated_at', { ascending: false }).limit(200)
    ])
    if (result.error) throw result.error
    return NextResponse.json({ settings, properties: (result.data || []).map((row) => row.data) })
  } catch (error) { return NextResponse.json({ error: error.message }, { status: 500 }) }
}

export async function POST(request) {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response
  try {
    const body = await request.json()
    if (body.action === 'settings') {
      return NextResponse.json({ settings: await saveAgentSettings(body.settings) })
    }
    if (body.action === 'run') return NextResponse.json(await runPropertyDiscovery())
    const id = String(body.id || '')
    if (!/^agent-[a-f0-9]{20}$/.test(id)) return NextResponse.json({ error: 'Invalid property' }, { status: 400 })
    const current = await loadAgentProperty(id)
    if (!current) return NextResponse.json({ error: 'Property not found' }, { status: 404 })
    if (body.action === 'reject') {
      if (current.status !== 'draft') return NextResponse.json({ error: 'Only drafts can be rejected' }, { status: 409 })
      const property = { ...current, status: 'private', reviewState: 'rejected', reviewedBy: access.user.id,
        reviewedAt: new Date().toISOString(), _updatedAt: new Date().toISOString() }
      const { error } = await getSupabaseAdminClient().from('local_properties')
        .update({ data: property, updated_at: property._updatedAt }).eq('id', id)
      if (error) throw error
      return NextResponse.json({ property })
    }
    if (body.action !== 'save' && body.action !== 'publish') {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
    }
    if (current.status !== 'draft') return NextResponse.json({ error: 'Only drafts can be edited' }, { status: 409 })
    const input = body.property || {}
    const images = Array.isArray(input.images) ? input.images.filter((url) => isOwnedPhoto(url, id)).slice(0, 20) : current.images
    const city = String(input.city ?? current.location?.city?.name?.it ?? '').trim().slice(0, 120)
    const property = {
      ...current,
      title: { ...current.title, it: String(input.titleIt ?? current.title.it).trim().slice(0, 300),
        cs: String(input.titleCs ?? current.title.cs).trim().slice(0, 300) },
      description: { ...current.description, it: String(input.descriptionIt ?? current.description.it).trim().slice(0, 12000),
        cs: String(input.descriptionCs ?? current.description.cs).trim().slice(0, 12000) },
      price: { ...current.price, amount: Number(input.price ?? current.price.amount) },
      location: { ...current.location, city: { ...current.location?.city,
        name: { it: city, cs: city, en: city }, slug: { current: city.toLowerCase().replace(/[^a-z0-9]+/g, '-') },
      }, address: {
        it: String(input.address ?? current.location?.address?.it ?? '').trim().slice(0, 250),
        cs: String(input.address ?? current.location?.address?.it ?? '').trim().slice(0, 250),
        en: String(input.address ?? current.location?.address?.it ?? '').trim().slice(0, 250)
      } },
      images,
      seoTitle: { ...current.seoTitle, it: String(input.titleIt ?? current.title.it).trim().slice(0, 160),
        cs: String(input.titleCs ?? current.title.cs).trim().slice(0, 160) },
      seoDescription: { ...current.seoDescription, it: String(input.descriptionIt ?? current.description.it).trim().slice(0, 160),
        cs: String(input.descriptionCs ?? current.description.cs).trim().slice(0, 160) },
      _updatedAt: new Date().toISOString()
    }
    if (body.action === 'publish') {
      if (body.confirmed !== true) return NextResponse.json({ error: 'Admin confirmation required' }, { status: 400 })
      if (!normalizeListingUrl(property.sourceUrl) || !property.title.cs || property.description.cs.length < 100 ||
        !property.title.it || !property.description.it || !Number.isFinite(property.price.amount) ||
        property.price.amount <= 0 || !city || !property.location.address.it || images.length === 0) {
        return NextResponse.json({ error: 'Complete title, descriptions, price, address and at least one uploaded photo before publishing' }, { status: 400 })
      }
      property.status = 'available'
      property.reviewState = 'approved'
      property.reviewedBy = access.user.id
      property.reviewedAt = new Date().toISOString()
    }
    const { error } = await getSupabaseAdminClient().from('local_properties')
      .update({ data: property, updated_at: property._updatedAt }).eq('id', id)
    if (error) throw error
    return NextResponse.json({ property })
  } catch (error) {
    console.error('[PROPERTY_AGENT_ADMIN]', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
