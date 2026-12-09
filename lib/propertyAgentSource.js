import { createHash } from 'crypto'

const LISTING_HOSTS = [
  'immobiliare.it', 'idealista.it', 'casa.it', 'kyero.com',
  'wikicasa.it', 'trovacasa.it', 'risorseimmobiliari.it'
]
const IMAGE_HOSTS = [...LISTING_HOSTS, 'im-cdn.it', 'cloudinary.com', 'imgix.net']

function allowedHost(host, roots) {
  return roots.some((root) => host === root || host.endsWith(`.${root}`))
}

export function normalizeListingUrl(value) {
  try {
    const url = new URL(String(value || '').trim())
    if (url.protocol !== 'https:' || !allowedHost(url.hostname.toLowerCase(), LISTING_HOSTS)) return null
    url.hash = ''
    url.search = ''
    url.pathname = url.pathname.replace(/\/+$/, '') || '/'
    return url.toString()
  } catch {
    return null
  }
}

export function isIndividualListingUrl(value) {
  const normalized = normalizeListingUrl(value)
  if (!normalized) return false
  const { hostname, pathname } = new URL(normalized)
  if (hostname.endsWith('immobiliare.it')) return /^\/annunci\/\d+$/i.test(pathname)
  if (hostname.endsWith('idealista.it')) return /^\/(?:[a-z]{2}\/)?(?:pro\/[^/]+\/)?immobile\/\d+$/i.test(pathname)
  if (hostname.endsWith('casa.it')) return /^\/immobili\/\d+$/i.test(pathname)
  if (hostname.endsWith('kyero.com')) return /^\/(?:[a-z]{2}\/)?property\/\d+/i.test(pathname)
  if (hostname.endsWith('wikicasa.it')) return /^\/annuncio\/\d+$/i.test(pathname)
  if (hostname.endsWith('trovacasa.it')) return /^\/annunci\/[a-z]{2}-tc-\d+-\d+$/i.test(pathname)
  if (hostname.endsWith('risorseimmobiliari.it')) return /\/vendita-[^/]+-\d+\.html$/i.test(pathname)
  return false
}

export function isAllowedSourceImageUrl(value) {
  try {
    const url = new URL(String(value || ''))
    return url.protocol === 'https:' && allowedHost(url.hostname.toLowerCase(), IMAGE_HOSTS)
  } catch { return false }
}

export function agentPropertyId(sourceUrl) {
  return `agent-${createHash('sha256').update(sourceUrl).digest('hex').slice(0, 20)}`
}

function decodeHtml(value) {
  return String(value || '')
    .replace(/&quot;|&#34;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ').trim()
}

function metaContent(html, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const tag = html.match(new RegExp(`<meta\\s+[^>]*(?:property|name)=["']${escaped}["'][^>]*>`, 'i'))?.[0]
    || html.match(new RegExp(`<meta\\s+[^>]*content=["'][^"']*["'][^>]*(?:property|name)=["']${escaped}["'][^>]*>`, 'i'))?.[0]
  return decodeHtml(tag?.match(/content=["']([^"']*)["']/i)?.[1])
}

function imageUrlsFromHtml(html, baseUrl) {
  const candidates = []
  const add = (value) => {
    if (!value) return
    try {
      const url = new URL(decodeHtml(String(value).replace(/\\\//g, '/')), baseUrl)
      if (url.protocol !== 'https:' || !allowedHost(url.hostname.toLowerCase(), IMAGE_HOSTS)) return
      if (!/\.(jpe?g|png|webp)(?:$|\?)/i.test(url.toString())) return
      if (/logo|icon|avatar|placeholder|thumb|sprite/i.test(url.pathname)) return
      candidates.push(url.toString())
    } catch { /* malformed media URL */ }
  }
  add(metaContent(html, 'og:image'))
  for (const match of html.matchAll(/(?:https?:)?\\?\/\\?\/[^\s"'<>]+?\.(?:jpe?g|png|webp)(?:\?[^\s"'<>]*)?/gi)) {
    add(match[0].replace(/^\/\//, 'https://'))
  }
  return [...new Set(candidates)].slice(0, 24)
}

export async function inspectListing(sourceUrl) {
  const normalized = normalizeListingUrl(sourceUrl)
  if (!normalized) throw new Error('Unsupported listing URL')
  try {
    const response = await fetch(normalized, {
      redirect: 'manual', signal: AbortSignal.timeout(9000),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DomyPropertyReview/1.0)' }
    })
    if (!response.ok || response.headers.get('content-type')?.includes('text/html') !== true) {
      return { verified: false, title: '', description: '', imageUrls: [] }
    }
    const size = Number(response.headers.get('content-length') || 0)
    if (size > 2_000_000) return { verified: false, title: '', description: '', imageUrls: [] }
    const html = (await response.text()).slice(0, 2_000_000)
    if (/captcha|verify you are human|access denied/i.test(html.slice(0, 20000))) {
      return { verified: false, title: '', description: '', imageUrls: [] }
    }
    return {
      verified: true,
      title: metaContent(html, 'og:title') || decodeHtml(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]),
      description: metaContent(html, 'og:description') || metaContent(html, 'description'),
      imageUrls: imageUrlsFromHtml(html, normalized)
    }
  } catch {
    return { verified: false, title: '', description: '', imageUrls: [] }
  }
}
