'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Home,
  Inbox,
  Mail,
  Phone,
  RefreshCw,
  Search,
  Send,
  StickyNote,
  Archive
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  INQUIRY_STATUSES,
  INQUIRY_STATUS_LABELS,
  INQUIRY_TYPE_LABELS,
  countInquiriesByStatus,
  filterInquiriesByTab,
  formatPreferredCall,
  inquiryPreview
} from '@/lib/inquiryStatus.mjs'
import { TEAM_CONTACTS } from '@/lib/contactDetails'
import { foldText } from '@/lib/clientMessages'
import {
  InquiryStatusBadge,
  Notice,
  PropertyStatusBadge,
  fetchJson,
  formatDateTime,
  formatRelative
} from '@/components/admin/AdminStatus'

const TAB_LABELS = {
  new: 'Nové',
  replied: 'Odpovězeno',
  scheduled: 'Domluveno',
  closed: 'Uzavřeno',
  all: 'Vše',
  spam: 'Spam'
}

const LUCIE = TEAM_CONTACTS[0]


function inquiryCreatedAt(inquiry) {
  return inquiry?.createdAt || inquiry?.created_at || null
}

function propertyLabel(inquiry) {
  return inquiry?.property?.title || inquiry?.propertyTitle || null
}

function ThreadItem({ item }) {
  const base = 'rounded-lg border px-4 py-3'
  if (item.direction === 'event') {
    return (
      <div className="flex items-start gap-3 rounded-lg bg-gray-50 px-4 py-2 text-sm text-gray-700">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" />
        <div className="min-w-0 flex-1">
          <span className="whitespace-pre-wrap break-words">{item.body_text}</span>
          <span className="ml-2 text-gray-500">
            {formatDateTime(item.created_at)}{item.author_email ? `, ${item.author_email}` : ''}
          </span>
        </div>
      </div>
    )
  }

  const variants = {
    in: { className: 'border-gray-200 bg-white', title: 'Zpráva od zájemce' },
    out: { className: 'border-emerald-200 bg-emerald-50/60', title: 'Odpověď z adminu' },
    note: { className: 'border-amber-200 bg-amber-50', title: 'Interní poznámka' }
  }
  const variant = variants[item.direction] || variants.in
  const failed = item.delivery_status === 'failed'

  return (
    <div className={`${base} ${variant.className}`}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 text-sm text-gray-600">
        <span className="font-semibold text-gray-900">{variant.title}</span>
        <span>{formatDateTime(item.created_at)}</span>
      </div>
      <p className="whitespace-pre-wrap break-words text-base leading-relaxed text-gray-900">{item.body_text}</p>
      {(item.direction === 'out' || item.direction === 'note') && (
        <div className="mt-2 space-y-1 text-sm text-gray-600">
          {item.author_email && <p>Napsal(a): {item.author_email}</p>}
          {item.direction === 'out' && (
            <p className={failed ? 'font-medium text-red-700' : ''}>
              {failed
                ? `Nedoručeno: ${item.delivery_error || 'chyba odesílání'}`
                : item.delivery_status === 'simulated'
                  ? 'Jen simulace, e-mail neodešel'
                  : `Odesláno${item.bcc_email ? `, kopie na ${item.bcc_email}` : ''}${item.provider_id ? ` (id ${item.provider_id})` : ''}`}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export default function InquiryInbox() {
  const [inquiries, setInquiries] = useState([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState(null)
  const [listWarning, setListWarning] = useState(null)
  const [tab, setTab] = useState('new')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState(null)

  const [thread, setThread] = useState([])
  const [threadLoading, setThreadLoading] = useState(false)
  const [threadWarning, setThreadWarning] = useState(null)

  const [reply, setReply] = useState('')
  const [note, setNote] = useState('')
  const [noteOpen, setNoteOpen] = useState(false)
  const [busy, setBusy] = useState(null)
  const [feedback, setFeedback] = useState(null)

  const [outsideOpen, setOutsideOpen] = useState(false)
  const [outsideNote, setOutsideNote] = useState('')
  const [spamOpen, setSpamOpen] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState(false)

  const loadInquiries = useCallback(async () => {
    setListError(null)
    try {
      const payload = await fetchJson('/api/admin/inquiries')
      setInquiries(payload.inquiries || [])
      setListWarning(payload.warning || null)
    } catch (error) {
      setListError(error.message)
    } finally {
      setLoading(false)
    }
  }, [])

  const loadThread = useCallback(async (id) => {
    if (!id) return
    setThreadLoading(true)
    setThreadWarning(null)
    try {
      const payload = await fetchJson(`/api/admin/inquiries/${encodeURIComponent(id)}`)
      setThread(payload.thread || [])
      setThreadWarning(payload.warning || null)
    } catch (error) {
      setThread([])
      setThreadWarning(error.message)
    } finally {
      setThreadLoading(false)
    }
  }, [])

  useEffect(() => {
    loadInquiries()
    const initialId = new URLSearchParams(window.location.search).get('id')
    if (initialId) {
      setSelectedId(initialId)
      setTab('all')
    }
  }, [loadInquiries])

  useEffect(() => {
    setReply('')
    setNote('')
    setNoteOpen(false)
    setFeedback(null)
    setDeleteConfirm(false)
    if (selectedId) {
      loadThread(selectedId)
      const url = new URL(window.location.href)
      url.searchParams.set('id', selectedId)
      window.history.replaceState(null, '', url)
    }
  }, [selectedId, loadThread])

  const counts = useMemo(() => countInquiriesByStatus(inquiries), [inquiries])

  const visible = useMemo(() => {
    const needle = foldText(search.trim())
    return filterInquiriesByTab(inquiries, tab).filter((inquiry) => {
      if (!needle) return true
      return [inquiry.name, inquiry.email, inquiry.phone, inquiry.message, propertyLabel(inquiry)]
        .some((value) => foldText(value).includes(needle))
    })
  }, [inquiries, tab, search])

  const selected = useMemo(
    () => inquiries.find((inquiry) => inquiry.id === selectedId) || null,
    [inquiries, selectedId]
  )

  const applyLocalStatus = (id, status) => {
    setInquiries((current) => current.map((inquiry) => (
      inquiry.id === id ? { ...inquiry, status, responded: status !== 'new' } : inquiry
    )))
  }

  const reportResult = (payload, successText) => {
    const warnings = payload?.warnings || []
    setFeedback(warnings.length
      ? { tone: 'warning', text: `${successText} ${warnings.join(' ')}` }
      : { tone: 'success', text: successText })
  }

  const sendReply = async (markScheduled) => {
    if (!selected || !reply.trim()) return
    setBusy(markScheduled ? 'send-scheduled' : 'send')
    setFeedback(null)
    try {
      const payload = await fetchJson('/api/inquiries/respond', {
        method: 'POST',
        body: JSON.stringify({
          inquiryId: selected.id,
          responseText: reply.trim(),
          propertyTitle: propertyLabel(selected),
          markScheduled
        })
      })
      applyLocalStatus(selected.id, payload.status || (markScheduled ? 'scheduled' : 'replied'))
      setReply('')
      reportResult(payload, `Odpověď odeslána na ${selected.email}.`)
      await loadThread(selected.id)
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
      await loadThread(selected.id)
    } finally {
      setBusy(null)
    }
  }

  const runAction = async (body, successText, key) => {
    if (!selected) return false
    setBusy(key)
    setFeedback(null)
    try {
      const payload = await fetchJson(`/api/admin/inquiries/${encodeURIComponent(selected.id)}`, {
        method: 'POST',
        body: JSON.stringify(body)
      })
      if (payload.status) applyLocalStatus(selected.id, payload.status)
      reportResult(payload, successText)
      await loadThread(selected.id)
      return true
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
      return false
    } finally {
      setBusy(null)
    }
  }

  const changeStatus = (status) => runAction(
    { action: 'set_status', status },
    `Stav změněn na ${INQUIRY_STATUS_LABELS[status]}.`,
    `status-${status}`
  )

  const saveNote = async () => {
    if (!note.trim()) return
    const ok = await runAction({ action: 'note', note: note.trim() }, 'Poznámka uložena.', 'note')
    if (ok) {
      setNote('')
      setNoteOpen(false)
    }
  }

  const confirmOutside = async () => {
    const ok = await runAction(
      { action: 'replied_outside', note: outsideNote.trim() },
      'Označeno jako odpovězeno mimo admin.',
      'outside'
    )
    if (ok) {
      setOutsideOpen(false)
      setOutsideNote('')
    }
  }

  const confirmSpam = async () => {
    const ok = await changeStatus('spam')
    if (ok) setSpamOpen(false)
  }

  const deleteInquiry = async () => {
    if (!selected) return
    setBusy('delete')
    try {
      await fetchJson(`/api/admin/inquiries?id=${encodeURIComponent(selected.id)}`, { method: 'DELETE' })
      setInquiries((current) => current.filter((inquiry) => inquiry.id !== selected.id))
      setSpamOpen(false)
      setSelectedId(null)
      setThread([])
    } catch (error) {
      setFeedback({ tone: 'error', text: error.message })
      setSpamOpen(false)
    } finally {
      setBusy(null)
      setDeleteConfirm(false)
    }
  }

  const preferredCall = selected
    ? formatPreferredCall({
        date: selected.preferred_date,
        time: selected.preferred_time,
        timezone: selected.preferred_timezone
      })
    : null

  return (
    <div className="space-y-6 text-base">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Dotazy</h1>
          <p className="mt-1 text-gray-600">Dotazy z formulářů na webu. Nové dotazy čekají na odpověď.</p>
        </div>
        <Button variant="outline" onClick={() => { setLoading(true); loadInquiries() }}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Obnovit
        </Button>
      </div>

      {listWarning && <Notice tone="warning">{listWarning}</Notice>}
      {listError && <Notice tone="error">Dotazy se nepodařilo načíst: {listError}</Notice>}

      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="h-auto flex-wrap">
            {['new', 'replied', 'scheduled', 'closed', 'all'].map((key) => (
              <TabsTrigger key={key} value={key} className="text-base">
                {TAB_LABELS[key]}
                <span className="ml-2 rounded-full bg-gray-200 px-2 text-sm text-gray-700">{counts[key]}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Button
          variant={tab === 'spam' ? 'secondary' : 'ghost'}
          onClick={() => setTab(tab === 'spam' ? 'new' : 'spam')}
          className="text-base text-gray-600"
        >
          <Ban className="mr-2 h-4 w-4" />
          Spam ({counts.spam})
        </Button>
        <div className="relative ml-auto w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Hledat jméno, e-mail, dům"
            className="pl-9 text-base"
            aria-label="Hledat v dotazech"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-5" aria-label="Seznam dotazů">
          <div className="overflow-hidden rounded-xl border bg-white">
            {loading ? (
              <p className="p-6 text-gray-600">Načítám dotazy…</p>
            ) : visible.length === 0 ? (
              <div className="flex flex-col items-center gap-2 p-10 text-center text-gray-600">
                <Inbox className="h-8 w-8 text-gray-400" />
                <p>V této záložce nic není.</p>
              </div>
            ) : (
              <ul className="max-h-[70vh] divide-y overflow-y-auto">
                {visible.map((inquiry) => {
                  const active = inquiry.id === selectedId
                  const house = propertyLabel(inquiry)
                  return (
                    <li key={inquiry.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(inquiry.id)}
                        className={`block w-full px-4 py-3 text-left transition-colors hover:bg-gray-50 ${active ? 'bg-[#f4f8f3] ring-2 ring-inset ring-[#2b5a2b]/40' : ''}`}
                        aria-current={active ? 'true' : undefined}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <span className={`truncate text-base ${inquiry.status === 'new' ? 'font-semibold text-gray-900' : 'font-medium text-gray-800'}`}>
                            {inquiry.name || inquiry.email}
                          </span>
                          <span className="shrink-0 text-sm text-gray-500">{formatRelative(inquiryCreatedAt(inquiry))}</span>
                        </div>
                        {house && (
                          <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-gray-700">
                            <Home className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{house}</span>
                          </p>
                        )}
                        <p className="mt-1 line-clamp-2 text-sm text-gray-600">{inquiryPreview(inquiry.message, 140)}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <InquiryStatusBadge status={inquiry.status} />
                          <span className="text-sm text-gray-500">{INQUIRY_TYPE_LABELS[inquiry.type] || 'Dotaz'}</span>
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </section>

        <section className="lg:col-span-7" aria-label="Detail dotazu">
          {!selected ? (
            <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-white p-10 text-center text-gray-600">
              <Mail className="h-8 w-8 text-gray-400" />
              <p>Vyberte dotaz ze seznamu.</p>
            </div>
          ) : (
            <div className="space-y-5 rounded-xl border bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-2xl font-semibold text-gray-900">{selected.name || selected.email}</h2>
                  <p className="text-sm text-gray-600">
                    {INQUIRY_TYPE_LABELS[selected.type] || 'Dotaz'}, přijato {formatDateTime(inquiryCreatedAt(selected))}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-gray-600">Stav</span>
                  <Select value={selected.status} onValueChange={changeStatus} disabled={Boolean(busy)}>
                    <SelectTrigger className="w-44 text-base" aria-label="Stav dotazu">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {INQUIRY_STATUSES.map((status) => (
                        <SelectItem key={status} value={status} className="text-base">
                          {INQUIRY_STATUS_LABELS[status]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <dl className="grid grid-cols-1 gap-x-6 gap-y-3 rounded-lg bg-gray-50 p-4 sm:grid-cols-2">
                <div>
                  <dt className="text-sm text-gray-600">E-mail</dt>
                  <dd><a href={`mailto:${selected.email}`} className="break-all text-[#2b5a2b] underline-offset-2 hover:underline">{selected.email}</a></dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-600">Telefon</dt>
                  <dd>
                    {selected.phone ? (
                      <a href={`tel:${String(selected.phone).replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-1 text-[#2b5a2b] underline-offset-2 hover:underline">
                        <Phone className="h-4 w-4" />
                        {selected.phone}
                      </a>
                    ) : <span className="text-gray-500">neuveden</span>}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-sm text-gray-600">Dům</dt>
                  <dd className="flex flex-wrap items-center gap-2">
                    {selected.listingSlug ? (
                      <>
                        <Link href={`/properties/${encodeURIComponent(selected.listingSlug)}`} target="_blank" className="inline-flex items-center gap-1 text-[#2b5a2b] underline-offset-2 hover:underline">
                          {propertyLabel(selected) || selected.listingSlug}
                          <ExternalLink className="h-4 w-4" />
                        </Link>
                        {selected.property?.status && <PropertyStatusBadge status={selected.property.status} />}
                      </>
                    ) : (
                      <span className="text-gray-500">{propertyLabel(selected) || 'bez vazby na dům'}</span>
                    )}
                  </dd>
                </div>
                {(preferredCall || selected.type === 'call_booking') && (
                  <div className="sm:col-span-2">
                    <dt className="text-sm text-gray-600">Preferovaný termín hovoru</dt>
                    <dd className="flex items-center gap-1">
                      <CalendarClock className="h-4 w-4 text-gray-500" />
                      {preferredCall || <span className="text-gray-500">neuložen (dotaz je starší nebo chybí migrace)</span>}
                    </dd>
                  </div>
                )}
              </dl>

              {threadWarning && <Notice tone="warning">{threadWarning}</Notice>}

              <div>
                <h3 className="mb-3 text-lg font-semibold text-gray-900">Historie</h3>
                {threadLoading ? (
                  <p className="text-gray-600">Načítám historii…</p>
                ) : (
                  <div className="space-y-3">
                    {thread.map((item) => <ThreadItem key={item.id} item={item} />)}
                  </div>
                )}
              </div>

              {feedback && <Notice tone={feedback.tone}>{feedback.text}</Notice>}

              <div className="space-y-3 rounded-lg border p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-lg font-semibold text-gray-900">Odpověď</h3>
                  <p className="text-sm text-gray-600">Od: {LUCIE.name}, {LUCIE.email}. Kopie jde Lucii.</p>
                </div>
                <Textarea
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                  rows={7}
                  placeholder="Text odpovědi. Oslovení a podpis Lucie se doplní automaticky."
                  className="text-base"
                  aria-label="Text odpovědi"
                />
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => sendReply(false)} disabled={!reply.trim() || Boolean(busy)}>
                    <Send className="mr-2 h-4 w-4" />
                    {busy === 'send' ? 'Odesílám…' : 'Odeslat'}
                  </Button>
                  <Button variant="outline" onClick={() => sendReply(true)} disabled={!reply.trim() || Boolean(busy)}>
                    <CalendarClock className="mr-2 h-4 w-4" />
                    {busy === 'send-scheduled' ? 'Odesílám…' : 'Odeslat a označit Domluveno'}
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => setOutsideOpen(true)} disabled={Boolean(busy)}>
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  Odpověděla jsem mimo admin
                </Button>
                <Button variant="outline" onClick={() => setNoteOpen((open) => !open)} disabled={Boolean(busy)}>
                  <StickyNote className="mr-2 h-4 w-4" />
                  Interní poznámka
                </Button>
                <Button variant="outline" onClick={() => changeStatus('closed')} disabled={Boolean(busy) || selected.status === 'closed'}>
                  <Archive className="mr-2 h-4 w-4" />
                  Uzavřít
                </Button>
                <Button variant="ghost" className="text-red-700 hover:bg-red-50 hover:text-red-800" onClick={() => setSpamOpen(true)} disabled={Boolean(busy)}>
                  <Ban className="mr-2 h-4 w-4" />
                  Spam
                </Button>
              </div>

              {noteOpen && (
                <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-4">
                  <label htmlFor="inquiry-note" className="block font-medium text-gray-900">Interní poznámka (zájemce ji neuvidí)</label>
                  <Textarea id="inquiry-note" value={note} onChange={(event) => setNote(event.target.value)} rows={3} className="bg-white text-base" />
                  <div className="flex gap-2">
                    <Button onClick={saveNote} disabled={!note.trim() || Boolean(busy)}>Uložit poznámku</Button>
                    <Button variant="ghost" onClick={() => { setNoteOpen(false); setNote('') }}>Zrušit</Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <Dialog open={outsideOpen} onOpenChange={setOutsideOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Odpovězeno mimo admin</DialogTitle>
            <DialogDescription className="text-base">
              Dotaz se označí jako Odpovězeno a do historie se zapíše záznam. Můžete připsat, jak a kdy jste odpověděla.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={outsideNote}
            onChange={(event) => setOutsideNote(event.target.value)}
            rows={3}
            placeholder="Například: volala jsem 11. 12., pošle podklady"
            className="text-base"
            aria-label="Poznámka k odpovědi mimo admin"
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOutsideOpen(false)}>Zrušit</Button>
            <Button onClick={confirmOutside} disabled={Boolean(busy)}>Označit jako odpovězeno</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={spamOpen} onOpenChange={(open) => { setSpamOpen(open); if (!open) setDeleteConfirm(false) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Označit jako spam?</DialogTitle>
            <DialogDescription className="text-base">
              Dotaz zmizí ze záložek a zůstane jen ve filtru Spam. Nic se nemaže.
            </DialogDescription>
          </DialogHeader>
          {deleteConfirm && (
            <Notice tone="error">Smazání je nevratné, smaže se dotaz i jeho historie. Potvrďte ještě jednou.</Notice>
          )}
          <DialogFooter className="flex-wrap gap-2 sm:justify-between">
            <Button
              variant="ghost"
              className="text-red-700 hover:bg-red-50"
              onClick={() => (deleteConfirm ? deleteInquiry() : setDeleteConfirm(true))}
              disabled={Boolean(busy)}
            >
              {deleteConfirm ? 'Ano, smazat natrvalo' : 'Smazat natrvalo'}
            </Button>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setSpamOpen(false)}>Zrušit</Button>
              <Button variant="destructive" onClick={confirmSpam} disabled={Boolean(busy)}>Označit jako spam</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
