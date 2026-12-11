'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Home, MessageSquare, Radar } from 'lucide-react'
import { Notice, fetchJson, formatDateTime } from '@/components/admin/AdminStatus'

function Tile({ href, icon: Icon, title, value, detail, tone = 'default' }) {
  const tones = {
    default: 'border-gray-200 bg-white',
    attention: 'border-[#e8c9ae] bg-[#fbf1e8]',
    danger: 'border-red-300 bg-red-50'
  }
  return (
    <Link href={href} className={`block rounded-xl border p-5 transition-shadow hover:shadow-md ${tones[tone]}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-medium text-gray-700">{title}</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">{value}</p>
          {detail && <p className="mt-2 text-sm text-gray-700">{detail}</p>}
        </div>
        <Icon className="h-6 w-6 shrink-0 text-gray-500" />
      </div>
    </Link>
  )
}

// Top of the admin dashboard: what needs attention right now.
export default function AttentionTiles() {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetchJson('/api/admin/overview').then(setData).catch((loadError) => setError(loadError.message))
  }, [])

  if (error) return <Notice tone="error">Přehled se nepodařilo načíst: {error}</Notice>

  const availability = data?.availability
  const lastImport = availability?.lastImport
  let checkValue = '…'
  let checkDetail = null
  let checkTone = 'default'
  if (data) {
    if (!lastImport) {
      checkValue = 'Bez dat'
      checkDetail = 'Zatím nepřišel žádný import kontroly.'
      checkTone = 'attention'
    } else if (availability.suspicious) {
      checkValue = 'Podezřelý import'
      checkDetail = 'Nic se neoznačilo, otevřete a rozhodněte.'
      checkTone = 'danger'
    } else if (availability.stale) {
      checkValue = 'Kontrola mlčí'
      checkDetail = `Poslední import ${formatDateTime(lastImport.received_at)}, víc než 36 h.`
      checkTone = 'danger'
    } else {
      checkValue = 'V pořádku'
      checkDetail = `Poslední import ${formatDateTime(lastImport.received_at)}`
      if (Array.isArray(lastImport.problems) && lastImport.problems.length) {
        checkDetail = `${checkDetail}. Hlásí problém: ${lastImport.problems[0]}`
        checkTone = 'attention'
      }
    }
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Tile
          href="/admin/inquiries"
          icon={MessageSquare}
          title="Nové dotazy"
          value={data ? (data.newInquiries ?? '-') : '…'}
          detail={data?.newInquiries ? 'Čekají na odpověď.' : data ? 'Vše vyřízeno.' : null}
          tone={data?.newInquiries ? 'attention' : 'default'}
        />
        <Tile
          href="/admin/kontrola"
          icon={Home}
          title="Automaticky označeno jako prodané za 7 dní"
          value={data ? (data.autoMarkedLast7Days ?? '-') : '…'}
          detail={data?.autoMarkedLast7Days ? 'Zkontrolujte, jestli seznam sedí.' : null}
        />
        <Tile
          href="/admin/kontrola"
          icon={Radar}
          title="Stav kontroly dostupnosti"
          value={checkValue}
          detail={checkDetail}
          tone={checkTone}
        />
      </div>
      {data?.missingMigrations?.length > 0 && (
        <Notice tone="warning">{data.missingMigrations.join('. ')}.</Notice>
      )}
    </div>
  )
}
