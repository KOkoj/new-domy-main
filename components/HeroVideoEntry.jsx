'use client'

import { useEffect, useRef, useState } from 'react'
import { Play } from 'lucide-react'
import { HERO_SERIES, HERO_SERIES_NEWEST } from './heroVideoSeries'
import { getHeroIntro, onHeroIntro, HERO_TIMELINE } from '@/lib/heroIntro'
import styles from '../app/HomeHero.module.css'

const TEXT = {
  cs: 'Nový díl s Lucií Benešovou',
  it: 'Nuova puntata con Lucie Benešová',
  en: 'New episode with Lucie Benešová',
}

export default function HeroVideoEntry({ language = 'cs' }) {
  const latest = HERO_SERIES[HERO_SERIES_NEWEST]
  const [shown, setShown] = useState(false)
  const entryRef = useRef(null)

  useEffect(() => {
    const entry = entryRef.current
    const hero = entry?.closest('[data-testid="hero-section"]')
    const title = hero?.querySelector('[data-testid="hero-title"]')
    if (!entry || !title) return undefined
    const landscape = window.matchMedia('(max-width: 639px) and (max-height: 480px)')
    const place = () => {
      if (!landscape.matches) {
        entry.style.removeProperty('top')
        return
      }
      const card = entry.offsetParent || entry.parentElement
      entry.style.top = (title.getBoundingClientRect().top - card.getBoundingClientRect().top - entry.offsetHeight - 16) + 'px'
    }
    const observer = new ResizeObserver(place)
    observer.observe(entry.parentElement)
    observer.observe(title)
    window.addEventListener('resize', place)
    landscape.addEventListener('change', place)
    place()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
      landscape.removeEventListener('change', place)
    }
  }, [language])

  useEffect(() => {
    let timer = 0
    const show = () => {
      window.clearTimeout(timer)
      setShown(true)
    }
    const sync = () => {
      const intro = getHeroIntro()
      if (intro.status === 'skipped') show()
      else if (intro.status === 'started') {
        window.clearTimeout(timer)
        timer = window.setTimeout(show, Math.max(0, HERO_TIMELINE.video - (performance.now() - intro.at)))
      }
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onPreference = () => {
      if (reduce.matches && getHeroIntro().status !== 'pending') show()
    }
    const off = onHeroIntro(sync)
    const fallback = window.setTimeout(show, HERO_TIMELINE.loaderMax + HERO_TIMELINE.loaderExit + HERO_TIMELINE.video + 5000)
    reduce.addEventListener('change', onPreference)
    sync()
    return () => {
      off()
      window.clearTimeout(timer)
      window.clearTimeout(fallback)
      reduce.removeEventListener('change', onPreference)
    }
  }, [])

  return (
    <button
      ref={entryRef}
      type="button"
      className={styles.videoEntry}
      data-testid="hero-video-entry"
      data-shown={shown ? 'true' : 'false'}
      onClick={(e) => {
        const trigger = e.currentTarget
        trigger.closest('[data-testid="hero-section"]')?.dispatchEvent(
          new CustomEvent('hero-video-open-compact', { detail: { trigger } })
        )
      }}
    >
      <span className={styles.videoEntryImage}>
        <img className={styles.videoEntryThumb} src={latest.poster} alt="" width={36} height={36} decoding="async" />
        <span className={styles.videoEntryPlay} aria-hidden="true">
          <Play size={9} strokeWidth={1.5} fill="currentColor" />
        </span>
      </span>
      <span className={styles.videoEntryText}>{TEXT[language] || TEXT.cs}</span>
    </button>
  )
}
