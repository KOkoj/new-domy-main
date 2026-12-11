'use client'

import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import PropertyImage from '@/components/PropertyImage'
import { useParams } from 'next/navigation'
import { Heart, MapPin, Home, Bed, Bath, Square, Car, Wifi, Utensils, Tv, ArrowLeft, Share2, Calendar, Phone, Mail, X, ChevronLeft, ChevronRight, ZoomIn, Play, Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import Link from 'next/link'
import { supabase } from '../../../lib/supabase'
import { formatPrice as formatPriceUtil } from '../../../lib/currency'
import FormPrivacyNotice from '@/components/legal/FormPrivacyNotice'
import AuthModal from '../../../components/AuthModal'
import { flushPendingFavorites, isListingUnlocked, rememberPendingFavorite, rememberUnlockedListing } from '../../../lib/pendingFavorites'
import { EXCLUSIVE_GALLERY_LOCK_ENABLED } from '@/lib/featureFlags'
import { getPublicGallery, shouldLockExclusive } from '@/lib/exclusiveLock'
import { getExclusiveLockCopy } from '@/lib/exclusiveLockCopy'
import Footer from '@/components/Footer'
import Navigation from '@/components/Navigation'
import { getNewPropertyLabel } from '@/components/NewPropertyRibbon'
import { getNoAgencyLabel } from '@/components/NoAgencyBadge'
import { buildGalleryMedia, transformPropertyForClient } from '@/lib/propertyTransform'
import { getStatusLabel } from '@/lib/propertyDisplay'
import { t } from '@/lib/translations'
import MobileContactBar from '@/components/MobileContactBar'
import { SITE_ORIGIN } from '@/lib/contactDetails'
import { trackClientEvent } from '@/lib/trackClientEvent'
import { useSwipe, SWIPE_STYLE } from '@/hooks/use-swipe'
import { readAttributionForSubmit, trackLead } from '@/lib/adsTracking'
import { useSiteAuthUser, loadSiteAuthUser } from '@/lib/siteAuthUser'

const INQUIRY_FORM_ID = 'inquiry-form'

// Shared by the sticky bar and the "I'm interested" button: bring the inquiry
// form into view and put the cursor in its first field.
function scrollToInquiryForm(event) {
  const form = document.getElementById(INQUIRY_FORM_ID)
  if (!form) return
  event?.preventDefault?.()
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  form.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  form.querySelector('input, textarea')?.focus({ preventScroll: true })
}

const PROPERTY_TYPE_LABELS = {
  apartment: { cs: 'Byt', it: 'Appartamento', en: 'Apartment' },
  house: { cs: 'Dům', it: 'Casa', en: 'House' },
  villa: { cs: 'Vila', it: 'Villa', en: 'Villa' },
  rustic: { cs: 'Rustikální dům', it: 'Rustico', en: 'Rustic property' },
  land: { cs: 'Pozemek', it: 'Terreno', en: 'Land' },
}

function getPropertyTypeLabel(propertyType, language) {
  if (propertyType && typeof propertyType === 'object') {
    return propertyType[language] || propertyType.en || propertyType.it || propertyType.cs || '-'
  }

  const key = String(propertyType || '').toLowerCase()
  return PROPERTY_TYPE_LABELS[key]?.[language] || PROPERTY_TYPE_LABELS[key]?.en || propertyType || '-'
}

function isLocalAsset(url) {
  return typeof url === 'string' && url.startsWith('/')
}

function MediaGallery({ images, videoUrl, title, status, language, isNew, noAgency }) {
  const allMedia = useMemo(() => buildGalleryMedia(images, videoUrl), [images, videoUrl])
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [lightboxIndex, setLightboxIndex] = useState(0)
  const [heroOffset, setHeroOffset] = useState(0)
  const [mounted, setMounted] = useState(false)
  const [failedSrcs, setFailedSrcs] = useState(() => new Set())
  const media = useMemo(
    () => allMedia.filter((item) => item.type !== 'image' || !failedSrcs.has(item.src)),
    [allMedia, failedSrcs]
  )
  const videoRef = useRef(null)
  const statusLabel = getStatusLabel(status, language)

  const imageCount = media.filter((item) => item.type === 'image').length
  const hasVideo = media.some((item) => item.type === 'video')
  const videoLabel = language === 'cs' ? 'Videoprohlídka' : language === 'it' ? 'Video tour' : 'Video tour'

  useEffect(() => { setMounted(true) }, [])

  useEffect(() => {
    setFailedSrcs((prev) => (prev.size === 0 ? prev : new Set()))
  }, [images, videoUrl])

  useEffect(() => {
    if (lightboxIndex >= media.length) {
      setLightboxIndex(Math.max(0, media.length - 1))
    }
  }, [media.length, lightboxIndex])

  useEffect(() => {
    if (!lightboxOpen && videoRef.current) {
      videoRef.current.pause()
    }
  }, [lightboxOpen, lightboxIndex])

  const markFailed = useCallback((src) => {
    if (!src) return
    setFailedSrcs((prev) => {
      if (prev.has(src)) return prev
      const next = new Set(prev)
      next.add(src)
      return next
    })
  }, [])

  const srcAt = useCallback((idx) => {
    const item = media[idx]
    if (!item || item.type !== 'image') return null
    return item.src
  }, [media])

  const openLightbox = (index) => {
    setLightboxIndex(index)
    setLightboxOpen(true)
  }

  const closeLightbox = () => setLightboxOpen(false)

  const prevItem = useCallback(() => {
    setLightboxIndex((i) => (i - 1 + media.length) % media.length)
  }, [media.length])

  const nextItem = useCallback(() => {
    setLightboxIndex((i) => (i + 1) % media.length)
  }, [media.length])

  useEffect(() => {
    if (!lightboxOpen) return
    const onKey = (e) => {
      if (e.key === 'ArrowLeft') prevItem()
      else if (e.key === 'ArrowRight') nextItem()
      else if (e.key === 'Escape') closeLightbox()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lightboxOpen, prevItem, nextItem])

  const heroSwipe = useSwipe({
    enabled: media.length > 1,
    onPrevious: () => setHeroOffset((i) => (i - 1 + media.length) % media.length),
    onNext: () => setHeroOffset((i) => (i + 1) % media.length),
  })

  const lightboxSwipe = useSwipe({
    enabled: media.length > 1,
    onPrevious: prevItem,
    onNext: nextItem,
    ignore: (target) => target?.tagName === 'VIDEO',
  })

  useEffect(() => {
    if (lightboxOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => { document.body.style.overflow = '' }
  }, [lightboxOpen])

  const renderVideoTile = (index, className = '') => (
    <div
      className={`relative overflow-hidden cursor-pointer group bg-slate-900 ${className}`}
      onClick={() => openLightbox(index)}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-slate-800 via-slate-900 to-black" />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/15 ring-2 ring-white/40 backdrop-blur-sm transition-transform duration-300 group-hover:scale-110">
          <Play className="h-7 w-7 fill-white text-white ml-1" />
        </div>
        <span className="text-xs font-semibold uppercase tracking-[0.18em]">{videoLabel}</span>
      </div>
    </div>
  )

  const renderMediaTile = (index, options = {}) => {
    const item = media[index]
    if (!item) return null

    if (item.type === 'video') {
      return renderVideoTile(index, options.className || '')
    }

    return (
      <div
        className={`relative h-full w-full overflow-hidden cursor-zoom-in group ${options.className || ''}`}
        onClick={() => openLightbox(index)}
      >
        <PropertyImage
          key={srcAt(index)}
          src={srcAt(index)}
          alt={options.alt || `${title} - ${index + 1}`}
          fill
          sizes={options.sizes || '33vw'}
          priority={options.priority}
          onUpstreamError={() => markFailed(srcAt(index))}
          className={options.imageClassName || 'object-cover transition-transform duration-500 group-hover:scale-[1.05]'}
        />
        {options.overlay}
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/15 transition-colors duration-300" />
      </div>
    )
  }

  if (!media || media.length === 0) {
    return (
      <div className="aspect-[4/3] w-full bg-gray-200 rounded-xl flex items-center justify-center">
        <span className="text-gray-400">No images available</span>
      </div>
    )
  }

  const chipClass =
    'inline-flex max-w-full items-center rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase leading-tight tracking-[0.06em] text-white shadow-md sm:px-2.5 sm:py-1 sm:text-xs'

  const badgeOverlay = (
    <div className="pointer-events-none absolute left-2 top-2 z-20 flex max-w-[calc(100%-0.75rem)] flex-col items-start gap-1 sm:left-3 sm:top-3 sm:gap-1.5">
      {statusLabel && (
        <span className={`${chipClass} ${status === 'sold' ? 'bg-red-600/95' : status === 'withdrawn' ? 'bg-slate-700/95' : 'bg-amber-600/95'}`}>
          {statusLabel}
        </span>
      )}
      {noAgency && (
        <span className={`${chipClass} bg-emerald-700/95 ring-1 ring-white/30`}>
          {getNoAgencyLabel(language)}
        </span>
      )}
      {isNew && (
        <span className={`${chipClass} bg-slate-800 text-yellow-200 ring-1 ring-yellow-300/85`}>
          {getNewPropertyLabel(language)}
        </span>
      )}
    </div>
  )

  const allPhotosButton = media.length > 1 ? (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation()
        openLightbox(0)
      }}
      className="absolute bottom-2 right-2 z-20 flex max-w-[calc(100%-1rem)] items-center gap-1 rounded-md border border-gray-200 bg-white/95 px-2 py-1 text-[11px] font-medium text-gray-800 shadow-md hover:bg-white hover:shadow-lg sm:bottom-3 sm:right-3 sm:gap-1.5 sm:rounded-lg sm:px-3 sm:py-1.5 sm:text-sm"
    >
      <ZoomIn className="h-3 w-3 shrink-0 sm:h-4 sm:w-4" />
      <span className="truncate">
        {language === 'cs'
          ? hasVideo
            ? `Všechny fotky a video (${imageCount + 1})`
            : `Všechny fotky (${imageCount})`
          : language === 'it'
          ? hasVideo
            ? `Tutte le foto e il video (${imageCount + 1})`
            : `Tutte le foto (${imageCount})`
          : hasVideo
          ? `All photos and video (${imageCount + 1})`
          : `All ${imageCount} photos`}
      </span>
    </button>
  ) : null

  const heroIndex = media.length ? heroOffset % media.length : 0
  const videoIndex = media.findIndex((item) => item.type === 'video')
  const mosaicSlots = [1, 2, 3, 4]

  return (
    <>
      <div className="relative">
        {media.length === 1 ? (
          <div
            className="relative aspect-[4/3] overflow-hidden rounded-xl cursor-zoom-in group"
            onClick={() => openLightbox(0)}
          >
            {media[0].type === 'video' ? (
              renderVideoTile(0, 'h-full rounded-xl')
            ) : (
              <PropertyImage
                key={srcAt(0)}
                src={srcAt(0)}
                alt={title}
                fill
                sizes="(min-width: 1024px) 66vw, 100vw"
                priority={isLocalAsset(media[0].src)}
                onUpstreamError={() => markFailed(0)}
                className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
            )}
            {badgeOverlay}
          </div>
        ) : (
          <div
            className="grid grid-cols-[3fr_2fr] gap-2 rounded-xl overflow-hidden h-[260px] sm:h-[480px]"
            style={SWIPE_STYLE}
            {...heroSwipe}
          >
            <div
              className="relative overflow-hidden cursor-zoom-in group h-full"
              onClick={() => openLightbox(heroIndex)}
            >
              {media[heroIndex].type === 'video' ? (
                renderVideoTile(heroIndex, 'h-full')
              ) : (
                <PropertyImage
                  key={srcAt(heroIndex)}
                  src={srcAt(heroIndex)}
                  alt={title}
                  fill
                  sizes="(min-width: 640px) 58vw, 75vw"
                  priority={isLocalAsset(media[heroIndex].src)}
                  onUpstreamError={() => markFailed(heroIndex)}
                  className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              )}
              {badgeOverlay}
              {allPhotosButton}
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-300 pointer-events-none" />
            </div>

            <div className="grid grid-cols-1 grid-rows-2 sm:grid-cols-2 sm:grid-rows-2 gap-2 h-full">
              {mosaicSlots.map((slot) => {
                const mobileHide = slot >= 3 ? 'hidden sm:block' : ''
                // Tiles follow the hero when it is swiped, so no photo shows twice.
                const mediaIndex = slot < media.length ? (heroIndex + slot) % media.length : -1
                const item = media[mediaIndex]

                if (!item) {
                  if (slot === 4 && hasVideo && videoIndex >= 0) {
                    return (
                      <div key={`video-slot-${slot}`} className={`h-full ${mobileHide}`}>
                        {renderVideoTile(videoIndex, 'h-full')}
                      </div>
                    )
                  }
                  return <div key={slot} className={`bg-gray-100 ${mobileHide}`} />
                }

                const showOverlay = slot === 4 && media.length > 5
                return (
                  <div key={slot} className={`h-full ${mobileHide}`}>
                    {item.type === 'video'
                      ? renderVideoTile(mediaIndex, 'h-full')
                      : renderMediaTile(mediaIndex, {
                          alt: `${title} - ${mediaIndex + 1}`,
                          sizes: '(min-width: 640px) 20vw, 33vw',
                          overlay: showOverlay ? (
                            <div className="absolute inset-0 bg-black/50 flex items-center justify-center pointer-events-none">
                              <span className="text-white text-lg font-semibold">+{media.length - 5}</span>
                            </div>
                          ) : null,
                        })}
                  </div>
                )
              })}
            </div>
          </div>
        )}

      </div>

      {lightboxOpen && mounted && createPortal(
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 9999 }}
          className="flex items-center justify-center bg-black/90"
          onClick={closeLightbox}
        >
          <button
            className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/25 transition-colors"
            onClick={closeLightbox}
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10 rounded-full bg-black/50 px-4 py-1.5 text-sm text-white">
            {lightboxIndex + 1} / {media.length}
          </div>

          {media.length > 1 && (
            <button
              className="absolute left-4 top-1/2 -translate-y-1/2 z-10 flex h-12 w-12 items-center justify-center rounded-full bg-white text-gray-900 shadow-xl hover:bg-gray-100 active:scale-95 transition-all"
              onClick={(e) => { e.stopPropagation(); prevItem() }}
              aria-label="Previous"
            >
              <ChevronLeft className="h-7 w-7" />
            </button>
          )}

          <div
            className="relative max-h-[80vh] max-w-[90vw] w-full h-full flex items-center justify-center pb-20"
            onClick={(e) => e.stopPropagation()}
            style={media.length > 1 ? SWIPE_STYLE : undefined}
            {...lightboxSwipe}
          >
            {media[lightboxIndex]?.type === 'video' ? (
              <video
                ref={videoRef}
                key={media[lightboxIndex].src}
                controls
                autoPlay
                playsInline
                preload="metadata"
                className="max-h-[75vh] max-w-[90vw] w-full rounded-xl bg-black shadow-2xl"
              >
                <source src={media[lightboxIndex].src} type="video/mp4" />
                {language === 'cs'
                  ? 'Váš prohlížeč nepodporuje přehrávání videa.'
                  : language === 'it'
                  ? 'Il tuo browser non supporta la riproduzione video.'
                  : 'Your browser does not support video playback.'}
              </video>
            ) : (
              <PropertyImage
                key={lightboxIndex}
                src={srcAt(lightboxIndex)}
                alt={`${title} - Image ${lightboxIndex + 1}`}
                fill
                sizes="90vw"
                className="object-contain"
                priority={isLocalAsset(media[lightboxIndex]?.src)}
                onUpstreamError={() => markFailed(srcAt(lightboxIndex))}
              />
            )}
          </div>

          {media.length > 1 && (
            <button
              className="absolute right-4 top-1/2 -translate-y-1/2 z-10 flex h-12 w-12 items-center justify-center rounded-full bg-white text-gray-900 shadow-xl hover:bg-gray-100 active:scale-95 transition-all"
              onClick={(e) => { e.stopPropagation(); nextItem() }}
              aria-label="Next"
            >
              <ChevronRight className="h-7 w-7" />
            </button>
          )}

          {media.length > 1 && (
            <div
              className="absolute bottom-0 left-0 right-0 z-10 bg-black/60 px-4 py-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex gap-2 overflow-x-auto pb-1 justify-center">
                {media.map((item, idx) => (
                  <button
                    key={`${item.type}-${item.src}-${idx}`}
                    onClick={() => setLightboxIndex(idx)}
                    className={`relative flex-shrink-0 h-14 w-20 overflow-hidden rounded-sm transition-all duration-200 ${
                      idx === lightboxIndex
                        ? 'ring-2 ring-white scale-105 opacity-100'
                        : 'opacity-40 hover:opacity-70'
                    }`}
                  >
                    {item.type === 'video' ? (
                      <div className="absolute inset-0 flex items-center justify-center bg-slate-900">
                        <Play className="h-5 w-5 text-white fill-white" />
                      </div>
                    ) : (
                      <PropertyImage
                        src={srcAt(idx)}
                        alt={`${title} - ${idx + 1}`}
                        fill
                        sizes="80px"
                        onUpstreamError={() => markFailed(idx)}
                        className="object-cover"
                      />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      , document.body)}
    </>
  )
}

function InquiryForm({ propertyId, propertyTitle, language = 'en' }) {
  const tr = (key) => t(`forms.propertyInquiry.${key}`, language)

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    message: t('forms.propertyInquiry.defaultMessage', language)
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [submitError, setSubmitError] = useState('')

  useEffect(() => {
    const translatedDefaults = ['cs', 'en', 'it'].map((lang) =>
      t('forms.propertyInquiry.defaultMessage', lang)
    )
    setFormData((prev) => ({
      ...prev,
      message: !prev.message || translatedDefaults.includes(prev.message)
        ? tr('defaultMessage')
        : prev.message
    }))
  }, [language])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setIsSubmitting(true)
    setSubmitError('')

    try {
      const response = await fetch('/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listingId: propertyId,
          propertyTitle,
          ...formData,
          phone: formData.phone.trim(),
          attribution: readAttributionForSubmit()
        })
      })
      const result = await response.json().catch(() => null)

      // A stored inquiry is a success for the visitor even if the API reports
      // a problem with the notification e-mails.
      if ((response.ok && result?.success) || result?.inquirySaved === true) {
        trackLead({ type: 'property', email: formData.email, inquiryId: result?.inquiryId })
        setSubmitted(true)
      } else {
        throw new Error(result?.error || 'Failed to submit inquiry')
      }
    } catch (error) {
      console.error('Error submitting inquiry:', error)
      setSubmitError(tr('error'))
    } finally {
      setIsSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <Card id={INQUIRY_FORM_ID} className="scroll-mt-24" role="status">
        <CardContent className="p-6 text-center">
          <div className="text-slate-800 mb-2">
            <svg className="w-12 h-12 mx-auto" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
          </div>
          <h3 className="text-lg font-semibold mb-2">{tr('sentTitle')}</h3>
          <p className="text-gray-600">{tr('sentDescription')}</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card id={INQUIRY_FORM_ID} className="scroll-mt-24">
      <CardHeader>
        <CardTitle>{tr('title')}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="inquiry-name" className="text-sm font-medium mb-1 block">{tr('name')}</label>
            <Input
              id="inquiry-name"
              name="name"
              autoComplete="name"
              required
              value={formData.name}
              onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
              placeholder={tr('namePlaceholder')}
            />
          </div>
          <div>
            <label htmlFor="inquiry-email" className="text-sm font-medium mb-1 block">{tr('email')}</label>
            <Input
              id="inquiry-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              value={formData.email}
              onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
              placeholder={tr('emailPlaceholder')}
            />
          </div>
          <div>
            <label htmlFor="inquiry-phone" className="text-sm font-medium mb-1 block">
              {tr('phone')} <span className="font-normal text-gray-500">({tr('optional')})</span>
            </label>
            <Input
              id="inquiry-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={formData.phone}
              onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value }))}
              placeholder={tr('phonePlaceholder')}
            />
          </div>
          <div>
            <label htmlFor="inquiry-message" className="text-sm font-medium mb-1 block">{tr('message')}</label>
            <Textarea
              id="inquiry-message"
              name="message"
              required
              value={formData.message}
              onChange={(e) => setFormData(prev => ({ ...prev, message: e.target.value }))}
              placeholder={tr('messagePlaceholder')}
              rows={4}
            />
          </div>
          {submitError && (
            <p
              role="alert"
              data-testid="inquiry-error"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
            >
              {submitError}
            </p>
          )}
          <Button type="submit" className="w-full min-h-11" disabled={isSubmitting}>
            {isSubmitting ? tr('sending') : tr('send')}
          </Button>
          <p className="text-center text-sm text-gray-600" data-testid="inquiry-reassurance">
            {tr('reassurance')}
          </p>
          <FormPrivacyNotice language={language} purpose="property" />
        </form>
      </CardContent>
    </Card>
  )
}

