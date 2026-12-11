'use client'

import { AlertTriangle, Info } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { INQUIRY_STATUS_LABELS } from '@/lib/inquiryStatus.mjs'
import { PROPERTY_STATUS_LABELS } from '@/lib/propertyStatus.mjs'
import { cn } from '@/lib/utils'

const INQUIRY_STATUS_CLASSES = {
  new: 'border-[#e8c9ae] bg-[#fbf1e8] text-[#8a4f22]',
  replied: 'border-sky-200 bg-sky-50 text-sky-800',
  scheduled: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  closed: 'border-gray-200 bg-gray-100 text-gray-700',
  spam: 'border-red-200 bg-red-50 text-red-700'
}

const PROPERTY_STATUS_CLASSES = {
  available: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  reserved: 'border-amber-200 bg-amber-50 text-amber-800',
  sold: 'border-red-200 bg-red-50 text-red-700',
  withdrawn: 'border-gray-300 bg-gray-100 text-gray-700',
  draft: 'border-gray-200 bg-white text-gray-600'
}

export function InquiryStatusBadge({ status, className }) {
  return (
    <Badge variant="outline" className={cn('text-sm font-medium', INQUIRY_STATUS_CLASSES[status], className)}>
      {INQUIRY_STATUS_LABELS[status] || status}
    </Badge>
  )
}

export function PropertyStatusBadge({ status, className }) {
  const key = status || 'available'
  return (
    <Badge variant="outline" className={cn('text-sm font-medium whitespace-nowrap', PROPERTY_STATUS_CLASSES[key], className)}>
      {PROPERTY_STATUS_LABELS[key] || key}
    </Badge>
  )
}

// Inline notice instead of alert(); tone: info | warning | error | success
export function Notice({ tone = 'info', children, className }) {
  const classes = {
    info: 'border-sky-200 bg-sky-50 text-sky-900',
    warning: 'border-amber-300 bg-amber-50 text-amber-900',
    error: 'border-red-200 bg-red-50 text-red-800',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-900'
  }
  const Icon = tone === 'info' || tone === 'success' ? Info : AlertTriangle
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cn('flex items-start gap-3 rounded-lg border px-4 py-3 text-base', classes[tone], className)}>
      <Icon className="mt-0.5 h-5 w-5 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

const DATE_TIME = new Intl.DateTimeFormat('cs-CZ', {
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Prague'
})

const DATE_ONLY = new Intl.DateTimeFormat('cs-CZ', {
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
  timeZone: 'Europe/Prague'
})

export function formatDateTime(value) {
  const parsed = Date.parse(value || '')
  return Number.isFinite(parsed) ? DATE_TIME.format(new Date(parsed)) : '-'
}

export function formatDate(value) {
  const parsed = Date.parse(value || '')
  return Number.isFinite(parsed) ? DATE_ONLY.format(new Date(parsed)) : '-'
}

// "před 5 min", "před 3 h", otherwise a date.
export function formatRelative(value, now = Date.now()) {
  const parsed = Date.parse(value || '')
  if (!Number.isFinite(parsed)) return '-'
  const minutes = Math.round((now - parsed) / 60000)
  if (minutes < 1) return 'právě teď'
  if (minutes < 60) return `před ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `před ${hours} h`
  return formatDate(value)
}

const PRICE = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 })

export function formatEuro(value) {
  return Number.isFinite(Number(value)) && Number(value) > 0 ? `${PRICE.format(Number(value))} €` : '-'
}

export async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(payload?.error || `Požadavek selhal (${response.status})`)
    error.payload = payload
    throw error
  }
  return payload
}
