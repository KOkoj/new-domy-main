'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import PropertyCardV2b from '@/components/property-card/PropertyCardV2b'
import ZoneBackLink from '@/components/zone/ZoneBackLink'
import ZoneShell, { ZoneSkeleton, houseHref } from '@/components/zone/ZoneShell'
import { formatListedAt, useZoneData } from '@/components/zone/useZoneData'
import { t } from '@/lib/translations'

async function removeFavorite(listingId) {
  const response = await fetch('/api/favorites/toggle', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ listingId, action: 'remove' })
  })
  if (!response.ok) throw new Error(`Favorite removal failed: ${response.status}`)
}

export default function SavedHousesPage() {
  const data = useZoneData()
  const pending = useRef(new Set())
  const [removing, setRemoving] = useState([])
  const [removeError, setRemoveError] = useState(false)

  // The heart empties at once; the card leaves after the server confirms.
  const removeHouse = async (house) => {
    if (pending.current.has(house.id)) return
    pending.current.add(house.id)
    setRemoving([...pending.current])
    setRemoveError(false)
    try {
      await Promise.all((house.listingIds || [house.id]).map(removeFavorite))
      data.update((current) => ({ savedHouses: current.savedHouses.filter((item) => item.id !== house.id) }))
    } catch (error) {
      console.error('Error removing favorite:', error)
      setRemoveError(true)
    } finally {
      pending.current.delete(house.id)
      setRemoving([...pending.current])
    }
  }

  if (data.loading) {
    return (
      <ZoneShell data={data}>
        <ZoneSkeleton variant="grid" />
      </ZoneShell>
    )
  }

  return (
    <ZoneShell data={data}>
      <ZoneBackLink className="-mt-2 mb-3" />
      <h1 className="text-[32px] font-bold leading-tight text-[#1b2333] sm:text-[38px]">Uložené domy</h1>

      {removeError ? (
        <p role="alert" className="mt-4 text-[14px] text-red-700" data-testid="zone-saved-error">
          {t('club.favoritesPage.removeError', 'cs')}
        </p>
      ) : null}

      {data.savedHouses.length === 0 ? (
        <section className="mt-7 rounded-2xl border border-[#ebe5da] bg-white p-6 sm:p-8" data-testid="zone-saved-empty">
          <p className="text-[16px] text-gray-600">Zatím nemáte uložené žádné domy.</p>
          <Link
            href="/properties"
            className="mt-5 inline-flex items-center rounded-lg bg-[#2d5a27] px-6 py-3 text-[15px] font-medium text-white transition hover:bg-[#234a1f]"
          >
            Prohlédnout nemovitosti
          </Link>
        </section>
      ) : null}

      <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2" data-testid="zone-saved-grid">
        {data.savedHouses.map((house) => (
          <div key={house.id} className="flex min-w-0 flex-col">
            <div className="flex-1">
              <PropertyCardV2b
                property={house}
                href={houseHref(house)}
                language="cs"
                currency={house.currency}
                onFavorite={() => removeHouse(house)}
                isFavorited={!removing.includes(house.id)}
              />
            </div>
            {house.listedAt ? <p className="mt-2 px-3.5 text-[12.5px] text-gray-500">{formatListedAt(house.listedAt)}</p> : null}
          </div>
        ))}
      </div>
    </ZoneShell>
  )
}
