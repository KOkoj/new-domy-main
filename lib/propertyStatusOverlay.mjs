const STATUS_FIELDS = [
  'sourceStatus', 'sourceCheckedAt', 'sourceLastChangedAt', 'sourceStatusReason',
  'sourceHttpStatus', 'sourceFinalUrl', 'sourceUnavailableCount'
]

export function overlayRuntimeStatus(bundled, stored) {
  if (!stored) return bundled
  const overlay = {}
  for (const field of STATUS_FIELDS) {
    if (stored[field] !== undefined) overlay[field] = stored[field]
  }
  // The checked-in inventory retains editorial copy and assets. A terminal
  // status stored after deployment is allowed to override only its status.
  if (bundled.status !== 'sold' && ['sold', 'reserved'].includes(stored.status)) {
    overlay.status = stored.status
  }
  return { ...bundled, ...overlay }
}
