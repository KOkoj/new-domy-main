'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Euro, ExternalLink, History, Pencil, RefreshCw, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  BULK_ACTION_LABELS,
  BULK_TARGET_STATUSES,
  PROPERTY_STATUS_LABELS,
  STATUS_SOURCE_LABELS
} from '@/lib/propertyStatus.mjs'
import { foldText } from '@/lib/clientMessages'
import {
  Notice,
  PropertyStatusBadge,
  fetchJson,
  formatDate,
  formatDateTime,
  formatEuro
} from '@/components/admin/AdminStatus'

const STATUS_FILTERS = ['all', 'available', 'reserved', 'sold', 'withdrawn', 'draft']

function lastSourceCheck(row) {
  const candidates = [row.sourceCheckedAt, row.availability?.updatedAt].filter(Boolean)
  if (!candidates.length) return null
  return candidates.sort().at(-1)
}

function SourceState({ row }) {
  if (row.availability?.checkStatus === 'removed') {
    return <span className="text-red-700">Zmizel z Immobiliare</span>
  }
  if (row.availability?.backLiveAt && row.availability?.checkStatus === 'live') {
    return <span className="text-sky-800">Inzerát je zpět na portálu</span>
  }
  if (row.sourceStatus === 'unavailable' || row.sourceStatus === 'sold') {
    return <span className="text-red-700">Zdroj nedostupný</span>
  }
  if (row.availability?.checkStatus === 'live' || row.sourceStatus === 'active') {
    return <span className="text-emerald-800">Inzerát běží</span>
  }
  return <span className="text-gray-500">Neověřeno</span>
}

