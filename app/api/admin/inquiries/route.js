import { NextResponse } from 'next/server'
import { requireAdminApiAccess } from '@/lib/adminAuth'
import { getAllProperties } from '@/lib/propertyApi'
import { countInquiriesByStatus } from '@/lib/inquiryStatus.mjs'
import { getInquiryClient, inboxMigrationMessage, withResolvedStatus } from '@/lib/inquiryStore'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

function propertyTitleCs(property) {
  const title = property?.title
  if (typeof title === 'string') return title
  return title?.cs || title?.en || title?.it || null
}

export async function GET() {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response

  try {
    const supabase = getInquiryClient(access)
    const [{ data, error }, properties] = await Promise.all([
      supabase
        .from('inquiries')
        .select('*')
        .order('createdAt', { ascending: false }),
      getAllProperties(new URLSearchParams(), { includeWithdrawn: true }).catch(() => [])
    ])

    if (error) throw error

    const propertyByKey = new Map()
    for (const property of properties || []) {
      const slug = property?.slug?.current
      if (!slug) continue
      const info = { slug, title: propertyTitleCs(property), status: property.status || 'available' }
      if (property?._id) propertyByKey.set(property._id, info)
      propertyByKey.set(slug, info)
    }

    const rows = data || []
    const inquiries = rows.map((inquiry) => {
      const listingId = inquiry.listingId || inquiry.listing_id || null
      const property = listingId ? propertyByKey.get(listingId) || null : null
      return {
        ...withResolvedStatus(inquiry),
        listingId,
        listingSlug: property?.slug || listingId,
        property
      }
    })

    const inboxMigrated = rows.length === 0 || rows.some((row) => Object.prototype.hasOwnProperty.call(row, 'status'))

    return NextResponse.json({
      inquiries,
      counts: countInquiriesByStatus(rows),
      warning: inboxMigrated ? null : `${inboxMigrationMessage()}. Stavy Domluveno, Uzavřeno a Spam nepůjde uložit.`
    })
  } catch (error) {
    console.error('[ADMIN_INQUIRIES] Failed to load inquiries:', error)
    return NextResponse.json(
      { error: error?.message || 'Dotazy se nepodařilo načíst.' },
      { status: 500 }
    )
  }
}

export async function DELETE(request) {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response

  try {
    const url = new URL(request.url)
    const id = String(url.searchParams.get('id') || '').trim()

    if (!id) {
      return NextResponse.json({ error: 'Chybí id dotazu.' }, { status: 400 })
    }

    const supabase = getInquiryClient(access)
    const { data, error } = await supabase
      .from('inquiries')
      .delete()
      .eq('id', id)
      .select('id')
      .maybeSingle()

    if (error) throw error
    if (!data) {
      return NextResponse.json({ error: 'Dotaz nebyl nalezen.' }, { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[ADMIN_INQUIRIES] Failed to delete inquiry:', error)
    return NextResponse.json(
      { error: error?.message || 'Dotaz se nepodařilo smazat.' },
      { status: 500 }
    )
  }
}
