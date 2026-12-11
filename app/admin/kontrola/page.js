'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ExternalLink, RefreshCw, Undo2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { IMPORT_STATUS_LABELS, MAX_PAYLOAD_BYTES, STALE_IMPORT_HOURS } from '@/lib/availabilityImport.mjs'
import {
  Notice,
  PropertyStatusBadge,
  fetchJson,
  formatDate,
  formatDateTime
} from '@/components/admin/AdminStatus'

const IMPORT_STATUS_CLASSES = {
  ok: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  suspicious: 'border-red-300 bg-red-50 text-red-800',
  applied: 'border-sky-200 bg-sky-50 text-sky-800',
  rejected: 'border-gray-200 bg-gray-100 text-gray-700'
}

function ImportStatusBadge({ status }) {
  return (
    <Badge variant="outline" className={`text-sm font-medium ${IMPORT_STATUS_CLASSES[status] || ''}`}>
      {IMPORT_STATUS_LABELS[status] || status}
    </Badge>
  )
}

function immobiliareUrl(immoId) {
  return immoId ? `https://www.immobiliare.it/annunci/${immoId}/` : null
}

function describeUpload(result) {
  if (result.status === 'rejected') return { tone: 'error', text: `Import odmítnut: ${result.reason}` }
  if (result.status === 'suspicious') {
    return { tone: 'warning', text: `Import je podezřelý: ${result.reason} Zkontrolujte seznam níže a případně použijte Přesto označit.` }
  }
  const parts = [`Import přijat. Označeno jako prodané: ${result.marked?.length || 0}.`]
  if (result.held?.length) parts.push(`Ručně vrácené a zatím chráněné: ${result.held.length}.`)
  if (result.unmatched?.length) parts.push(`ID bez domu na webu: ${result.unmatched.length}.`)
  if (result.warning) parts.push(result.warning)
  return { tone: result.warning ? 'warning' : 'success', text: parts.join(' ') }
}

