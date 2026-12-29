'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import styles from './HeroParallaxPhoto.module.css'

// The hero photo split into four depth layers, far to near. As the hero scrolls out, the far layers
// lag and the near ones lead. The shift amounts per
// breakpoint, and the clamps that keep every layer edge out of view, live in app/HomeHero.module.css.

const WIDTHS = [1280, 1920, 2560]
const LAYERS = [0, 1, 2, 3].map((n) => ({
  avif: WIDTHS.map((w) => `/hero-parallax/layer-${n}-${w}.avif ${w}w`).join(', '),
  webp: WIDTHS.map((w) => `/hero-parallax/layer-${n}-${w}.webp ${w}w`).join(', '),
  src: `/hero-parallax/layer-${n}-1920.webp`,
}))
const SIZES = '150vw'
const ALT = 'Mlha a dům v toskánské krajině'

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

// The far layers settle first and the foreground last. Total duration: 3 seconds.
const INTRO = [
  { delay: 0, duration: 2250 },
  { delay: 250, duration: 2250 },
  { delay: 500, duration: 2250 },
  { delay: 750, duration: 2250 },
]
const INTRO_TOTAL = Math.max(...INTRO.map(({ delay, duration }) => delay + duration))
// Module state survives client-side navigation, so the intro plays only once per full page load.
const introSession = { claimed: false, done: false, start: null, owner: null }

