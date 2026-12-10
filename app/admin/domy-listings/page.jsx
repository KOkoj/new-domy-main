'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const REGIONS = [
  'Abruzzo', 'Basilicata', 'Calabria', 'Campania', 'Emilia-Romagna',
  'Friuli-Venezia Giulia', 'Lazio', 'Liguria', 'Lombardia', 'Marche',
  'Molise', 'Piemonte', 'Puglia', 'Sardegna', 'Sicilia', 'Toscana',
  'Trentino-Alto Adige', 'Umbria', "Valle d'Aosta", 'Veneto'
]

export default function DomyListingsPage() {
  const [dashboard, setDashboard] = useState(null)
  const [regions, setRegions] = useState(REGIONS)
  const [preferences, setPreferences] = useState({})
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function load() {
    const response = await fetch('/api/admin/domy-listings', { cache: 'no-store' })
    const body = await response.json()
    if (!response.ok) throw new Error(body.error || 'Impossibile caricare DOMY')
    setDashboard(body)
    setRegions(body.config.regions)
    setPreferences(body.config.region_preferences || {})
  }

  useEffect(() => { load().catch((error) => setMessage(error.message)) }, [])

  async function submit(method, body) {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/domy-listings', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Operazione non riuscita')
      await load()
      setMessage(method === 'POST' ? `Ricerca completata: ${result.candidates_created || 0} nuovi candidati.` : 'Modifica salvata.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  const latest = dashboard?.runs?.[0]
  const pending = dashboard?.candidates?.filter((item) => item.review_status === 'pending') || []
  const defaultPrice = dashboard?.config?.max_price_eur || 160000
  const updatePreference = (region, field, value) => setPreferences((current) => ({
    ...current,
    [region]: { max_price_eur: defaultPrice, requirements_it: '', ...current[region], [field]: value }
  }))

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <header>
        <h1 className="text-3xl font-semibold text-slate-900">DOMY · Ricerca immobili</h1>
        <p className="mt-2 text-sm text-slate-600">Ricerca giornaliera. I risultati restano privati finché un amministratore completa e salva la scheda nell’editor.</p>
      </header>

      {message && <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{message}</div>}

      <section className="rounded-xl border bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold">Stato</h2>
        <div className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
          <p>Motore di ricerca: <strong>{dashboard?.configured ? 'configurato' : 'chiave mancante'}</strong></p>
          <p>Ultima esecuzione: <strong>{latest ? new Date(latest.started_at).toLocaleString('it-IT') : 'mai'}</strong></p>
          <p>Esito: <strong>{latest?.status || 'nessun dato'}</strong></p>
        </div>
        {latest && <p className="mt-2 text-sm text-slate-600">{latest.searches} ricerche · {latest.direct_results} link diretti · {latest.candidates_created} nuovi candidati</p>}
        {latest?.errors?.length > 0 && <p className="mt-2 text-sm text-red-700">{latest.errors.join(' · ')}</p>}
        <p className="mt-2 text-sm text-slate-600">Calendario fisso: ogni giorno alle 06:00 UTC (07:00 in inverno, 08:00 in estate in Italia). Obiettivo: un nuovo candidato per ogni regione selezionata.</p>
        {latest?.region_results && <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{Object.entries(latest.region_results).map(([region, result]) => <p key={region} className="rounded-md border p-2 text-sm"><strong>{region}:</strong> {result.status === 'candidate' ? `1 candidato (${result.source_state === 'active' ? 'fonte raggiungibile' : 'fonte da verificare'})` : result.status === 'search_error' ? 'ricerca non riuscita' : 'nessun immobile idoneo trovato'}</p>)}</div>}
        <Button className="mt-4" disabled={busy || !dashboard?.configured} onClick={() => submit('POST', { action: 'search' })}>Cerca adesso</Button>
      </section>

      <section className="rounded-xl border bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold">Criteri</h2>
        <p className="mt-1 text-sm text-slate-600">Scegli le regioni e indica per ciascuna budget e caratteristiche. I risultati richiedono la verifica dell’amministratore.</p>
        <div className="mt-3 flex flex-wrap gap-4">
          {REGIONS.map((region) => <label key={region} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={regions.includes(region)} onChange={() => setRegions((current) => current.includes(region) ? current.filter((value) => value !== region) : [...current, region])} />{region}</label>)}
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {regions.map((region) => <div key={region} className="rounded-lg border p-3">
            <h3 className="font-medium">{region}</h3>
            <label className="mt-2 block text-sm">Budget massimo (€)<Input className="mt-1 w-44" type="number" min="10000" max="1000000" value={preferences[region]?.max_price_eur ?? defaultPrice} onChange={(event) => updatePreference(region, 'max_price_eur', event.target.value)} /></label>
            <label className="mt-2 block text-sm">Caratteristiche richieste<textarea className="mt-1 min-h-20 w-full rounded-md border p-2 text-sm" maxLength={500} placeholder="Es. casa indipendente, 2 camere, giardino, da ristrutturare" value={preferences[region]?.requirements_it ?? ''} onChange={(event) => updatePreference(region, 'requirements_it', event.target.value)} /></label>
          </div>)}
        </div>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <Button variant="outline" disabled={busy || !regions.length} onClick={() => submit('PATCH', { action: 'settings', regions, region_preferences: Object.fromEntries([...new Set([...Object.keys(preferences), ...regions])].map((region) => [region, { max_price_eur: Number(preferences[region]?.max_price_eur ?? defaultPrice), requirements_it: preferences[region]?.requirements_it ?? '' }])) })}>Salva criteri</Button>
          <Button variant="outline" disabled={busy} onClick={() => submit('PATCH', { action: 'settings', enabled: !dashboard?.config.enabled })}>{dashboard?.config.enabled ? 'Sospendi ricerca' : 'Attiva ricerca'}</Button>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Da esaminare ({pending.length})</h2>
        {!pending.length && <p className="text-sm text-slate-600">Nessun candidato in attesa. Lo stato dell’ultima ricerca è riportato sopra.</p>}
        {pending.map((item) => <article key={item.id} className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Ricerca {item.region} · {item.source_state === 'active' ? 'fonte raggiungibile' : 'fonte da verificare'}</p>
              <h3 className="mt-1 font-semibold text-slate-900">{item.title_it || 'Titolo da verificare'}</h3>
              <p className="mt-1 text-sm text-slate-700">{item.price_eur ? `${new Intl.NumberFormat('it-IT').format(item.price_eur)} €` : 'Prezzo da verificare'} · Regione da confermare</p>
              <p className="mt-2 line-clamp-3 text-sm text-slate-600">{item.source_excerpt || 'Nessun estratto disponibile.'}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a className="rounded-md border px-3 py-2 text-sm" href={item.source_url} target="_blank" rel="noopener noreferrer">Apri annuncio originale</a>
              <Link className="rounded-md bg-slate-900 px-3 py-2 text-sm text-white" href={`/admin/content?domyCandidate=${encodeURIComponent(item.id)}`}>Prepara scheda</Link>
              <Button variant="outline" disabled={busy} onClick={() => submit('PATCH', { action: 'reject', id: item.id })}>Scarta</Button>
            </div>
          </div>
        </article>)}
      </section>
    </main>
  )
}