export default function PropertyDetailClient({ initialProperty = null }) {
  const routeParams = useParams()
  const slugParam = Array.isArray(routeParams?.slug) ? routeParams.slug[0] : routeParams?.slug
  const [property, setProperty] = useState(initialProperty)
  const [loading, setLoading] = useState(!initialProperty)

  // Sync property state when server provides a new initialProperty (e.g. client-side
  // navigation between property pages — React reuses this component but useState
  // only captures the initial value; without this the gallery would show stale images).
  useEffect(() => {
    if (initialProperty) {
      setProperty(initialProperty)
    }
  }, [initialProperty])
  const [isFavorited, setIsFavorited] = useState(false)
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false)
  const [authModalPurpose, setAuthModalPurpose] = useState('favorite')
  const [user, setUser] = useState(null)
  // Server session is the source of truth (browser Supabase auth can hang).
  const { user: siteUser } = useSiteAuthUser()
  useEffect(() => {
    if (siteUser) setUser(siteUser)
  }, [siteUser])
  const [isUnlocked, setIsUnlocked] = useState(false)

  // Soft lock for exclusive listings, only when the flag is ON (default OFF).
  useEffect(() => {
    if (!EXCLUSIVE_GALLERY_LOCK_ENABLED) return
    setIsUnlocked(isListingUnlocked(slugParam))
  }, [slugParam])
  const [language, setLanguage] = useState('cs')
  const [currency, setCurrency] = useState('EUR')

  useEffect(() => {
    if (!initialProperty && slugParam) {
      loadProperty(slugParam)
    }

    // Load saved language preference
    const savedLanguage = localStorage.getItem('preferred-language')
    if (savedLanguage) {
      setLanguage(savedLanguage)
      document.documentElement.lang = savedLanguage
    }

    // Load saved currency preference
    const savedCurrency = localStorage.getItem('preferred-currency')
    if (savedCurrency) {
      setCurrency(savedCurrency)
    }


    // Listen for language and currency changes from Navigation component
    const handleLanguageChange = (e) => {
      setLanguage(e.detail)
      document.documentElement.lang = e.detail
    }
    
    const handleStorageChange = (e) => {
      if (e.key === 'preferred-language' && e.newValue) {
        setLanguage(e.newValue)
      }
      if (e.key === 'preferred-currency' && e.newValue) {
        setCurrency(e.newValue)
      }
    }
    
    window.addEventListener('languageChange', handleLanguageChange)
    window.addEventListener('storage', handleStorageChange)
    
    return () => {
      window.removeEventListener('languageChange', handleLanguageChange)
      window.removeEventListener('storage', handleStorageChange)
    }
  }, [slugParam])

  const loadProperty = async (slug) => {
    try {
      setLoading(true)
      
      // Try to fetch from Sanity API first
      try {
        const response = await fetch(`/api/properties/${slug}`)
        if (response.ok) {
          const sanityProperty = await response.json()
          const transformedProperty = transformPropertyForClient(sanityProperty)
          
          setProperty(transformedProperty)
          
          // Check favorite status if user is logged in
          if (user) {
            checkFavoriteStatus(transformedProperty._id)
          }
          
          setLoading(false)
          return
        }
      } catch (apiError) {
        console.log('Sanity API not available:', apiError)
      }
      
      // Property not found - setProperty remains null
    } catch (error) {
      console.error('Error loading property:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (user && property) {
      checkFavoriteStatus(property._id)
    }
  }, [user, property])

  const checkFavoriteStatus = async (propertyId) => {
    try {
      const response = await fetch('/api/favorites')
      if (response.ok) {
        const favorites = await response.json()
        const ids = await flushPendingFavorites(favorites.map(f => f.listingId))
        setIsFavorited(ids.has(propertyId))
      }
    } catch (error) {
      console.error('Error checking favorite status:', error)
    }
  }

  const handleFavorite = async () => {
    let currentUser = user
    if (!currentUser) {
      currentUser = await loadSiteAuthUser({ force: true }).catch(() => null)
      if (currentUser) setUser(currentUser)
    }
    if (!currentUser) {
      if (property?._id) rememberPendingFavorite(property._id)
      setAuthModalPurpose('favorite')
      setIsAuthModalOpen(true)
      return
    }

    try {
      const response = await fetch('/api/favorites/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listingId: property._id })
      })
      
      if (response.ok) {
        const result = await response.json()
        setIsFavorited(result.favorited)
      }
    } catch (error) {
      console.error('Error toggling favorite:', error)
    }
  }

  const formatPrice = (price) => {
    return formatPriceUtil(price, currency, language)
  }

  const handleAuthSuccess = (authUser) => {
    setUser(authUser)
    setIsAuthModalOpen(false)
    if (property?._id) {
      checkFavoriteStatus(property._id)
    }
  }

  const handleCurrencyChange = (newCurrency) => {
    setCurrency(newCurrency)
    localStorage.setItem('preferred-currency', newCurrency)
  }

  const handleShare = async () => {
    const url = window.location.href
    const title = property?.title || property?.name || 'Property'
    if (navigator.share) {
      try {
        await navigator.share({ title, url })
      } catch (err) {
        if (err.name !== 'AbortError') {
          await navigator.clipboard.writeText(url)
        }
      }
    } else {
      await navigator.clipboard.writeText(url)
    }
  }

  // Helper function to get localized text
  const getLocalizedText = (field, fallback = 'Not specified') => {
    if (field === null || field === undefined || field === '') return fallback
    if (typeof field === 'string' || typeof field === 'number' || typeof field === 'boolean') {
      return String(field)
    }
    if (typeof field !== 'object') return fallback

    const candidates = [
      field[language],
      field.en,
      field.it,
      field.cs,
      ...Object.values(field)
    ]

    for (const candidate of candidates) {
      if (candidate === null || candidate === undefined || candidate === '') continue
      if (typeof candidate === 'string' || typeof candidate === 'number' || typeof candidate === 'boolean') {
        return String(candidate)
      }
      if (typeof candidate === 'object' && candidate !== field) {
        const resolved = getLocalizedText(candidate, '')
        if (resolved) return resolved
      }
    }

    return fallback
  }

  if (loading) {
    return (
    <div className="site-page min-h-screen bg-[#f7f4ed] flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">
            {language === 'cs' ? 'Načítání nemovitosti...' : language === 'it' ? 'Caricamento proprietà...' : 'Loading property...'}
          </p>
        </div>
      </div>
    )
  }

  if (!property) {
    return (
    <div className="site-page min-h-screen bg-[#f7f4ed] flex items-center justify-center">
      <div className="text-center">
        <h1 className="text-2xl font-bold mb-4">
            {language === 'cs' ? 'Nemovitost nenalezena' : language === 'it' ? 'Proprietà non trovata' : 'Property Not Found'}
          </h1>
          <p className="text-gray-600 mb-4">
            {language === 'cs' ? 'Nemovitost, kterou hledáte, neexistuje.' : 
             language === 'it' ? 'La proprietà che stai cercando non esiste.' : 
             'The property you\'re looking for doesn\'t exist.'}
          </p>
          <Link href="/properties">
            <Button>
              {language === 'cs' ? 'Procházet všechny nemovitosti' : 
               language === 'it' ? 'Sfoglia tutte le proprietà' : 
               'Browse All Properties'}
            </Button>
          </Link>
        </div>
      </div>
    )
  }

  // Flag OFF (default): galleryLocked is always false and the gallery is unchanged.
  const galleryLocked = shouldLockExclusive({
    enabled: EXCLUSIVE_GALLERY_LOCK_ENABLED,
    property,
    user,
    unlocked: isUnlocked
  })
  const publicGallery = getPublicGallery(property.images || [], property.videoUrl, galleryLocked)
  const lockCopy = getExclusiveLockCopy(language)
  const handleUnlockEmail = () => {
    rememberUnlockedListing(slugParam)
    setIsUnlocked(true)
  }

  const specifications = property.specifications || {}
  const localizedAddress = getLocalizedText(property.location?.address, '')
  const localizedCity = getLocalizedText(property.location?.city?.name, '')
  const fallbackLocation = language === 'cs'
    ? 'Lokalita neuvedena'
    : language === 'it'
    ? 'Posizione non specificata'
    : 'Location not specified'
  const locationText = localizedAddress || localizedCity || fallbackLocation
  const hasLocation = Boolean(localizedAddress || localizedCity)
  const mapsQuery = hasLocation
    ? [localizedAddress, localizedCity, 'Italy']
        .filter((value, index, array) => value && array.indexOf(value) === index)
        .join(', ')
    : ''
  const googleMapsUrl = mapsQuery
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`
    : ''

  return (
    <div className="site-page min-h-screen bg-[#f7f4ed]">
      <Navigation />

      <div className="container mx-auto px-4 sm:px-6 pt-[6.25rem] pb-8 sm:pt-28 md:pb-16 lg:pt-32 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-8">
            {/* Property Header */}
            <div>
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between mb-4 gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 mb-3">
                    <Link href="/properties" className="inline-flex items-center gap-1.5 py-1 text-sm font-semibold text-[#0e152e] hover:text-[#c78b5a]">
                      <ArrowLeft className="h-4 w-4" />
                      {language === 'cs' ? 'Zpět na nemovitosti' : language === 'it' ? 'Torna alle proprietà' : 'Back to Properties'}
                    </Link>
                    <span aria-hidden="true" className="hidden h-4 w-px bg-[#0e152e]/15 sm:mx-1 sm:block" />
                    <Badge variant="secondary" className="capitalize">
                      {getPropertyTypeLabel(property.propertyType, language)}
                    </Badge>
                    {property.featured && (
                      <Badge className="bg-yellow-500 hover:bg-yellow-600">
                        {language === 'cs' ? 'Doporučeno' : language === 'it' ? 'In evidenza' : 'Featured'}
                      </Badge>
                    )}
                    {property.isNew && (
                      <Badge className="bg-red-600 hover:bg-red-700 text-white shadow-sm">
                        {getNewPropertyLabel(language)}
                      </Badge>
                    )}
                    {property.noAgency && (
                      <Badge className="bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm">
                        {getNoAgencyLabel(language)}
                      </Badge>
                    )}
                    <Badge variant="outline" className="capitalize">
                      {property.status === 'available' 
                        ? (language === 'cs' ? 'Dostupné' : language === 'it' ? 'Disponibile' : 'Available')
                        : property.status === 'reserved'
                        ? (language === 'cs' ? 'Rezervováno' : language === 'it' ? 'Riservato' : 'Reserved')
                        : property.status === 'sold' || property.status === 'withdrawn'
                        ? getStatusLabel(property.status, language)
                        : getLocalizedText(property.status, '')
                      }
                    </Badge>
                  </div>
                  <h1 className="font-bold mb-2 text-2xl sm:text-3xl leading-tight">
                    {getLocalizedText(property.title, 'Untitled Property')}
                  </h1>
                  <div className="flex items-center text-gray-600">
                    <MapPin className="h-4 w-4 mr-1 shrink-0" />
                    {googleMapsUrl ? (
                      <a
                        href={googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline decoration-dotted underline-offset-2 hover:text-blue-600 transition-colors"
                      >
                        {locationText}
                      </a>
                    ) : (
                      <span>{locationText}</span>
                    )}
                  </div>
                </div>
                <div className="sm:text-right shrink-0">
                  <div className="mb-2 text-2xl font-bold text-[#8e5636] sm:text-3xl">
                    {formatPrice(property.price)}
                  </div>
                  <div className="mb-3 inline-flex rounded-full bg-white p-1 shadow-[0_8px_24px_rgba(14,21,46,0.06)]">
                    {['EUR', 'CZK'].map((cur) => (
                      <button
                        key={cur}
                        type="button"
                        onClick={() => handleCurrencyChange(cur)}
                        className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
                          currency === cur ? 'bg-[#1b2642] text-white' : 'text-[#0e152e]'
                        }`}
                      >
                        {cur}
                      </button>
                    ))}
                  </div>
                  <div className="mb-3">
                    <Button
                      asChild
                      className="min-h-11 w-full bg-[#1b2642] px-6 text-base font-semibold text-white hover:bg-[#243056] sm:w-auto"
                    >
                      <a
                        href={`#${INQUIRY_FORM_ID}`}
                        data-testid="interested-button"
                        onClick={(event) => {
                          trackClientEvent('inquiry_cta_click', { location: 'price' })
                          scrollToInquiryForm(event)
                        }}
                      >
                        {t('forms.propertyInquiry.interested', language)}
                      </a>
                    </Button>
                  </div>
                  <div className="flex items-center sm:justify-end gap-2 flex-wrap">
                    <Button variant="outline" size="sm" onClick={handleShare}>
                      <Share2 className="h-4 w-4 mr-1" />
                      {language === 'cs' ? 'Sdílet' : language === 'it' ? 'Condividi' : 'Share'}
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleFavorite}>
                      <Heart className={`h-4 w-4 mr-1 ${isFavorited ? 'fill-red-500 text-red-500' : ''}`} />
                      {isFavorited 
                        ? (language === 'cs' ? 'Uloženo' : language === 'it' ? 'Salvato' : 'Saved')
                        : (language === 'cs' ? 'Uložit' : language === 'it' ? 'Salva' : 'Save')
                      }
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {/* Image Gallery */}
            <MediaGallery 
              images={publicGallery.images}
              videoUrl={publicGallery.videoUrl}
              title={getLocalizedText(property.title, 'Property')} 
              status={property.status}
              language={language}
              isNew={property.isNew}
              noAgency={property.noAgency}
            />
            {galleryLocked && (publicGallery.hiddenPhotoCount > 0 || publicGallery.hiddenVideo) && (
              <div className="mt-3 flex flex-col items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between" data-testid="exclusive-gallery-lock">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{lockCopy.unlockTitle}</p>
                  <p className="text-sm text-slate-600">{lockCopy.unlockHint}</p>
                </div>
                <Button
                  type="button"
                  onClick={() => {
                    setAuthModalPurpose('unlock')
                    setIsAuthModalOpen(true)
                  }}
                >
                  <Lock className="h-4 w-4 mr-2" />
                  {lockCopy.unlockButton}
                  {publicGallery.hiddenPhotoCount > 0 ? ` (${publicGallery.hiddenPhotoCount})` : ''}
                </Button>
              </div>
            )}

            {/* Property Details */}
            <div className="flex flex-wrap gap-y-2 divide-x divide-[#0e152e]/10 border-y border-[#0e152e]/10 py-3 md:py-4">
              {[
                { icon: Home, value: getLocalizedText(specifications.rooms || specifications.bedrooms, '0'), label: language === 'cs' ? 'Místnosti' : language === 'it' ? 'Locali' : 'Rooms' },
                { icon: Bed, value: getLocalizedText(specifications.bedrooms, '0'), label: language === 'cs' ? 'Ložnice' : language === 'it' ? 'Camere' : 'Bedrooms' },
                { icon: Bath, value: getLocalizedText(specifications.bathrooms, '0'), label: language === 'cs' ? 'Koupelny' : language === 'it' ? 'Bagni' : 'Bathrooms' },
                { icon: Square, value: getLocalizedText(specifications.squareFootage, '0'), label: 'm²' },
                ...(specifications.parking
                  ? [{ icon: Car, value: getLocalizedText(specifications.parking, ''), label: language === 'cs' ? 'Parkování' : language === 'it' ? 'Parcheggio' : 'Parking' }]
                  : []),
              ].map(({ icon: Icon, value, label }) => (
                <div key={label} className="flex min-w-max flex-1 flex-col items-center px-0.5 text-center sm:px-3">
                  <div className="flex items-center gap-1 sm:gap-1.5">
                    <Icon className="h-[18px] w-[18px] shrink-0 text-[#c78b5a]" aria-hidden="true" />
                    <span className="text-lg font-bold leading-tight text-[#0e152e] sm:text-xl md:text-2xl">{value}</span>
                  </div>
                  <div className="mt-0.5 whitespace-nowrap text-[15px] text-[#0e152e]/65 sm:text-sm">{label}</div>
                </div>
              ))}
            </div>

            {/* Description */}
            <Card>
              <CardHeader>
                <CardTitle>
                  {language === 'cs' ? 'Popis' : language === 'it' ? 'Descrizione' : 'Description'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700 leading-relaxed whitespace-pre-line">
                  {getLocalizedText(property.description, 'No description available.')}
                </p>
              </CardContent>
            </Card>

            {/* Amenities */}
            {property.amenities && property.amenities.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>
                    {language === 'cs' ? 'Vybavení a vlastnosti' : language === 'it' ? 'Servizi e Caratteristiche' : 'Amenities & Features'}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="grid grid-cols-1 gap-x-10 gap-y-2.5 sm:grid-cols-2">
                    {property.amenities.map((amenity, index) => (
                      <li key={index} className="flex items-baseline gap-2.5 text-base leading-snug text-[#0e152e]/85">
                        <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 -translate-y-0.5 rounded-full bg-[#c78b5a]" />
                        <span>{getLocalizedText(amenity.name)}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}

            {/* Property Details */}
            <Card>
              <CardHeader>
                <CardTitle>
                  {language === 'cs' ? 'Detail nemovitosti' : language === 'it' ? 'Dettagli Proprietà' : 'Property Details'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-6">
                  {specifications.yearBuilt && (
                    <div>
                      <span className="text-sm text-gray-600">
                        {language === 'cs' ? 'Rok výstavby:' : language === 'it' ? 'Anno di costruzione:' : 'Year Built:'}
                      </span>
                      <span className="ml-2 font-medium">{getLocalizedText(specifications.yearBuilt, '')}</span>
                    </div>
                  )}
                  {specifications.renovated && (
                    <div>
                      <span className="text-sm text-gray-600">
                        {language === 'cs' ? 'Rekonstrukce:' : language === 'it' ? 'Ristrutturato:' : 'Renovated:'}
                      </span>
                      <span className="ml-2 font-medium">{getLocalizedText(specifications.renovated, '')}</span>
                    </div>
                  )}
                  {specifications.lotSize && (
                    <div>
                      <span className="text-sm text-gray-600">
                        {language === 'cs' ? 'Velikost pozemku:' : language === 'it' ? 'Dimensione lotto:' : 'Lot Size:'}
                      </span>
                      <span className="ml-2 font-medium">{Number(specifications.lotSize).toLocaleString(language === 'cs' ? 'cs-CZ' : language === 'it' ? 'it-IT' : 'en-US')} m²</span>
                    </div>
                  )}
                  <div>
                    <span className="text-sm text-gray-600">
                      {language === 'cs' ? 'Typ nemovitosti:' : language === 'it' ? 'Tipo di proprietà:' : 'Property Type:'}
                    </span>
                    <span className="ml-2 font-medium">{getPropertyTypeLabel(property.propertyType, language)}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Inquiry Form */}
            <InquiryForm 
              propertyId={property._id} 
              propertyTitle={getLocalizedText(property.title)}
              language={language}
            />

            {/* Developer Info */}
            {property.developer && (
              <Card>
                <CardHeader>
                  <CardTitle>
                    {language === 'cs' ? 'Nabízí' : language === 'it' ? 'Offerto da' : 'Listed By'}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <h4 className="font-semibold">{getLocalizedText(property.developer.name, '')}</h4>
                    {property.developer.contact && (
                      <div className="space-y-2">
                        {property.developer.contact.phone && (
                          <div className="flex items-center space-x-2 text-sm">
                            <Phone className="h-4 w-4 text-gray-600" />
                            <span>{getLocalizedText(property.developer.contact.phone, '')}</span>
                          </div>
                        )}
                        {property.developer.contact.email && (
                          <div className="flex items-center space-x-2 text-sm">
                            <Mail className="h-4 w-4 text-gray-600" />
                            <span>{getLocalizedText(property.developer.contact.email, '')}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Quick Actions - Hidden for now
            <Card>
              <CardHeader>
                <CardTitle>
                  {language === 'cs' ? 'Rychlé akce' : language === 'it' ? 'Azioni Rapide' : 'Quick Actions'}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Button className="w-full">
                  <Calendar className="h-4 w-4 mr-2" />
                  {language === 'cs' ? 'Naplánovat prohlídku' : language === 'it' ? 'Pianifica Visita' : 'Schedule Viewing'}
                </Button>
                <Button variant="outline" className="w-full">
                  {language === 'cs' ? 'Požádat o virtuální prohlídku' : language === 'it' ? 'Richiedi Tour Virtuale' : 'Request Virtual Tour'}
                </Button>
                <Button variant="outline" className="w-full">
                  {language === 'cs' ? 'Vypočítat hypotéku' : language === 'it' ? 'Calcola Mutuo' : 'Calculate Mortgage'}
                </Button>
              </CardContent>
            </Card>
            */}
          </div>
        </div>
      </div>

      <Footer language={language} />

      <MobileContactBar
        language={language}
        whatsappText={t('forms.contactBar.whatsappProperty', language)
          .replace('{title}', getLocalizedText(property.title))
          .replace('{url}', `${SITE_ORIGIN}/properties/${slugParam}`)}
        inquiryHref={`#${INQUIRY_FORM_ID}`}
        onInquiryClick={scrollToInquiryForm}
      />

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
        onEmailSubmitted={authModalPurpose === 'unlock' ? handleUnlockEmail : undefined}
        defaultTab="signup"
        language={language}
        title={authModalPurpose === 'unlock' ? lockCopy.unlockTitle : t('auth.loginRequired', language)}
        message={authModalPurpose === 'unlock' ? lockCopy.unlockHint : t('auth.favoriteLoginMessage', language)}
      />
    </div>
  )
}