export default function AvailabilityCheckPage() {
  const [overview, setOverview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [feedback, setFeedback] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [forceOpen, setForceOpen] = useState(false)
  const [forcing, setForcing] = useState(false)
  const [reverting, setReverting] = useState(null)
  const fileInput = useRef(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setOverview(await fetchJson('/api/admin/availability'))
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const uploadFile = async (file) => {
    if (!file) return
    setFeedback(null)
    if (file.size > MAX_PAYLOAD_BYTES) {
      setFeedback({ tone: 'error', text: 'Soubor je větší než 1 MB.' })
      return
    }
    setUploading(true)
    try {
      const content = await file.text()
      const result = await fetchJson('/api/admin/availability', {
        method: 'POST',
        body: JSON.stringify({ action: 'upload', content })
      })
      setFeedback(describeUpload(result))
      await load()
    } catch (uploadError) {
      setFeedback({ tone: 'error', text: uploadError.message })
    } finally {
      setUploading(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const forceApply = async () => {
    if (!overview?.suspicious) return
    setForcing(true)
    setFeedback(null)
    try {
      const result = await fetchJson('/api/admin/availability', {
        method: 'POST',
        body: JSON.stringify({ action: 'force', importId: overview.suspicious.id })
      })
      setFeedback({
        tone: result.warning ? 'warning' : 'success',
        text: `Označeno jako prodané: ${result.marked?.length || 0} domů.${result.warning ? ` ${result.warning}` : ''}`
      })
      setForceOpen(false)
      await load()
    } catch (forceError) {
      setFeedback({ tone: 'error', text: forceError.message })
      setForceOpen(false)
    } finally {
      setForcing(false)
    }
  }

  const revert = async (slug, title) => {
    setReverting(slug)
    setFeedback(null)
    try {
      const result = await fetchJson('/api/admin/availability', {
        method: 'POST',
        body: JSON.stringify({ action: 'revert', slug })
      })
      setFeedback({
        tone: result.warning ? 'warning' : 'success',
        text: result.changed?.length
          ? `${title} je zpět v nabídce. Kontrola ho znovu neoznačí, dokud se inzerát neobjeví jako živý.${result.warning ? ` ${result.warning}` : ''}`
          : `${title} už v nabídce je.`
      })
      await load()
    } catch (revertError) {
      setFeedback({ tone: 'error', text: revertError.message })
    } finally {
      setReverting(null)
    }
  }

  const last = overview?.lastAccepted
  const suspicious = overview?.suspicious
  const suspiciousList = Array.isArray(suspicious?.to_mark) ? suspicious.to_mark : []

  return (
    <div className="space-y-6 text-base">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Kontrola dostupnosti</h1>
          <p className="mt-1 max-w-3xl text-gray-600">
            Kontrola inzerátů na Immobiliare posílá report sama. Domy, u kterých kontrola potvrdí zmizení inzerátu, se automaticky označí jako prodané. Omylem označený dům vrátíte do nabídky jedním kliknutím.
          </p>
        </div>
        <Button variant="outline" onClick={() => { setLoading(true); load() }}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Obnovit
        </Button>
      </div>

      {error && <Notice tone="error">{error}</Notice>}
      {overview?.warning && <Notice tone="warning">{overview.warning}</Notice>}
      {feedback && <Notice tone={feedback.tone}>{feedback.text}</Notice>}

      {suspicious && (
        <section className="space-y-3 rounded-xl border-2 border-red-300 bg-red-50 p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-1 h-6 w-6 shrink-0 text-red-700" />
            <div>
              <h2 className="text-xl font-semibold text-red-900">Podezřelý import, nic se neoznačilo</h2>
              <p className="mt-1 text-red-900">{suspicious.status_reason}</p>
              <p className="mt-1 text-red-900">
                Přijato {formatDateTime(suspicious.received_at)}. Pokud seznam sedí (například první import se známými zmizelými domy), použijte Přesto označit.
              </p>
            </div>
          </div>
          <Button variant="destructive" onClick={() => setForceOpen(true)}>
            Přesto označit ({suspiciousList.length})
          </Button>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="space-y-3 rounded-xl border bg-white p-5">
          <h2 className="text-xl font-semibold text-gray-900">Poslední import</h2>
          {loading ? (
            <p className="text-gray-600">Načítám…</p>
          ) : !last ? (
            <Notice tone="warning">Zatím nepřišel žádný import. Nahrajte report ručně nebo zapněte odesílání z kontroly.</Notice>
          ) : (
            <>
              {overview.stale && (
                <Notice tone="error">
                  Poslední import je starší než {STALE_IMPORT_HOURS} hodin. Zkontrolujte, jestli počítač s kontrolou běží.
                </Notice>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <ImportStatusBadge status={last.status} />
                <span className="text-gray-700">
                  přijato {formatDateTime(last.received_at)}, {last.origin === 'push' ? 'automaticky z kontroly' : `nahráno ručně${last.uploaded_by ? ` (${last.uploaded_by})` : ''}`}
                </span>
              </div>
              <p className="text-sm text-gray-600">Report vytvořen {formatDateTime(last.reported_at)}</p>
              {last.summary_cs && <p className="text-gray-900">{last.summary_cs}</p>}
              {Array.isArray(last.problems) && last.problems.length > 0 && (
                <Notice tone="warning">
                  <p className="font-medium">Kontrola hlásí problém:</p>
                  <ul className="mt-1 list-disc pl-5">
                    {last.problems.map((problem) => <li key={problem}>{problem}</li>)}
                  </ul>
                </Notice>
              )}
              {Array.isArray(last.unmatched_ids) && last.unmatched_ids.length > 0 && (
                <p className="text-sm text-gray-600">
                  Zmizelé inzeráty bez domu na webu: {last.unmatched_ids.join(', ')}
                </p>
              )}
            </>
          )}
        </section>

        <section className="space-y-3 rounded-xl border bg-white p-5">
          <h2 className="text-xl font-semibold text-gray-900">Nahrát report ručně</h2>
          <p className="text-gray-600">Záloha, když automatické odesílání neběží. Přijímá report-latest.json i state.json, nejvýš 1 MB.</p>
          <div
            onDragOver={(event) => { event.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault()
              setDragOver(false)
              uploadFile(event.dataTransfer.files?.[0])
            }}
            className={`flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-8 text-center transition-colors ${dragOver ? 'border-[#2b5a2b] bg-[#f4f8f3]' : 'border-gray-300 bg-gray-50'}`}
          >
            <Upload className="h-8 w-8 text-gray-500" />
            <p className="text-gray-700">Přetáhněte soubor sem</p>
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              className="hidden"
              id="availability-file"
              onChange={(event) => uploadFile(event.target.files?.[0])}
            />
            <Button variant="outline" onClick={() => fileInput.current?.click()} disabled={uploading}>
              {uploading ? 'Nahrávám…' : 'Vybrat soubor'}
            </Button>
          </div>
        </section>
      </div>

      {overview?.backLive?.length > 0 && (
        <section className="space-y-3 rounded-xl border bg-white p-5">
          <h2 className="text-xl font-semibold text-gray-900">Inzerát je zpět na portálu</h2>
          <p className="text-gray-600">Stav domu se automaticky nemění. Pokud je dům znovu k mání, vraťte ho do nabídky.</p>
          <ul className="divide-y">
            {overview.backLive.map((row) => (
              <li key={row.immo_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-gray-900">{row.property?.title || row.name || `Inzerát ${row.immo_id}`}</p>
                  <p className="text-sm text-gray-600">Zpět od {formatDate(row.back_live_at)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {row.property && <PropertyStatusBadge status={row.property.status} />}
                  <a href={immobiliareUrl(row.immo_id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#2b5a2b] hover:underline">
                    Inzerát <ExternalLink className="h-4 w-4" />
                  </a>
                  {row.property && row.property.status !== 'available' && (
                    <Button size="sm" variant="outline" onClick={() => revert(row.property.slug, row.property.title)} disabled={reverting === row.property.slug}>
                      <Undo2 className="mr-1 h-4 w-4" />
                      Vrátit do nabídky
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3 rounded-xl border bg-white p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-semibold text-gray-900">Automaticky označené jako prodané</h2>
          {overview && <p className="text-gray-600">Za posledních 7 dní: {overview.autoMarkedLast7Days}</p>}
        </div>
        {!overview?.autoMarked?.length ? (
          <p className="text-gray-600">Zatím žádný dům.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-sm">Dům</TableHead>
                <TableHead className="text-sm">Označeno</TableHead>
                <TableHead className="text-sm">Důvod</TableHead>
                <TableHead className="text-sm">Odkazy</TableHead>
                <TableHead className="text-sm">Stav teď</TableHead>
                <TableHead className="text-sm"><span className="sr-only">Akce</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {overview.autoMarked.map((event) => {
                const property = event.property
                const title = property?.title || event.property_slug
                return (
                  <TableRow key={event.id}>
                    <TableCell className="font-medium text-gray-900">{title}</TableCell>
                    <TableCell className="whitespace-nowrap">{formatDate(event.created_at)}</TableCell>
                    <TableCell className="text-sm text-gray-700">{event.reason}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      <div className="flex flex-col gap-1">
                        {(property?.sourceUrl || event.immo_id) && (
                          <a href={property?.sourceUrl || immobiliareUrl(event.immo_id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#2b5a2b] hover:underline">
                            Inzerát <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <Link href={`/properties/${encodeURIComponent(event.property_slug)}`} target="_blank" className="inline-flex items-center gap-1 text-[#2b5a2b] hover:underline">
                          Na webu <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </TableCell>
                    <TableCell>{property ? <PropertyStatusBadge status={property.status} /> : '-'}</TableCell>
                    <TableCell>
                      {property?.status === 'sold' && (
                        <Button size="sm" variant="outline" onClick={() => revert(property.slug, title)} disabled={reverting === property.slug}>
                          <Undo2 className="mr-1 h-4 w-4" />
                          {reverting === property.slug ? 'Vracím…' : 'Vrátit do nabídky'}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </section>

      {overview?.imports?.length > 0 && (
        <section className="space-y-3 rounded-xl border bg-white p-5">
          <h2 className="text-xl font-semibold text-gray-900">Přijaté importy</h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-sm">Přijato</TableHead>
                <TableHead className="text-sm">Odkud</TableHead>
                <TableHead className="text-sm">Výsledek</TableHead>
                <TableHead className="text-sm">Označeno</TableHead>
                <TableHead className="text-sm">Poznámka</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {overview.imports.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="whitespace-nowrap">{formatDateTime(row.received_at)}</TableCell>
                  <TableCell>{row.origin === 'push' ? 'Automaticky' : 'Ručně'}</TableCell>
                  <TableCell><ImportStatusBadge status={row.status} /></TableCell>
                  <TableCell>{row.marked_count}</TableCell>
                  <TableCell className="text-sm text-gray-700">
                    {row.status_reason || (row.applied_by ? `Přesto označil ${row.applied_by}` : '')}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      )}

      <Dialog open={forceOpen} onOpenChange={(open) => { if (!forcing) setForceOpen(open) }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Přesto označit jako prodané?</DialogTitle>
            <DialogDescription className="text-base">
              Tyto domy se označí jako prodané. Domy, které mezitím změnily stav nebo byly ručně vráceny do nabídky, se přeskočí.
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-72 space-y-1 overflow-y-auto rounded-lg border bg-gray-50 p-3">
            {suspiciousList.map((entry) => (
              <li key={`${entry.slug}-${entry.immoId}`} className="flex items-center justify-between gap-2">
                <span className="truncate">{entry.title || entry.slug}</span>
                <a href={immobiliareUrl(entry.immoId)} target="_blank" rel="noreferrer" className="shrink-0 text-sm text-[#2b5a2b] hover:underline">
                  {entry.immoId}
                </a>
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setForceOpen(false)} disabled={forcing}>Zrušit</Button>
            <Button variant="destructive" onClick={forceApply} disabled={forcing || suspiciousList.length === 0}>
              {forcing ? 'Označuji…' : `Označit ${suspiciousList.length} domů`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
