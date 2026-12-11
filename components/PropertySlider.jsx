'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import useEmblaCarousel from 'embla-carousel-react'
import { ChevronLeft, ChevronRight, MapPin, Bed, Bath, Square } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import PropertyImage from '@/components/PropertyImage'
import PropertyPreviewCard, { getPropertyHref } from '@/components/PropertyPreviewCard'
import { getLocalizedValue, getStatusLabel } from '@/lib/propertyDisplay'
import { prepareProperties } from '@/lib/propertySliderData'
import NewPropertyRibbon from '@/components/NewPropertyRibbon'
import NoAgencyBadge from '@/components/NoAgencyBadge'

const LABELS = {
  cs: {
    heading: 'Nemovitosti, které by vás mohly zajímat',
    viewAll: 'Zobrazit všechny nemovitosti',
    viewDetails: 'Zobrazit detail',
    beds: 'ložnice',
    baths: 'koupelny',
    sqm: 'm²',
    sold: 'Prodáno',
    reserved: 'Rezervováno',
  },
  it: {
    heading: 'Proprietà che potrebbero interessarti',
    viewAll: 'Vedi tutte le proprietà',
    viewDetails: 'Vedi dettagli',
    beds: 'camere',
    baths: 'bagni',
    sqm: 'm²',
    sold: 'Venduta',
    reserved: 'Riservato',
  },
  en: {
    heading: 'Properties you might like',
    viewAll: 'Browse all properties',
    viewDetails: 'View details',
    beds: 'beds',
    baths: 'baths',
    sqm: 'm²',
    sold: 'Sold out',
    reserved: 'Reserved',
  },
}

function formatPrice(amount, currency = 'EUR') {
  if (!amount) return null
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(1).replace('.0', '')}M ${currency}`
  if (amount >= 1_000) return `${Math.round(amount / 1_000)}k ${currency}`
  return `${amount} ${currency}`
}



function SlideCard({ property, language, labels }) {
  const title = getLocalizedValue(property.titleI18n, language, 'Property')
  const href = getPropertyHref(property)
  const priceStr = formatPrice(property.price, property.currency)

  const statusLabel =
    property.status === 'sold'
      ? labels.sold
      : property.status === 'reserved'
      ? labels.reserved
      : null

  return (
    <Card className="group relative cursor-pointer hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 overflow-hidden border border-gray-100 shadow-md bg-white rounded-2xl flex flex-col h-full">
      <Link href={href} className="flex h-full flex-col">
      {/*
        Explicit width + height let the browser reserve the exact 320×208 space
        before the image downloads, eliminating layout shift. w-full + h-auto
        makes it responsive; the container clips at the right height via
        aspect-[320/208] so the card thumbnail is always the same proportion.
      */}
      <div className="relative overflow-hidden flex-shrink-0">
        <PropertyImage
          src={property.image}
          alt={title}
          width={320}
          height={208}
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          className="w-full h-auto object-cover aspect-[320/208] group-hover:scale-105 transition-transform duration-300 ease-out"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-800/40 via-transparent to-transparent" />

        {property.isNew && <NewPropertyRibbon language={language} />}
        {property.noAgency && (
          <div className="absolute right-3 top-3 z-20 pointer-events-none">
            <NoAgencyBadge language={language} className="px-2.5 py-1 tracking-[0.1em]" />
          </div>
        )}

        {statusLabel && (
          <div className="absolute left-3 top-3 z-20 pointer-events-none">
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider text-white shadow ${
                property.status === 'sold' ? 'bg-red-600/90' : 'bg-amber-600/90'
              }`}
            >
              {statusLabel}
            </span>
          </div>
        )}

        {property.featured && !statusLabel && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
            <Badge className="bg-gradient-to-r from-slate-700 to-slate-800 text-white text-xs px-3 py-1 shadow rounded-lg border border-white/20">
              ⭐ Featured
            </Badge>
          </div>
        )}

        {priceStr && (
          <div className="absolute bottom-3 right-3 z-20 pointer-events-none">
            <span className="bg-white/95 text-slate-900 font-bold text-sm px-3 py-1.5 rounded-xl shadow-lg">
              {priceStr}
            </span>
          </div>
        )}
      </div>

      <CardContent className="p-4 flex flex-col gap-2 flex-1">
        <h3 className="line-clamp-2 text-base font-semibold leading-snug text-slate-800 transition-colors duration-200 group-hover:text-blue-700">
          {title}
        </h3>
        <div className="flex items-center gap-1 text-xs text-gray-500">
          <MapPin className="h-3 w-3 flex-shrink-0" />
          <span className="truncate">{getLocalizedValue(property.regionI18n, language)}</span>
        </div>
        <div className="flex items-center gap-3 text-xs text-gray-500 mt-auto pt-1 border-t border-gray-50">
          {property.bedrooms > 0 && (
            <span className="flex items-center gap-1">
              <Bed className="h-3 w-3" />
              {property.bedrooms}
            </span>
          )}
          {property.bathrooms > 0 && (
            <span className="flex items-center gap-1">
              <Bath className="h-3 w-3" />
              {property.bathrooms}
            </span>
          )}
          {property.area > 0 && (
            <span className="flex items-center gap-1">
              <Square className="h-3 w-3" />
              {property.area} {labels.sqm}
            </span>
          )}
        </div>
      </CardContent>
      </Link>
    </Card>
  )
}