export default function AdminPropertiesTable() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [regionFilter, setRegionFilter] = useState('all')
  const [sourceGoneOnly, setSourceGoneOnly] = useState(false)
  const [selected, setSelected] = useState(() => new Set())

  const [bulkTarget, setBulkTarget] = useState(null)
  const [bulkReason, setBulkReason] = useState('')
  const [bulkBusy, setBulkBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)

  const [historyRow, setHistoryRow] = useState(null)
  const [history, setHistory] = useState({ loading: false, events: [], warning: null })

  const load = useCallback(async () => {
    setError(null)
    try {
      const payload = await fetchJson('/api/admin/properties')
      setRows(payload.properties || [])
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const regions = useMemo(
    () => [...new Set(rows.map((row) => row.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'cs')),
    [rows]
  )

  const visible = useMemo(() => {
    const needle = foldText(search.trim())
    return rows.filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false
      if (regionFilter !== 'all' && row.region !== regionFilter) return false
      if (sourceGoneOnly && !row.sourceGone) return false
      if (!needle) return true
      return [row.title, row.city, row.region, row.slug, row.immoId].some((value) => foldText(value).includes(needle))
    })
  }, [rows, search, statusFilter, regionFilter, sourceGoneOnly])

  const statusCounts = useMemo(() => {
    const counts = { all: rows.length }
    for (const row of rows) counts[row.status] = (counts[row.status] || 0) + 1
    return counts
  }, [rows])

  const selectedRows = useMemo(() => rows.filter((row) => selected.has(row.slug)), [rows, selected])
  const allVisibleSelected = visible.length > 0 && visible.every((row) => selected.has(row.slug))

  const toggleRow = (slug, checked) => {
    setSelected((current) => {
      const next = new Set(current)
      if (checked) next.add(slug)
      else next.delete(slug)
      return next
    })
  }

  const toggleAllVisible = (checked) => {
    setSelected((current) => {
      const next = new Set(current)
      for (const row of visible) {
        if (checked) next.add(row.slug)
        else next.delete(row.slug)
      }
      return next
    })
  }

  const bulkChanges = bulkTarget ? selectedRows.filter((row) => row.status !== bulkTarget && row.status !== 'draft') : []
  const bulkSkipped = bulkTarget ? selectedRows.length - bulkChanges.length : 0

  const runBulk = async () => {
    if (!bulkTarget) return
    setBulkBusy(true)
    setFeedback(null)
    try {
      const payload = await fetchJson('/api/admin/properties/status', {
        method: 'POST',
        body: JSON.stringify({
          slugs: bulkChanges.map((row) => row.slug),
          status: bulkTarget,
          reason: bulkReason.trim() || null
        })
      })
      const changed = payload.changed?.length || 0
      const failed = payload.failed?.length || 0
      const parts = [`Změněno ${changed} domů na ${PROPERTY_STATUS_LABELS[bulkTarget]}.`]
      if (failed) parts.push(`Nepodařilo se u ${failed}: ${payload.failed.map((item) => item.slug).join(', ')}.`)
      if (payload.warning) parts.push(payload.warning)
      setFeedback({ tone: failed || payload.warning ? 'warning' : 'success', text: parts.join(' ') })
      setSelected(new Set())
      setBulkTarget(null)
      setBulkReason('')
      await load()
    } catch (bulkError) {
      setFeedback({ tone: 'error', text: bulkError.message })
      setBulkTarget(null)
    } finally {
      setBulkBusy(false)
    }
  }

  const openHistory = async (row) => {
    setHistoryRow(row)
    setHistory({ loading: true, events: [], warning: null })
    try {
      const payload = await fetchJson(`/api/admin/properties/status?slug=${encodeURIComponent(row.slug)}`)
      setHistory({ loading: false, events: payload.events || [], warning: payload.warning || null })
    } catch (historyError) {
      setHistory({ loading: false, events: [], warning: historyError.message })
    }
  }

  return (
    <div className="space-y-6 text-base">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Domy</h1>
          <p className="mt-1 text-gray-600">
            Přehled všech domů a hromadná změna stavu. Texty a fotky se upravují v <Link href="/admin/content" className="text-[#2b5a2b] underline">editoru obsahu</Link>.
          </p>
        </div>
        <Button variant="outline" onClick={() => { setLoading(true); load() }}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Obnovit
        </Button>
      </div>

      {error && <Notice tone="error">Domy se nepodařilo načíst: {error}</Notice>}
      {feedback && <Notice tone={feedback.tone}>{feedback.text}</Notice>}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Hledat název, obec, ID inzerátu"
            className="pl-9 text-base"
            aria-label="Hledat dům"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-48 text-base" aria-label="Filtr stavu">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_FILTERS.map((status) => (
              <SelectItem key={status} value={status} className="text-base">
                {status === 'all' ? 'Všechny stavy' : PROPERTY_STATUS_LABELS[status]} ({statusCounts[status] || 0})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={regionFilter} onValueChange={setRegionFilter}>
          <SelectTrigger className="w-52 text-base" aria-label="Filtr regionu">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-base">Všechny regiony</SelectItem>
            {regions.map((region) => (
              <SelectItem key={region} value={region} className="text-base">{region}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <label className="flex cursor-pointer items-center gap-2 text-base text-gray-800">
          <Checkbox checked={sourceGoneOnly} onCheckedChange={(value) => setSourceGoneOnly(value === true)} />
          Zdroj zmizel
        </label>
        <span className="ml-auto text-sm text-gray-600">Zobrazeno {visible.length} z {rows.length}</span>
      </div>

      {selected.size > 0 && (
        <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-[#2b5a2b]/30 bg-[#f4f8f3] px-4 py-3 shadow-sm">
          <span className="mr-2 font-medium text-gray-900">Vybráno {selected.size}</span>
          {BULK_TARGET_STATUSES.map((status) => (
            <Button
              key={status}
              variant={status === 'available' ? 'outline' : 'default'}
              onClick={() => setBulkTarget(status)}
            >
              {BULK_ACTION_LABELS[status]}
            </Button>
          ))}
          <Button variant="ghost" className="ml-auto" onClick={() => setSelected(new Set())}>
            <X className="mr-1 h-4 w-4" />
            Zrušit výběr
          </Button>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={allVisibleSelected}
                  onCheckedChange={(value) => toggleAllVisible(value === true)}
                  aria-label="Vybrat všechny zobrazené"
                />
              </TableHead>
              <TableHead className="w-20 text-sm">Náhled</TableHead>
              <TableHead className="text-sm">Název</TableHead>
              <TableHead className="text-sm">Obec a region</TableHead>
              <TableHead className="text-sm">Cena</TableHead>
              <TableHead className="text-sm">Stav</TableHead>
              <TableHead className="text-sm">Zdroj</TableHead>
              <TableHead className="text-sm">Poslední kontrola</TableHead>
              <TableHead className="text-sm"><span className="sr-only">Akce</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={9} className="py-8 text-center text-gray-600">Načítám domy…</TableCell></TableRow>
            ) : visible.length === 0 ? (
              <TableRow><TableCell colSpan={9} className="py-8 text-center text-gray-600">Žádný dům neodpovídá filtrům.</TableCell></TableRow>
            ) : visible.map((row) => (
              <TableRow key={row.slug} data-state={selected.has(row.slug) ? 'selected' : undefined}>
                <TableCell>
                  <Checkbox
                    checked={selected.has(row.slug)}
                    onCheckedChange={(value) => toggleRow(row.slug, value === true)}
                    aria-label={`Vybrat ${row.title}`}
                  />
                </TableCell>
                <TableCell>
                  {row.image ? (
                    <img src={row.image} alt="" loading="lazy" className="h-12 w-16 rounded-md object-cover" />
                  ) : (
                    <div className="h-12 w-16 rounded-md bg-gray-100" />
                  )}
                </TableCell>
                <TableCell className="max-w-xs">
                  <Link href={`/properties/${encodeURIComponent(row.slug)}`} target="_blank" className="font-medium text-gray-900 hover:underline">
                    {row.title}
                  </Link>
                  {row.statusOverride?.source === 'kontrola' && (
                    <p className="text-sm text-gray-600">Označeno kontrolou {formatDate(row.statusOverride.at)}</p>
                  )}
                </TableCell>
                <TableCell className="text-sm text-gray-700">
                  {row.city && <div>{row.city}</div>}
                  <div className="text-gray-500">{row.region}</div>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <span className="inline-flex items-center gap-1">
                    <Euro className="h-4 w-4 text-gray-500" aria-hidden="true" />
                    {formatEuro(row.price)}
                  </span>
                </TableCell>
                <TableCell><PropertyStatusBadge status={row.status} /></TableCell>
                <TableCell className="text-sm">
                  {row.sourceUrl ? (
                    <a href={row.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#2b5a2b] hover:underline">
                      {row.immoId ? `Immobiliare ${row.immoId}` : 'Inzerát'}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : <span className="text-gray-500">bez zdroje</span>}
                </TableCell>
                <TableCell className="text-sm">
                  <SourceState row={row} />
                  <div className="text-gray-500">{lastSourceCheck(row) ? formatDate(lastSourceCheck(row)) : '-'}</div>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <Button variant="ghost" size="sm" onClick={() => openHistory(row)} aria-label={`Historie stavů ${row.title}`}>
                    <History className="h-4 w-4" />
                  </Button>
                  <Link href="/admin/content" aria-label={`Upravit ${row.title} v editoru obsahu`}>
                    <Button variant="ghost" size="sm"><Pencil className="h-4 w-4" /></Button>
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={Boolean(bulkTarget)} onOpenChange={(open) => { if (!open && !bulkBusy) setBulkTarget(null) }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {bulkTarget === 'available' ? 'Vrátit do nabídky' : `Označit jako ${PROPERTY_STATUS_LABELS[bulkTarget] || ''}`}
            </DialogTitle>
            <DialogDescription className="text-base">
              Změní se {bulkChanges.length} domů.{bulkSkipped ? ` ${bulkSkipped} vybraných už ten stav má nebo jde o koncept a zůstane beze změny.` : ''}
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-64 space-y-1 overflow-y-auto rounded-lg border bg-gray-50 p-3 text-base">
            {bulkChanges.map((row) => (
              <li key={row.slug} className="flex items-center justify-between gap-2">
                <span className="truncate">{row.title}</span>
                <span className="shrink-0 text-sm text-gray-600">{PROPERTY_STATUS_LABELS[row.status]}</span>
              </li>
            ))}
            {bulkChanges.length === 0 && <li className="text-gray-600">Není co měnit.</li>}
          </ul>
          <div className="space-y-1">
            <label htmlFor="bulk-reason" className="text-sm text-gray-700">Důvod (volitelný, uloží se do historie)</label>
            <Input id="bulk-reason" value={bulkReason} onChange={(event) => setBulkReason(event.target.value)} className="text-base" />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setBulkTarget(null)} disabled={bulkBusy}>Zrušit</Button>
            <Button onClick={runBulk} disabled={bulkBusy || bulkChanges.length === 0}>
              {bulkBusy ? 'Ukládám…' : 'Potvrdit změnu'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(historyRow)} onOpenChange={(open) => { if (!open) setHistoryRow(null) }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Historie stavů</DialogTitle>
            <DialogDescription className="text-base">{historyRow?.title}</DialogDescription>
          </DialogHeader>
          {history.warning && <Notice tone="warning">{history.warning}</Notice>}
          {history.loading ? (
            <p className="text-gray-600">Načítám…</p>
          ) : history.events.length === 0 ? (
            <p className="text-gray-600">Zatím žádná zaznamenaná změna.</p>
          ) : (
            <ul className="max-h-80 space-y-3 overflow-y-auto">
              {history.events.map((event) => (
                <li key={event.id} className="rounded-lg border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {event.from_status && <PropertyStatusBadge status={event.from_status} />}
                    <span className="text-gray-500">na</span>
                    <PropertyStatusBadge status={event.to_status} />
                  </div>
                  <p className="mt-1 text-sm text-gray-700">
                    {formatDateTime(event.created_at)}, {STATUS_SOURCE_LABELS[event.source] || event.source}
                    {event.actor ? `, ${event.actor}` : ''}
                  </p>
                  {event.reason && <p className="mt-1 text-base text-gray-900">{event.reason}</p>}
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
