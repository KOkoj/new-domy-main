const SUPPORTED_HOSTS = new Set([
  'immobiliare.it', 'www.immobiliare.it',
  'idealista.it', 'www.idealista.it',
  'risorseimmobiliari.it', 'www.risorseimmobiliari.it',
  'rightmove.co.uk', 'www.rightmove.co.uk'
])

export function canCheckSourceUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && SUPPORTED_HOSTS.has(url.hostname) &&
      !['/', ''].includes(url.pathname)
  } catch {
    return false
  }
}

function normalizedText(html) {
  return String(html || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:nbsp|#160);/gi, ' ')
    .replace(/&(?:egrave|#232);/gi, 'è')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

export function inferListingState({ httpStatus, finalUrl, requestedUrl, bodyText }) {
  const text = normalizedText(bodyText)
  if ([401, 403, 429].includes(httpStatus) || httpStatus >= 500 || !httpStatus ||
      /captcha|access denied|just a moment|verify you are human|richiesta bloccata/.test(text.slice(0, 1000))) {
    return { sourceStatus: 'unknown', reason: `blocked_or_http_${httpStatus || 'unknown'}` }
  }

  if ([404, 410].includes(httpStatus)) {
    return { sourceStatus: 'unavailable', reason: `http_${httpStatus}` }
  }

  if (httpStatus < 200 || httpStatus >= 300) {
    return { sourceStatus: 'unknown', reason: `http_${httpStatus}` }
  }

  if (/\b(?:immobile|annuncio|proprietà|casa)\s+(?:è\s+stato\s+)?vendut[oa]\b|\bproperty\s+sold\b/.test(text)) {
    return { sourceStatus: 'sold', reason: 'explicit_sold_notice' }
  }

  if (/annuncio\s+non\s+(?:è\s+)?(?:più\s+)?disponibile|annuncio\s+(?:non\s+)?più\s+online|immobile\s+non\s+(?:è\s+)?(?:più\s+)?disponibile|this\s+(?:listing|property)\s+is\s+no\s+longer\s+available|listing\s+not\s+available|annuncio\s+disattivato/.test(text)) {
    return { sourceStatus: 'unavailable', reason: 'explicit_unavailable_notice' }
  }

  try {
    const requested = new URL(requestedUrl)
    const final = new URL(finalUrl || requestedUrl)
    if (requested.hostname !== final.hostname ||
        (requested.pathname.replace(/\/$/, '') !== final.pathname.replace(/\/$/, '') &&
         !final.pathname.startsWith(requested.pathname))) {
      return { sourceStatus: 'unknown', reason: 'redirect_unverified' }
    }
  } catch {
    return { sourceStatus: 'unknown', reason: 'invalid_final_url' }
  }

  if (text.length < 500) {
    return { sourceStatus: 'unknown', reason: 'empty_or_short_page' }
  }
  return { sourceStatus: 'active', reason: 'listing_page_loaded' }
}

// The web monitor only records what it saw on the source portal. It never
// changes the property status itself: a blocked or vanished page is not proof
// of a sale. `sourceGoneConfirmed` is informational for the admin.
export function nextMonitoredStatus(property, result, now = new Date()) {
  const currentStatus = property.status || 'available'
  const previousUnavailable = property.sourceStatus === 'unavailable' &&
    Number(property.sourceUnavailableCount) > 0 &&
    Number.isFinite(Date.parse(property.sourceCheckedAt || '')) &&
    now.getTime() - Date.parse(property.sourceCheckedAt) >= 24 * 60 * 60 * 1000
  const sourceUnavailableCount = result.sourceStatus === 'unavailable'
    ? (previousUnavailable ? Number(property.sourceUnavailableCount) + 1 : 1)
    : 0
  const sourceGoneConfirmed = result.sourceStatus === 'sold' || sourceUnavailableCount >= 2
  return {
    status: currentStatus,
    sourceUnavailableCount,
    sourceGoneConfirmed
  }
}

export function sourceShard(value) {
  const key = String(value || '')
  let hash = 0
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return hash % 2
}
