'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Pause, Play, Volume2, VolumeX, X } from 'lucide-react'
import styles from './HeroVideoWidget.module.css'

// Temporary stand-in clip until a real Domy / Lucie video exists. Swap these two paths only.
export const HERO_VIDEO_SRC = '/hero-video-italy.mp4'
export const HERO_VIDEO_POSTER = '/hero-video-italy.jpg'

const STORAGE_KEY = 'domy-hero-video-closed'

const LABELS = {
  cs: { label: 'Jak to funguje', open: 'Přehrát video: Jak to funguje', close: 'Zavřít video', play: 'Přehrát', pause: 'Pozastavit', mute: 'Vypnout zvuk', unmute: 'Zapnout zvuk', cta: 'Napište nám' },
  it: { label: 'Come funziona', open: 'Riproduci il video: Come funziona', close: 'Chiudi il video', play: 'Riproduci', pause: 'Pausa', mute: 'Disattiva audio', unmute: 'Attiva audio', cta: 'Scriveteci' },
  en: { label: 'How it works', open: 'Play video: How it works', close: 'Close video', play: 'Play', pause: 'Pause', mute: 'Mute', unmute: 'Unmute', cta: 'Write to us' },
}

// Vertical (9:16) story widget in the bottom-right corner of the hero.
export default function HeroVideoWidget({ language = 'cs' }) {
  const t = LABELS[language] || LABELS.cs
  const rootRef = useRef(null)
  const videoRef = useRef(null)
  const moveFocus = useRef(false)
  const [hidden, setHidden] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(true)

  useEffect(() => {
    try { if (window.sessionStorage.getItem(STORAGE_KEY) === '1') setHidden(true) } catch {}
  }, [])

  useEffect(() => {
    const v = videoRef.current
    if (!v || hidden) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (expanded) {
      v.muted = false
      setMuted(false)
      v.play().catch(() => {})
    } else {
      v.muted = true
      setMuted(true)
      if (reduce) v.pause()
      else v.play().catch(() => {})
    }
  }, [expanded, hidden])

  // The open button and the player controls replace each other, so keyboard focus follows the switch.
  const toggleExpanded = (next) => {
    moveFocus.current = true
    setExpanded(next)
  }

  useEffect(() => {
    if (moveFocus.current) rootRef.current?.querySelector('button')?.focus({ preventScroll: true })
    moveFocus.current = false
    if (!expanded) return
    const onKey = (e) => { if (e.key === 'Escape') toggleExpanded(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [expanded])

  const close = () => {
    setExpanded(false)
    setHidden(true)
    try { window.sessionStorage.setItem(STORAGE_KEY, '1') } catch {}
  }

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

  if (hidden) return null

  return (
    <div
      ref={rootRef}
      className={`${styles.widget} ${expanded ? styles.expanded : ''}`}
      data-testid="hero-video-widget"
      data-expanded={expanded ? 'true' : 'false'}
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
          <button type="button" className={styles.openArea} onClick={() => toggleExpanded(true)} aria-label={t.open} data-testid="hero-video-open">
            <span className={styles.play}><Play strokeWidth={0} aria-hidden="true" /></span>
            <span className={styles.label}>{t.label}</span>
          </button>
          <button type="button" className={styles.closeSmall} onClick={close} aria-label={t.close} data-testid="hero-video-close">
            <X strokeWidth={1.5} aria-hidden="true" />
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
            <button type="button" className={`${styles.iconButton} ${styles.closeBig}`} onClick={close} aria-label={t.close} data-testid="hero-video-close">
              <X strokeWidth={2} aria-hidden="true" />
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
  )
}
