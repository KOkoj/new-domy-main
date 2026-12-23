'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import useEmblaCarousel from 'embla-carousel-react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import PropertyPreviewCard from '@/components/PropertyPreviewCard'
import { prepareProperties } from '@/lib/propertySliderData'

const LABELS = {
  cs: {
    heading: 'Nemovitosti, které by vás mohly zajímat',
    viewAll: 'Zobrazit všechny nemovitosti',
  },
  it: {
    heading: 'Proprietà che potrebbero interessarti',
    viewAll: 'Vedi tutte le proprietà',
  },
  en: {
    heading: 'Properties you might like',
    viewAll: 'Browse all properties',
  },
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
    // Leave multi-photo touch gestures to the native scroll-snap strip.
    watchDrag: (_, event) => event.type !== 'touchstart' || !event.target.closest('[data-swipe="true"]'),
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
          <div data-property-slider className="flex gap-5">
            {properties.map((property) => (
              <div
                key={property.id}
                className={home
                  ? 'min-w-0 flex-[0_0_100%] sm:flex-[0_0_calc((100%-1.25rem)/2)] lg:flex-[0_0_calc((100%-2.5rem)/3)]'
                  : 'min-w-0 flex-[0_0_280px] sm:flex-[0_0_300px] lg:flex-[0_0_320px]'}
              >
                <PropertyPreviewCard property={property} language={language} currency={currency} />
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
