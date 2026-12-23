'use client'

import { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Heart, MapPin } from 'lucide-react'
import PropertyImage from '@/components/PropertyImage'
import { getNewPropertyLabel } from '@/components/NewPropertyRibbon'
import { getNoAgencyLabel } from '@/components/NoAgencyBadge'
import { formatPriceCompact } from '@/lib/currency'
import { getItalyPoint } from '@/lib/italyPeelMap'
import { getLocalizedValue, getStatusLabel } from '@/lib/propertyDisplay'
import { ItalyMap } from './ItalyMap'
import './property-card.css'

const LABELS = {
  cs: {
    map: 'Mapa',
    location: 'poloha na mapě',
    favorite: 'Oblíbené',
    previous: 'Předchozí fotka',
    next: 'Další fotka',
    priceOnRequest: 'Cena na dotaz',
    bedrooms: ['ložnice', 'ložnice', 'ložnic'],
    bathrooms: ['koupelna', 'koupelny', 'koupelen'],
  },
  en: {
    map: 'Map',
    location: 'location on the map',
    favorite: 'Favorite',
    previous: 'Previous photo',
    next: 'Next photo',
    priceOnRequest: 'Price on request',
    bedrooms: ['bedroom', 'bedrooms', 'bedrooms'],
    bathrooms: ['bathroom', 'bathrooms', 'bathrooms'],
  },
  it: {
    map: 'Mappa',
    location: 'posizione sulla mappa',
    favorite: 'Preferiti',
    previous: 'Foto precedente',
    next: 'Foto successiva',
    priceOnRequest: 'Prezzo su richiesta',
    bedrooms: ['camera', 'camere', 'camere'],
    bathrooms: ['bagno', 'bagni', 'bagni'],
  },
}

const MAX_DOTS = 5

function countLabel(count, [one, few, many]) {
  return `${count} ${count === 1 ? one : count < 5 ? few : many}`
}

function PhotoStrip({ photos, alt, href, labels, swipe, children }) {
  const scroller = useRef(null)
  const frame = useRef(null)
  const [index, setIndex] = useState(0)
  const [rejected, setRejected] = useState([])
  // Photos are mounted on demand: a listing page would otherwise load every photo of every card.
  const [mounted, setMounted] = useState([0])

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const list = photos.filter((src) => !rejected.includes(src))
  const total = list.length
  const active = Math.min(index, Math.max(0, total - 1))

  const mount = (...indexes) => {
    setMounted((previous) => {
      const missing = indexes.filter((i) => i >= 0 && i < total && !previous.includes(i))
      return missing.length ? [...previous, ...missing] : previous
    })
  }
  const mountNeighbours = () => mount(active - 1, active + 1)

  const syncIndex = () => {
    if (frame.current !== null) return
    frame.current = requestAnimationFrame(() => {
      frame.current = null
      const strip = scroller.current
      if (!strip?.clientWidth) return
      const next = Math.max(0, Math.min(Math.round(strip.scrollLeft / strip.clientWidth), total - 1))
      setIndex(next)
      mount(next - 1, next, next + 1)
    })
  }

  const move = (event, step) => {
    event.preventDefault()
    event.stopPropagation()
    const strip = scroller.current
    if (!strip) return
    const next = (active + step + total) % total
    const wraps = Math.abs(next - active) > 1
    mount(next - 1, next, next + 1)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    strip.scrollTo({ left: next * strip.clientWidth, behavior: wraps || reduced ? 'auto' : 'smooth' })
  }

  const dots = Math.min(MAX_DOTS, total)
  const firstDot = Math.max(0, Math.min(active - 2, total - dots))

  return (
    <div
      className="dvi-card-photo"
      data-swipe={swipe && total > 1}
      data-testid="property-image-container"
      onPointerEnter={mountNeighbours}
      onTouchStart={mountNeighbours}
    >
      <Link
        className="dvi-card-strip"
        href={href}
        tabIndex={-1}
        aria-hidden="true"
        draggable={false}
        ref={scroller}
        onScroll={syncIndex}
      >
        {(total ? list : [null]).map((src, i) => (
          <span key={src || 'empty'}>
            {(i === 0 || mounted.includes(i)) && (
              <PropertyImage
                src={src}
                alt={i === 0 ? alt : ''}
                fill
                sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                draggable={false}
                data-testid={i === 0 ? 'property-image' : undefined}
                onUpstreamError={() => setRejected((previous) => [...previous, src])}
              />
            )}
          </span>
        ))}
      </Link>
      {children}
      {total > 1 && (
        <>
          <span className="dvi-card-dots" aria-hidden="true">
            {Array.from({ length: dots }, (_, i) => (
              <span key={i} data-active={firstDot + i === active} />
            ))}
          </span>
          <button
            type="button"
            className="dvi-card-arrow"
            data-direction="previous"
            aria-label={labels.previous}
            onClick={(event) => move(event, -1)}
          >
            <ChevronLeft size={24} />
          </button>
          <button
            type="button"
            className="dvi-card-arrow"
            data-direction="next"
            aria-label={labels.next}
            onClick={(event) => move(event, 1)}
          >
            <ChevronRight size={24} />
          </button>
        </>
      )}
    </div>
  )
}

