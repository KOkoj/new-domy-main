'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Maximize2, Minimize2, Pause, Play, Volume2, VolumeX } from 'lucide-react'
import styles from './HeroVideoWidget.module.css'

// Temporary stand-in clip until a real Domy / Lucie video exists. Swap these two paths only.
export const HERO_VIDEO_SRC = '/hero-video-italy.mp4'
export const HERO_VIDEO_POSTER = '/hero-video-italy.jpg'

const LABELS = {
  cs: { label: 'Jak to funguje', open: 'Zvětšit video: Jak to funguje', minimize: 'Minimalizovat video', play: 'Přehrát', pause: 'Pozastavit', mute: 'Vypnout zvuk', unmute: 'Zapnout zvuk', cta: 'Napište nám' },
  it: { label: 'Come funziona', open: 'Ingrandisci il video: Come funziona', minimize: 'Riduci il video', play: 'Riproduci', pause: 'Pausa', mute: 'Disattiva audio', unmute: 'Attiva audio', cta: 'Scriveteci' },
  en: { label: 'How it works', open: 'Enlarge video: How it works', minimize: 'Minimise video', play: 'Play', pause: 'Pause', mute: 'Mute', unmute: 'Unmute', cta: 'Write to us' },
}

// Hover-capable desktop pointers get the hover preview; touch keeps the muted loop in the card.
const canHoverPlay = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches

// Vertical (9:16) story widget in the bottom-right corner of the hero.
export default function HeroVideoWidget({ language = 'cs' }) {
  const t = LABELS[language] || LABELS.cs
  const rootRef = useRef(null)
  const backdropRef = useRef(null)
  const videoRef = useRef(null)
  const openRef = useRef(null)
  const minimizeRef = useRef(null)
  const moveFocus = useRef(false)
  const [expanded, setExpanded] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(true)
  const [hovered, setHovered] = useState(false)
  const hoveredRef = useRef(false)

  // The same <video> stays mounted in both states, so the playback position carries over.
  // Collapsed on a mouse device, the card rests on a still frame and only plays while hovered (see the pointer handlers);
  // on touch devices it keeps playing muted in the card, as before. Reduced motion: never plays on its own.
  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (expanded) {
      v.muted = false
      setMuted(false)
      v.play().catch(() => {})
    } else {
      v.muted = true
      setMuted(true)
      // Minimised under a resting mouse: carries on as the hover preview; otherwise back to the still frame.
      const hoverPlay = canHoverPlay()
      if (reduce || (hoverPlay && !hoveredRef.current)) v.pause()
      else v.play().catch(() => {})
    }
  }, [expanded])

  // Hover preview on the collapsed card: muted playback while the mouse is over it, paused on the current frame when it leaves.
  const onPointerEnter = (e) => {
    if (e.pointerType !== 'mouse') return
    hoveredRef.current = true
    setHovered(true)
    const v = videoRef.current
    if (expanded || !v || !canHoverPlay() || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    v.muted = true
    v.play().catch(() => {})
  }
  const onPointerLeave = (e) => {
    if (e.pointerType !== 'mouse') return
    hoveredRef.current = false
    setHovered(false)
    if (!expanded && canHoverPlay()) videoRef.current?.pause()
  }

  // The card button and the minimise button replace each other, so keyboard focus follows the switch.
  const toggleExpanded = (next, { focus = true } = {}) => {
    moveFocus.current = focus
    setExpanded(next)
  }

  useEffect(() => {
    if (moveFocus.current) (expanded ? minimizeRef : openRef).current?.focus({ preventScroll: true })
    moveFocus.current = false
    if (!expanded) return
    const onKey = (e) => { if (e.key === 'Escape') toggleExpanded(false) }
    // A press anywhere outside the player minimises it too; the press itself still does what it was aimed at.
    const onPointer = (e) => {
      // The backdrop closes on click, so the same press cannot activate the page underneath.
      if (backdropRef.current?.contains(e.target)) return
      if (!rootRef.current?.contains(e.target)) toggleExpanded(false, { focus: false })
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [expanded])

  const togglePlay = () => {
    const v = videoRef.current
    if (!v) return
    if (v.paused) v.play().catch(() => {})
    else v.pause()
  }

  const toggleMute = () => {
    const v = videoRef.current
    if (!v) return
    v.muted = !v.muted
    setMuted(v.muted)
  }

  return (
    <>
      <div
        ref={backdropRef}
        onClick={(e) => {
          e.stopPropagation()
          toggleExpanded(false)
        }}
        className={[styles.backdrop, expanded ? styles.backdropOpen : ''].filter(Boolean).join(' ')}
        aria-hidden="true"
        data-testid="hero-video-backdrop"
        data-video-open={expanded ? 'true' : 'false'}
      />
      <div
        className={[styles.hoverZone, expanded ? styles.hoverExpanded : ''].filter(Boolean).join(' ')}
        data-testid="hero-video-hover-zone"
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        onClick={(e) => {
        if (!expanded && e.target === e.currentTarget) toggleExpanded(true)
        }}
      >
    <div
      ref={rootRef}
      className={`${styles.widget} ${expanded ? styles.expanded : ''}`}
      data-testid="hero-video-widget"
      data-expanded={expanded ? 'true' : 'false'}
      data-previewing={!expanded && hovered && playing ? 'true' : 'false'}
      data-language={language}
    >
      <div className={styles.clip}>
        <video
          ref={videoRef}
          className={styles.video}
          src={HERO_VIDEO_SRC}
          poster={HERO_VIDEO_POSTER}
          muted
          loop
          playsInline
          preload="metadata"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />
      </div>

      {!expanded && (
        <>
          <button ref={openRef} type="button" className={styles.openArea} onClick={() => toggleExpanded(true)} aria-label={t.open} data-testid="hero-video-open">
            <span className={styles.play}><Play strokeWidth={0} aria-hidden="true" /></span>
            <span className={styles.label}>{t.label}</span>
            <span className={styles.expandHint}><Maximize2 strokeWidth={2} aria-hidden="true" /></span>
          </button>
        </>
      )}

      {expanded && (
        <div className={styles.controls}>
          <div className={styles.topBar}>
            <button type="button" className={styles.iconButton} onClick={togglePlay} aria-label={playing ? t.pause : t.play}>
              {playing ? <Pause strokeWidth={2} aria-hidden="true" /> : <Play strokeWidth={2} aria-hidden="true" />}
            </button>
            <button type="button" className={styles.iconButton} onClick={toggleMute} aria-label={muted ? t.unmute : t.mute}>
              {muted ? <VolumeX strokeWidth={2} aria-hidden="true" /> : <Volume2 strokeWidth={2} aria-hidden="true" />}
            </button>
            <button ref={minimizeRef} type="button" className={`${styles.iconButton} ${styles.minimize}`} onClick={() => toggleExpanded(false)} aria-label={t.minimize} data-testid="hero-video-minimize">
              <Minimize2 strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <div className={styles.bottomBar}>
            <Link href="/contact" className={styles.cta} data-testid="hero-video-cta">
              {t.cta}
              <span className={styles.ctaArrow}><ArrowRight strokeWidth={2} aria-hidden="true" /></span>
            </Link>
          </div>
        </div>
      )}
    </div>
      </div>
    </>
  )
}