function useReducedMotion() {
  // Static until mounted, so the server render and the first client render match.
  const [reduced, setReduced] = useState(true)
  useEffect(() => {
    const query = window.matchMedia(REDUCED_MOTION)
    const update = () => setReduced(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return reduced
}

// Gentle ease-out, cubic-bezier(0.3, 0.6, 0.5, 1). The steeper expo curve would rush the opening.
function introEase(x) {
  if (x <= 0) return 0
  if (x >= 1) return 1
  const curve = (u, p1, p2) => 3 * (1 - u) * (1 - u) * u * p1 + 3 * (1 - u) * u * u * p2 + u * u * u
  let lo = 0
  let hi = 1
  for (let k = 0; k < 20; k++) {
    const mid = (lo + hi) / 2
    if (curve(mid, 0.3, 0.5) < x) lo = mid
    else hi = mid
  }
  return curve((lo + hi) / 2, 0.6, 1)
}

export default function HeroParallaxPhoto() {
  const rootRef = useRef(null)
  const reduced = useReducedMotion()

  // The server-rendered CSS already places the layers at the intro's starting positions.
  // CSS adds these values to scroll movement, so scrolling mid-intro never jumps.
  useIsoLayoutEffect(() => {
    const root = rootRef.current
    const frame = root?.parentElement
    if (!root || !frame) return undefined
    const query = window.matchMedia(REDUCED_MOTION)
    let raf = 0
    let timer = 0
    let disposed = false
    let begun = false
    const cleanupImages = []

    const setAll = (value) => {
      for (let n = 0; n < 4; n++) frame.style.setProperty('--hero-i' + n, value)
    }
    const finish = () => {
      introSession.claimed = true
      introSession.done = true
      if (raf) cancelAnimationFrame(raf)
      raf = 0
      clearTimeout(timer)
      root.dataset.intro = 'done'
      setAll('0')
    }

    // React Strict Mode reattaches the same element; a different mount must not replay the intro.
    const resuming = introSession.claimed && !introSession.done && introSession.owner === root
    if (query.matches || (introSession.claimed && !resuming)) {
      root.dataset.intro = 'done'
      setAll('0')
      if (query.matches) {
        introSession.claimed = true
        introSession.done = true
      }
      return undefined
    }

    introSession.claimed = true
    introSession.owner = root

    const remaining = (n, elapsed) => {
      const { delay, duration } = INTRO[n]
      const t = Math.min(1, Math.max(0, (elapsed - delay) / duration))
      return 1 - introEase(t)
    }

    const tick = (time) => {
      if (disposed) return
      if (introSession.start === null) introSession.start = time
      const elapsed = Math.max(0, time - introSession.start)
      if (elapsed >= INTRO_TOTAL) {
        finish()
        return
      }
      for (let n = 0; n < 4; n++) {
        const v = remaining(n, elapsed)
        frame.style.setProperty('--hero-i' + n, v === 0 ? '0' : v.toFixed(5))
      }
      raf = requestAnimationFrame(tick)
    }

    const begin = () => {
      if (begun || disposed || introSession.done) return
      begun = true
      clearTimeout(timer)
      if (query.matches) {
        finish()
        return
      }
      const elapsed = introSession.start === null ? 0 : Math.max(0, performance.now() - introSession.start)
      for (let n = 0; n < 4; n++) frame.style.setProperty('--hero-i' + n, remaining(n, elapsed).toFixed(5))
      root.dataset.intro = 'running'
      raf = requestAnimationFrame(tick)
    }

    const onPreference = () => {
      if (query.matches) finish()
    }
    query.addEventListener('change', onPreference)

    Promise.all([...root.querySelectorAll('img')].map((img) => new Promise((resolve) => {
      const decode = () => {
        if (img.decode) img.decode().catch(() => {}).then(resolve)
        else resolve()
      }
      if (img.complete) {
        decode()
        return
      }
      const fail = () => resolve()
      img.addEventListener('load', decode, { once: true })
      img.addEventListener('error', fail, { once: true })
      cleanupImages.push(() => {
        img.removeEventListener('load', decode)
        img.removeEventListener('error', fail)
      })
    }))).then(begin)
    timer = setTimeout(begin, 1200)

    // Navigating away ends the intro, so returning to the hero does not replay it.
    return () => {
      disposed = true
      if (raf) cancelAnimationFrame(raf)
      clearTimeout(timer)
      cleanupImages.forEach((remove) => remove())
      query.removeEventListener('change', onPreference)
      queueMicrotask(() => {
        if (!root.isConnected) introSession.done = true
      })
    }
  }, [])

  // Scroll: progress 0 while the hero top is at or below the viewport top, 1 once its bottom reaches it.
  // Lenis drives native window scrolling, so plain scroll events follow it frame by frame.
  useEffect(() => {
    if (reduced) return undefined
    // The photo frame: its overlays read the same variables, so they move with the house layer.
    const frame = rootRef.current?.parentElement
    const card = frame?.parentElement
    if (!frame || !card) return undefined

    let top = 0
    let height = 1
    let last = -1

    const write = () => {
      const p = Math.min(1, Math.max(0, (window.scrollY - top) / height))
      if (Math.abs(p - last) < 0.0001) return
      last = p
      frame.style.setProperty('--hero-p', p.toFixed(4))
    }
    const measure = () => {
      const rect = card.getBoundingClientRect()
      top = rect.top + window.scrollY
      height = Math.max(1, rect.height)
      last = -1
      write()
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(card)
    window.addEventListener('scroll', write, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', write)
      window.removeEventListener('resize', measure)
      frame.style.removeProperty('--hero-p')
    }
  }, [reduced])

  return (
    <div ref={rootRef} className={`${styles.root} ${reduced ? '' : styles.live}`} data-testid="hero-parallax" data-intro="pending" suppressHydrationWarning>
      {LAYERS.map((layer, n) => {
        // The far layer and the house layer are preloaded by app/page.jsx.
        const priority = n === 0 || n === 2
        return (
          <div key={n} className={styles.layer} data-depth={n}>
            <div className={styles.base}>
              <picture className={styles.picture}>
                <source type="image/avif" srcSet={layer.avif} sizes={SIZES} />
                <source type="image/webp" srcSet={layer.webp} sizes={SIZES} />
                <img
                  src={layer.src}
                  alt={n === 0 ? ALT : ''}
                  aria-hidden={n === 0 ? undefined : true}
                  sizes={SIZES}
                  fetchPriority={priority ? 'high' : undefined}
                  loading="eager"
                  decoding="async"
                  draggable={false}
                />
              </picture>
            </div>
          </div>
        )
      })}
      <noscript>
        <style>{'[data-testid="hero-background"]{--hero-i0:0!important;--hero-i1:0!important;--hero-i2:0!important;--hero-i3:0!important}'}</style>
      </noscript>
      <div className={styles.spotFrame} aria-hidden="true">
        <div className={styles.spot} />
      </div>
    </div>
  )
}