// Paper corner. Hover devices peel it on hover and follow the link on click; touch devices
// get a button that toggles it (see property-card.css).
function Peel({ point, town, title, href, labels, tight }) {
  const [open, setOpen] = useState(false)
  const gradientId = `peel${useId().replace(/[^\w-]/g, '')}`
  return (
    <div className="dvi-card-peel" data-open={open} data-tight={tight} data-testid="property-peel">
      <ItalyMap point={point} town={town} />
      <svg className="dvi-card-flap" viewBox="0 0 260 187.2" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="132.2" y1="9.7" x2="176.6" y2="71.3">
            <stop offset="0" stopColor="#F2EDE4" />
            <stop offset=".55" stopColor="#EFE9DF" />
            <stop offset=".9" stopColor="#E6DFD3" />
            <stop offset="1" stopColor="#F0EBE2" />
          </linearGradient>
        </defs>
        <path
          fill={`url(#${gradientId})`}
          d="M0 187.2Q15.6 187.2 30.1 174.9L251.1 15.8Q260 11.2 260 0C235.1 16 189 19.3 148.2 13.1Q132.2 9.7 122.2 31.9C92.8 88.6 45.3 152.7 0 187.2Z"
        />
      </svg>
      <Link className="dvi-card-hit" href={href} aria-label={`${title}, ${labels.location}`} />
      <button
        type="button"
        className="dvi-card-hit"
        aria-label={`${title}, ${labels.location}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      />
      <span className="dvi-card-map-label" aria-hidden="true" onClick={() => setOpen(true)}>
        <MapPin size={14} />
        {labels.map}
      </span>
    </div>
  )
}

/**
 * Shared property card. Expects the shape produced by transformPropertyListing() or
 * prepareProperties(). `coordinates` drives the peel corner: without a valid point in Italy
 * the corner and its label are not rendered.
 */
export default function PropertyCardV2b({
  property,
  href,
  language = 'cs',
  currency = 'EUR',
  swipe = true,
  onFavorite,
  isFavorited = false,
  onHoverStart,
  onHoverEnd,
  isHighlighted = false,
  isFlashed = false,
}) {
  const labels = LABELS[language] || LABELS.en
  const id = property.id || property._id
  const title = getLocalizedValue(property.titleI18n || property.title, language, 'Property')
  const region = getLocalizedValue(property.regionI18n || property.region, language)
  const town = getLocalizedValue(property.cityI18n, language)
  const place = [...new Set([town, region])].filter(Boolean).join(' · ')
  const photos = [...new Set((property.images?.length ? property.images : [property.image]).filter(Boolean))]
  const point = getItalyPoint(property.coordinates)
  const price = property.price > 0
    ? formatPriceCompact(property.price, currency, language)
    : labels.priceOnRequest

  const statusLabel = getStatusLabel(property.status, language)
  // A sold or reserved home shows only its status; the marketing tags no longer matter.
  const tags = statusLabel
    ? [{ kind: 'status', label: statusLabel }]
    : [
        property.isNew && { kind: 'new', label: getNewPropertyLabel(language) },
        property.noAgency && { kind: 'plain', label: getNoAgencyLabel(language) },
      ].filter(Boolean)

  const specs = [
    property.area > 0 && { id: 'square-footage-count', text: `${property.area} m²` },
    property.bedrooms > 0 && { id: 'bedrooms-count', text: countLabel(property.bedrooms, labels.bedrooms) },
    property.bathrooms > 0 && { id: 'bathrooms-count', text: countLabel(property.bathrooms, labels.bathrooms) },
  ].filter(Boolean)

  const handleFavorite = (event) => {
    event.preventDefault()
    event.stopPropagation()
    onFavorite(id)
  }

  return (
    <article
      className="dvi-card"
      data-testid="property-card"
      data-property-id={id}
      data-property-type={property.type}
      data-ring={isFlashed ? 'flashed' : isHighlighted ? 'highlighted' : undefined}
      onMouseEnter={onHoverStart}
      onMouseLeave={onHoverEnd}
    >
      <PhotoStrip key={photos.join('|')} {...{ photos, href, labels, swipe }} alt={title}>
        {tags.length > 0 && (
          <span className="dvi-card-tags">
            {tags.map(({ kind, label }) => (
              <span key={kind} data-kind={kind}>{label}</span>
            ))}
          </span>
        )}
      </PhotoStrip>
      <div className="dvi-card-info">
        <h3 title={title} data-testid="property-title">
          <Link href={href} data-testid="property-card-link">{title}</Link>
        </h3>
        {place && (
          <p className="dvi-card-place" data-testid="property-location">
            <MapPin size={16} aria-hidden="true" />
            <span data-testid="property-region">{place}</span>
          </p>
        )}
        {specs.length > 0 && (
          <p className="dvi-card-spec" data-peel={Boolean(point)} data-testid="property-specifications">
            {specs.map((spec) => (
              <span key={spec.id} data-testid={spec.id}>{spec.text}</span>
            ))}
          </p>
        )}
        <p className="dvi-card-price" data-testid="property-price" data-price={property.price}>
          {price}
        </p>
      </div>
      {onFavorite && (
        <button
          type="button"
          className="dvi-card-save"
          onClick={handleFavorite}
          data-testid="favorite-button"
          data-property-id={id}
          data-favorited={isFavorited}
          aria-pressed={isFavorited}
          aria-label={labels.favorite}
        >
          <Heart size={21} fill={isFavorited ? 'currentColor' : 'none'} />
        </button>
      )}
      {point && (
        <Peel {...{ point, town, title, href, labels }} tight={price.length > 11} />
      )}
    </article>
  )
}
