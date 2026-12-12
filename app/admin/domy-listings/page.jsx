'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import TaskQueue from './TaskQueue'

export default function DomyListingsPage() {
  const [candidates, setCandidates] = useState([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function load() {
    const response = await fetch('/api/admin/domy-listings', { cache: 'no-store' })
    const body = await response.json()
    if (!response.ok) throw new Error(body.error || 'Impossibile caricare i candidati DOMY')
    setCandidates(body.candidates || [])
  }

  useEffect(() => {
    load().catch((error) => setMessage(error.message))
    const timer = setInterval(() => load().catch(() => {}), 30000)
    return () => clearInterval(timer)
  }, [])

  async function reject(id) {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/domy-listings', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reject', id })
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Impossibile scartare il candidato')
      await load()
      setMessage('Candidato scartato.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  const pending = candidates.filter((item) => item.review_status === 'pending')

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <header>
        <h1 className="text-3xl font-semibold text-slate-900">DOMY · Assistente immobili</h1>
        <p className="mt-2 text-sm text-slate-600">Assegna un compito, esamina i candidati e pubblica soltanto le schede verificate.</p>
      </header>

      <TaskQueue />
      {message && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{message}</p>}

      <section className="space-y-3" aria-labelledby="domy-candidates-heading">
        <div className="flex items-center justify-between gap-3">
          <h2 id="domy-candidates-heading" className="text-lg font-semibold">Candidati da esaminare ({pending.length})</h2>
          <Button variant="outline" disabled={busy} onClick={() => load().catch((error) => setMessage(error.message))}>Aggiorna</Button>
        </div>
        {!pending.length && <p className="text-sm text-slate-600">Nessun candidato in attesa.</p>}
        {pending.map((item) => <article key={item.id} className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.region} · fonte da verificare</p>
          <h3 className="mt-1 font-semibold text-slate-900">{item.title_it || 'Titolo da verificare'}</h3>
          <p className="mt-1 text-sm text-slate-700">{item.price_eur ? `${new Intl.NumberFormat('it-IT').format(item.price_eur)} €` : 'Prezzo da verificare'}</p>
          <p className="mt-2 line-clamp-3 text-sm text-slate-600">{item.source_excerpt || 'Nessun estratto disponibile.'}</p>
          {!item.source_permission_url && <p className="mt-2 text-sm text-amber-800">Permesso di riutilizzo non registrato: questo candidato non può essere pubblicato.</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <a className="rounded-md border px-3 py-2 text-sm" href={item.source_url} target="_blank" rel="noopener noreferrer">Apri annuncio originale</a>
            {item.source_permission_url && <a className="rounded-md border px-3 py-2 text-sm" href={item.source_permission_url} target="_blank" rel="noopener noreferrer">Prova dei permessi</a>}
            {item.source_permission_url && <Link className="rounded-md bg-slate-900 px-3 py-2 text-sm text-white" href={`/admin/content?domyCandidate=${encodeURIComponent(item.id)}`}>Prepara scheda</Link>}
            <Button variant="outline" disabled={busy} onClick={() => reject(item.id)}>Scarta</Button>
          </div>
        </article>)}
      </section>
    </main>
  )
}
