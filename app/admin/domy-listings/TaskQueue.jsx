'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'

const STATUS = {
  queued: 'In attesa del computer',
  running: 'In lavorazione',
  completed: 'Completato',
  partial: 'Completato parzialmente',
  failed: 'Non riuscito'
}

export default function TaskQueue() {
  const [data, setData] = useState(null)
  const [prompt, setPrompt] = useState('')
  const [target, setTarget] = useState(20)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [sourceDomain, setSourceDomain] = useState('')
  const [sourceEvidence, setSourceEvidence] = useState('')
  const [sourceNote, setSourceNote] = useState('')
  const [confirmText, setConfirmText] = useState(false)
  const [confirmPhotos, setConfirmPhotos] = useState(false)
  const [dailyDraft, setDailyDraft] = useState(null)

  async function load() {
    const response = await fetch('/api/admin/domy-tasks', { cache: 'no-store' })
    const body = await response.json()
    if (!response.ok) throw new Error(body.error || 'Impossibile caricare i compiti')
    setData(body)
    setDailyDraft((current) => current ?? body.daily)
  }

  useEffect(() => {
    load().catch((error) => setMessage(error.message))
    const timer = setInterval(() => load().catch(() => {}), 30000)
    return () => clearInterval(timer)
  }, [])

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/domy-tasks', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, target_count: Number(target) })
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Impossibile assegnare il compito')
      setPrompt('')
      await load()
      setMessage('Compito inserito nella coda privata.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  async function addSource(event) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/domy-tasks', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'approve_source', domain: sourceDomain,
          permission_url: sourceEvidence, permission_note: sourceNote,
          confirm_text_rights: confirmText, confirm_photo_rights: confirmPhotos })
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Impossibile registrare la fonte')
      setSourceDomain('')
      setSourceEvidence('')
      setSourceNote('')
      setConfirmText(false)
      setConfirmPhotos(false)
      await load()
      setMessage('Fonte registrata.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  async function saveDaily(event) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/domy-tasks', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...dailyDraft, target_count: Number(dailyDraft.target_count), hour_local: Number(dailyDraft.hour_local) })
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Impossibile salvare il calendario')
      setDailyDraft(body.daily)
      await load()
      setMessage('Calendario giornaliero salvato.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  const approvedSources = data?.sources?.filter((source) => source.enabled && source.can_republish_text && source.can_republish_photos) || []

  return (
    <section className="space-y-4 rounded-xl border bg-white p-5 shadow-sm" aria-labelledby="domy-agent-heading">
      <div>
        <h2 id="domy-agent-heading" className="text-lg font-semibold">Compiti per il computer DOMY</h2>
        <p className="mt-1 text-sm text-slate-600">Primo compito disponibile: cercare immobili e proporre candidati privati. La pubblicazione passa dall’editor e dalla tua conferma.</p>
      </div>
      <div className="grid gap-2 text-sm sm:grid-cols-2">
        <p>Computer dedicato: <strong>{data?.workerConfigured ? 'collegamento configurato' : 'da collegare'}</strong></p>
        <p>Fonti con permessi di riutilizzo: <strong>{approvedSources.length}</strong></p>
      </div>
      {!approvedSources.length && <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Nessuna fonte approvata. Il computer attenderà una fonte con permessi espliciti per testi e fotografie.</p>}
      {approvedSources.length > 0 && <p className="text-xs text-slate-600">Fonti: {approvedSources.map((source) => source.domain).join(', ')}</p>}
      <details className="rounded-md border p-3 text-sm">
        <summary className="cursor-pointer font-medium">Registra una fonte autorizzata</summary>
        <p className="mt-2 text-slate-600">Serve una prova che DOMY possa ripubblicare annunci, descrizioni e fotografie sul proprio sito. I normali termini di portali immobiliari non concedono automaticamente questo permesso.</p>
        <form className="mt-3 space-y-3" onSubmit={addSource}>
          <label className="block">Dominio della fonte<input className="mt-1 block w-full rounded-md border px-3 py-2" value={sourceDomain} onChange={(event) => setSourceDomain(event.target.value)} placeholder="agenzia.example" required /></label>
          <label className="block">Link alla prova dei permessi<input className="mt-1 block w-full rounded-md border px-3 py-2" type="url" value={sourceEvidence} onChange={(event) => setSourceEvidence(event.target.value)} placeholder="https://..." required /></label>
          <label className="block">Ambito del permesso<textarea className="mt-1 block min-h-20 w-full rounded-md border p-2" value={sourceNote} onChange={(event) => setSourceNote(event.target.value)} minLength={20} maxLength={1000} required placeholder="Es. accordo con l'agenzia per ripubblicare annunci e foto sul sito DOMY" /></label>
          <label className="flex gap-2"><input type="checkbox" checked={confirmText} onChange={(event) => setConfirmText(event.target.checked)} required />Confermo il permesso esplicito per annunci e descrizioni.</label>
          <label className="flex gap-2"><input type="checkbox" checked={confirmPhotos} onChange={(event) => setConfirmPhotos(event.target.checked)} required />Confermo il permesso esplicito per le fotografie.</label>
          <Button type="submit" disabled={busy}>Registra fonte</Button>
        </form>
      </details>
      <form className="space-y-3" onSubmit={submit}>
        <label className="block text-sm font-medium" htmlFor="domy-agent-prompt">Cosa deve cercare?</label>
        <textarea id="domy-agent-prompt" className="min-h-24 w-full rounded-md border p-3 text-sm" value={prompt} onChange={(event) => setPrompt(event.target.value)} minLength={15} maxLength={2000} required placeholder="Es. Oggi trova immobili in Toscana fino a 250.000 €, con giardino e almeno due camere." />
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">Numero desiderato<input className="mt-1 block w-28 rounded-md border px-3 py-2" type="number" min="1" max="50" value={target} onChange={(event) => setTarget(event.target.value)} /></label>
          <Button type="submit" disabled={busy || !data || !approvedSources.length || !data.workerConfigured}>Assegna compito</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => load().catch((error) => setMessage(error.message))}>Aggiorna stato</Button>
        </div>
      </form>
      {dailyDraft && <details className="rounded-md border p-3 text-sm">
        <summary className="cursor-pointer font-medium">Compito ricorrente ogni giorno</summary>
        <p className="mt-2 text-slate-600">Il computer dedicato crea il compito una volta al giorno, dopo l’ora indicata nel fuso Europe/Budapest, quando è acceso e collegato.</p>
        <form className="mt-3 space-y-3" onSubmit={saveDaily}>
          <label className="block">Istruzione quotidiana<textarea className="mt-1 block min-h-20 w-full rounded-md border p-2" value={dailyDraft.prompt} onChange={(event) => setDailyDraft((current) => ({ ...current, prompt: event.target.value }))} minLength={15} maxLength={2000} required /></label>
          <div className="flex flex-wrap gap-3">
            <label>Numero desiderato<input className="mt-1 block w-28 rounded-md border px-3 py-2" type="number" min="1" max="50" value={dailyDraft.target_count} onChange={(event) => setDailyDraft((current) => ({ ...current, target_count: event.target.value }))} /></label>
            <label>Ora locale (0–23)<input className="mt-1 block w-28 rounded-md border px-3 py-2" type="number" min="0" max="23" value={dailyDraft.hour_local} onChange={(event) => setDailyDraft((current) => ({ ...current, hour_local: event.target.value }))} /></label>
          </div>
          <label className="flex gap-2"><input type="checkbox" checked={dailyDraft.enabled} onChange={(event) => setDailyDraft((current) => ({ ...current, enabled: event.target.checked }))} />Attiva il compito quotidiano</label>
          <Button type="submit" disabled={busy}>Salva calendario</Button>
        </form>
      </details>}
      {message && <p role="status" className="text-sm text-slate-700">{message}</p>}
      <div className="space-y-2">
        <h3 className="font-medium">Ultimi compiti</h3>
        {!data?.tasks?.length && <p className="text-sm text-slate-600">Nessun compito assegnato.</p>}
        {data?.tasks?.map((task) => <article key={task.id} className="rounded-md border p-3 text-sm">
          <p className="font-medium">{task.prompt}</p>
          <p className="mt-1 text-slate-600">{STATUS[task.status] || task.status} · obiettivo {task.target_count} · {new Date(task.created_at).toLocaleString('it-IT')}</p>
          {task.result?.candidates_created !== undefined && <p className="mt-1">{task.result.candidates_created} nuovi candidati privati. {task.result.errors?.length ? task.result.errors.join(' · ') : ''}</p>}
        </article>)}
      </div>
    </section>
  )
}
