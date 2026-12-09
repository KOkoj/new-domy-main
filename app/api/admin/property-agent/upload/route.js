import { NextResponse } from 'next/server'
import sharp from 'sharp'
import { randomUUID } from 'crypto'
import { requireAdminApiAccess } from '@/lib/adminAuth'
import { getSupabaseAdminClient } from '@/lib/supabaseAdmin'

export const runtime = 'nodejs'

export async function POST(request) {
  const access = await requireAdminApiAccess()
  if (!access.ok) return access.response
  try {
    const form = await request.formData()
    const id = String(form.get('id') || '')
    const file = form.get('file')
    if (!/^agent-[a-f0-9]{20}$/.test(id) || !file || !file.type?.startsWith('image/') || file.size > 8_000_000) {
      return NextResponse.json({ error: 'Invalid photo or property' }, { status: 400 })
    }
    const client = getSupabaseAdminClient()
    const { data: row, error: lookupError } = await client.from('local_properties').select('data').eq('id', id).maybeSingle()
    if (lookupError) throw lookupError
    if (row?.data?.status !== 'draft') return NextResponse.json({ error: 'Draft not found' }, { status: 404 })
    const raw = Buffer.from(await file.arrayBuffer())
    const metadata = await sharp(raw).metadata()
    if ((metadata.width || 0) < 800 || (metadata.height || 0) < 550) {
      return NextResponse.json({ error: 'Photo resolution is too low (minimum 800 × 550)' }, { status: 400 })
    }
    const image = await sharp(raw).resize(1800, 1400, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 84 }).toBuffer()
    const storagePath = `domy-property-agent/${id}/admin-${randomUUID()}.webp`
    const storage = client.storage.from('documents')
    const { error } = await storage.upload(storagePath, image, { contentType: 'image/webp' })
    if (error) throw error
    return NextResponse.json({ url: storage.getPublicUrl(storagePath).data.publicUrl })
  } catch (error) { return NextResponse.json({ error: error.message }, { status: 500 }) }
}
