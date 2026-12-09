'use client'

import { useEffect, useState } from 'react'

const REGIONS = ['Toscana', 'Lazio', 'Abruzzo', 'Campania', 'Puglia']

function field(value) { return String(value ?? '') }

export default function PropertyAgentPage() {
  const [settings, setSettings] = useState(null)
  const [properties, setProperties] = useState([])
  const [selected, setSelected] = useState(null)
  const [form, setForm] = useState({})
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [confirmed, setConfirmed] = useState(false)

  async function load() {
    const response = await fetch('/api/admin/property-agent', { cache: 'no-store' })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || 'Impossibile caricare le bozze')
    setSettings(data.settings)
    setProperties(data.properties)
    if (selected) {
      const current = data.properties.find((item) => item._id === selected._id)
      if (current) setSelected(current)
    }
  }

  useEffect(() => { load().catch((error) => setMessage(error.message)) }, [])

  function choose(property) {
    setSelected(property)
    setConfirmed(false)
    setForm({
      titleIt: field(property.title?.it), titleCs: field(property.title?.cs),
      descriptionIt: field(property.description?.it), descriptionCs: field(property.description?.cs),
      price: field(property.price?.amount), city: field(property.location?.city?.name?.it), address: field(property.location?.address?.it),
      images: [...(property.images || [])]
    })
  }

  async function send(action, extra = {}) {
    setBusy(true); setMessage('')
    try {
      const response = await fetch('/api/admin/property-agent', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id: selected?._id, property: form, confirmed, settings, ...extra })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Operazione non riuscita')
      if (data.settings) setSettings(data.settings)
      await load()
      if (data.property) choose(data.property)
      setMessage(action === 'run' ? `Ricerca completata: ${data.created} nuove bozze, ${data.skipped} ignorate${data.errors?.length ? `. Errori: ${data.errors.join('; ')}` : ''}` : 'Salvato')
    } catch (error) { setMessage(error.message) }
    finally { setBusy(false) }
  }

  async function upload(file) {
    if (!file || !selected) return
    setBusy(true); setMessage('')
    try {
      const body = new FormData()
      body.append('id', selected._id)
      body.append('file', file)
      const response = await fetch('/api/admin/property-agent/upload', { method: 'POST', body })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Caricamento non riuscito')
      setForm((current) => ({ ...current, images: [...(current.images || []), data.url] }))
      setMessage('Foto caricata. Salva la bozza per conservarla nella galleria.')
    } catch (error) { setMessage(error.message) }
    finally { setBusy(false) }
  }

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }))
  const drafts = properties.filter((item) => item.status === 'draft')
  const approved = properties.filter((item) => item.reviewState === 'approved')

  return <main className="mx-auto max-w-7xl p-4 md:p-8 text-slate-900">
    <h1 className="text-3xl font-semibold">Agente DOMY · immobili</h1>
    <p className="mt-2 text-sm text-slate-600">Ricerca quotidiana. Ogni risultato resta privato finché un amministratore non controlla testo, prezzo, indirizzo e foto e lo pubblica.</p>
    {message && <div role="status" className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm">{message}</div>}

    {settings && <section className="mt-6 rounded-xl border bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold">Criteri della ricerca quotidiana</h2>
      <div className="mt-3 flex flex-wrap gap-4">
        {REGIONS.map((region) => <label key={region} className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={settings.regions.includes(region)} onChange={(event) =>
            setSettings({ ...settings, regions: event.target.checked ? [...settings.regions, region] : settings.regions.filter((item) => item !== region) })} />{region}
        </label>)}
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <label className="text-sm">Prezzo massimo (€)<input className="mt-1 block w-36 rounded border p-2" type="number" min="10000" max="2000000" value={settings.maxPrice} onChange={(event) => setSettings({ ...settings, maxPrice: Number(event.target.value) })} /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.enabled} onChange={(event) => setSettings({ ...settings, enabled: event.target.checked })} />Ricerca quotidiana attiva</label>
        <button disabled={busy} onClick={() => send('settings')} className="rounded bg-slate-800 px-4 py-2 text-sm text-white disabled:opacity-50">Salva criteri</button>
        <button disabled={busy} onClick={() => send('run')} className="rounded bg-blue-700 px-4 py-2 text-sm text-white disabled:opacity-50">Cerca adesso</button>
      </div>
    </section>}

    <div className="mt-6 grid gap-5 lg:grid-cols-[320px_1fr]">
      <section className="rounded-xl border bg-white p-4 shadow-sm">
        <h2 className="font-semibold">Bozze da rivedere ({drafts.length})</h2>
        <div className="mt-3 max-h-[75vh] space-y-2 overflow-auto">
          {drafts.map((item) => <button key={item._id} onClick={() => choose(item)} className={`w-full rounded-lg border p-3 text-left text-sm hover:bg-blue-50 ${selected?._id === item._id ? 'border-blue-600 bg-blue-50' : ''}`}>
            <span className="block font-medium">{item.title?.it || item.title?.cs || item._id}</span>
            <span className="mt-1 block text-slate-500">{item.location?.city?.name?.it} · {Number(item.price?.amount || 0).toLocaleString('it-IT')} € · {(item.images || []).length} foto</span>
          </button>)}
          {!drafts.length && <p className="text-sm text-slate-500">Nessuna bozza in attesa.</p>}
        </div>
        <h3 className="mt-6 border-t pt-4 text-sm font-semibold">Pubblicati dall’agente ({approved.length})</h3>
        <div className="mt-2 space-y-2">
          {approved.slice(0, 20).map((item) => <a key={item._id} href={`/properties/${item.slug?.current || item._id}`} target="_blank" rel="noopener noreferrer" className="block text-sm text-blue-700 underline">{item.title?.it || item._id}</a>)}
        </div>
      </section>

      <section className="rounded-xl border bg-white p-5 shadow-sm">
        {!selected ? <p className="text-sm text-slate-500">Seleziona una bozza per la revisione.</p> : <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">Revisione annuncio</h2>
            <span className="rounded bg-amber-100 px-2 py-1 text-xs text-amber-900">{selected.sourceVerification === 'live-page' ? 'Pagina originale letta' : 'Solo indice di ricerca: verifica manuale necessaria'}</span>
          </div>
          <a href={selected.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-2 block break-all text-sm text-blue-700 underline">Apri annuncio originale ↗</a>
          <p className="mt-2 text-xs text-slate-500">Controlla che l’annuncio sia ancora disponibile e che ogni dato corrisponda alla fonte. Testo e immagini possono essere incompleti se il portale limita l’accesso automatico.</p>
          {selected.sourceExcerpt && <details className="mt-3 rounded border bg-slate-50 p-3 text-sm">
            <summary className="cursor-pointer font-medium">Testo trovato alla fonte</summary>
            <p className="mt-2 whitespace-pre-wrap text-slate-700">{selected.sourceExcerpt}</p>
          </details>}
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {[['titleIt', 'Titolo italiano'], ['titleCs', 'Titolo ceco'], ['price', 'Prezzo (€)'], ['city', 'Comune'], ['address', 'Indirizzo per la mappa']].map(([key, label]) =>
              <label key={key} className="text-sm">{label}<input className="mt-1 w-full rounded border p-2" type={key === 'price' ? 'number' : 'text'} value={form[key] || ''} onChange={(event) => update(key, event.target.value)} /></label>)}
            {[['descriptionIt', 'Descrizione italiana'], ['descriptionCs', 'Descrizione ceca']].map(([key, label]) =>
              <label key={key} className="text-sm md:col-span-2">{label}<textarea className="mt-1 h-40 w-full rounded border p-2" value={form[key] || ''} onChange={(event) => update(key, event.target.value)} /></label>)}
          </div>
          <div className="mt-5">
            <h3 className="font-medium">Fotografie ({form.images?.length || 0})</h3>
            <p className="text-xs text-slate-500">Usa solo fotografie dell’immobile. La prima sarà la copertina; carica foto nitide degli ambienti interni e dell’esterno.</p>
            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
              {(form.images || []).map((url, index) => <div key={url} className="rounded border p-2">
                <img src={url} alt={`Foto ${index + 1}`} className="h-28 w-full rounded object-cover" />
                <div className="mt-2 flex gap-2 text-xs">
                  <button disabled={index === 0} onClick={() => { const images = [...form.images]; [images[index - 1], images[index]] = [images[index], images[index - 1]]; update('images', images) }} className="text-blue-700 disabled:opacity-40">←</button>
                  <button onClick={() => update('images', form.images.filter((_, n) => n !== index))} className="text-red-700">Rimuovi</button>
                </div>
              </div>)}
            </div>
            <label className="mt-3 inline-block cursor-pointer rounded border px-3 py-2 text-sm">Aggiungi fotografia<input type="file" accept="image/*" className="sr-only" onChange={(event) => { upload(event.target.files?.[0]); event.target.value = '' }} /></label>
          </div>
          <label className="mt-6 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />Ho verificato l’annuncio originale, il prezzo, l’indirizzo, la traduzione e i diritti d’uso delle fotografie.</label>
          <div className="mt-4 flex flex-wrap gap-2">
            <button disabled={busy || selected.status !== 'draft'} onClick={() => send('save')} className="rounded border px-4 py-2 text-sm disabled:opacity-50">Salva bozza</button>
            <button disabled={busy || !confirmed || selected.status !== 'draft'} onClick={() => send('publish')} className="rounded bg-green-700 px-4 py-2 text-sm text-white disabled:opacity-50">Conferma e pubblica</button>
            <button disabled={busy || selected.status !== 'draft'} onClick={() => send('reject')} className="rounded border border-red-300 px-4 py-2 text-sm text-red-700 disabled:opacity-50">Scarta</button>
          </div>
        </>}
      </section>
    </div>
  </main>
}
