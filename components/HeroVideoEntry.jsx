'use client'

import { Play } from 'lucide-react'
import { HERO_SERIES, HERO_SERIES_NEWEST } from './heroVideoSeries'
import styles from '../app/HomeHero.module.css'

const TEXT = {
  cs: 'Nový díl s Lucií Benešovou',
  it: 'Nuova puntata con Lucie Benešová',
  en: 'New episode with Lucie Benešová',
}

export default function HeroVideoEntry({ language = 'cs' }) {
  const latest = HERO_SERIES[HERO_SERIES_NEWEST]
  return (
    <button
      type="button"
      className={styles.videoEntry}
      data-testid="hero-video-entry"
      onClick={(e) => {
        const trigger = e.currentTarget
        trigger.closest('[data-testid="hero-section"]')?.dispatchEvent(
          new CustomEvent('hero-video-open-compact', { detail: { trigger } })
        )
      }}
    >
      <img className={styles.videoEntryThumb} src={latest.poster} alt="" width={44} height={44} decoding="async" />
      <span className={styles.videoEntryText}>{TEXT[language] || TEXT.cs}</span>
      <span className={styles.videoEntryPlay} aria-hidden="true">
        <Play size={14} strokeWidth={1.8} fill="currentColor" />
      </span>
    </button>
  )
}