export default function PropertySlider({ language = 'en', initialProperties = [], preparedProperties, variant = 'default' }) {
  const labels = LABELS[language] || LABELS.en
  const home = variant === 'home'
  const properties = preparedProperties ?? prepareProperties(initialProperties)
  const [currency, setCurrency] = useState('EUR')

  useEffect(() => {
    const savedCurrency = localStorage.getItem('preferred-currency')
    if (savedCurrency === 'EUR' || savedCurrency === 'CZK') setCurrency(savedCurrency)
  }, [])

  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: 'start',
    loop: false,
    dragFree: !home,
    containScroll: 'trimSnaps',
    slidesToScroll: 1,
  })

  const [canPrev, setCanPrev] = useState(false)
  const [canNext, setCanNext] = useState(false)

  const onSelect = useCallback(() => {
    if (!emblaApi) return
    setCanPrev(emblaApi.canScrollPrev())
    setCanNext(emblaApi.canScrollNext())
  }, [emblaApi])

  useEffect(() => {
    if (!emblaApi) return
    onSelect()
    emblaApi.on('select', onSelect)
    emblaApi.on('reInit', onSelect)
    return () => {
      emblaApi.off('select', onSelect)
      emblaApi.off('reInit', onSelect)
    }
  }, [emblaApi, onSelect])

  if (properties.length === 0) return null

  return (
    <section className={home ? '' : 'bg-gray-50 border-t border-gray-100 py-16'}>
      <div className={home ? 'w-full' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'}>
        <div
          data-reveal={home ? 'rise' : undefined}
          className={home
            ? 'mb-8 flex flex-col items-start gap-5 max-sm:flex-row max-sm:items-end max-sm:justify-between min-[1400px]:flex-row min-[1400px]:items-end min-[1400px]:justify-between'
            : 'mb-8 flex items-end justify-between'}
        >
          <div className={home ? 'min-w-0' : undefined}>
            <h2 className={home ? 'text-pretty text-[2.05rem] font-bold leading-[1.15] text-gray-900' : 'text-2xl font-bold text-slate-800 tracking-tight'}>
              {labels.heading}
            </h2>
            {home ? null : <div className="w-12 h-1 bg-amber-400 rounded-full mt-2" />}
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <Link
              href="/properties"
              className={home
                ? 'hidden whitespace-nowrap sm:inline-flex w-fit items-center gap-1.5 rounded-full bg-gradient-to-r from-[#c7895b] to-[#996945] px-5 py-2.5 text-base font-semibold text-white transition duration-200 hover:from-[#e8bc8a] hover:to-[#c48759]'
                : 'hidden sm:inline-flex items-center text-sm font-medium text-blue-700 hover:text-blue-800 transition-colors duration-150 mr-2'}
            >
              {labels.viewAll}
            </Link>
            <button
              onClick={() => emblaApi?.scrollPrev()}
              disabled={!canPrev}
              aria-label="Previous"
              className={home
                ? 'flex h-12 w-12 items-center justify-center rounded-full bg-[#1b2642] text-white hover:bg-[#243056] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-[#1b2642] md:h-10 md:w-10'
                : 'flex h-12 w-12 items-center justify-center rounded-full border border-gray-200 bg-white shadow-sm hover:bg-gray-50 transition-colors disabled:opacity-30 disabled:cursor-not-allowed md:h-9 md:w-9'}
            >
              <ChevronLeft className={`h-6 w-6 md:h-4 md:w-4 ${home ? 'text-white' : 'text-slate-700'}`} />
            </button>
            <button
              onClick={() => emblaApi?.scrollNext()}
              disabled={!canNext}
              aria-label="Next"
              className={home
                ? 'flex h-12 w-12 items-center justify-center rounded-full bg-[#1b2642] text-white hover:bg-[#243056] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-[#1b2642] md:h-10 md:w-10'
                : 'flex h-12 w-12 items-center justify-center rounded-full border border-gray-200 bg-white shadow-sm hover:bg-gray-50 transition-colors disabled:opacity-30 disabled:cursor-not-allowed md:h-9 md:w-9'}
            >
              <ChevronRight className={`h-6 w-6 md:h-4 md:w-4 ${home ? 'text-white' : 'text-slate-700'}`} />
            </button>
          </div>
        </div>

        <div
          ref={emblaRef}
          data-reveal={home ? 'fade' : undefined}
          style={home ? { '--d': '90ms' } : { overflow: 'clip', overflowClipMargin: '40px' }}
          className={home ? '-my-4 overflow-hidden py-4' : '-m-[40px] p-[40px]'}
        >
          <div className="flex gap-5">
            {properties.map((property) => (
              <div
                key={property.id}
                className={home
                  ? 'min-w-0 flex-[0_0_100%] sm:flex-[0_0_calc((100%-1.25rem)/2)] lg:flex-[0_0_calc((100%-2.5rem)/3)]'
                  : 'min-w-0 flex-[0_0_280px] sm:flex-[0_0_300px] lg:flex-[0_0_320px]'}
              >
                {home
                  ? <PropertyPreviewCard property={property} language={language} currency={currency} swipe={false} />
                  : <SlideCard property={property} language={language} labels={labels} />}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 flex justify-center sm:hidden">
          <Link
            href="/properties"
            className={home
              ? 'inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-[#c7895b] to-[#996945] px-5 py-2.5 text-base font-semibold text-white transition duration-200 hover:from-[#e8bc8a] hover:to-[#c48759]'
              : 'text-sm font-medium text-blue-700 hover:text-blue-800 transition-colors'}
          >
            {labels.viewAll}{home ? '' : ' →'}
          </Link>
        </div>
      </div>
    </section>
  )
}
