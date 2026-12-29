'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './HeroParallaxPhoto.module.css'

// The hero photo split into four depth layers, far to near. As the hero scrolls out, the far layers
// lag and the near ones lead; on desktop the pointer adds a slight tilt. The shift amounts per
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
const FINE_POINTER = '(hover: hover) and (pointer: fine) and (min-width: 1024px)'
// Share of the remaining distance covered per 60 Hz frame.
const POINTER_EASE = 0.08
// Largest pointer reach, in px (the foreground layer); the loop stops once it is within 0.05px.
const POINTER_REACH_X = 9
const POINTER_REACH_Y = 4
const SETTLE_PX = 0.05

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

export default function HeroParallaxPhoto() {
  const rootRef = useRef(null)
  const reduced = useReducedMotion()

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

  // Pointer: desktop only, eased in requestAnimationFrame. The loop stops when settled, so idle costs nothing.
  useEffect(() => {
    if (reduced) return undefined
    const frame = rootRef.current?.parentElement
    const card = frame?.parentElement
    if (!frame || !card) return undefined

    const query = window.matchMedia(FINE_POINTER)
    const target = { x: 0, y: 0 }
    const current = { x: 0, y: 0 }
    let raf = 0
    let lastTime = 0

    const apply = () => {
      frame.style.setProperty('--hero-mx', current.x.toFixed(4))
      frame.style.setProperty('--hero-my', current.y.toFixed(4))
    }
    const tick = (time) => {
      const dt = lastTime ? Math.min(64, time - lastTime) : 16.67
      lastTime = time
      const k = 1 - Math.pow(1 - POINTER_EASE, dt / 16.67)
      current.x += (target.x - current.x) * k
      current.y += (target.y - current.y) * k
      const settled =
        Math.abs(target.x - current.x) * POINTER_REACH_X < SETTLE_PX &&
        Math.abs(target.y - current.y) * POINTER_REACH_Y < SETTLE_PX
      if (settled) {
        current.x = target.x
        current.y = target.y
      }
      apply()
      if (settled) {
        raf = 0
        lastTime = 0
        return
      }
      raf = requestAnimationFrame(tick)
    }
    const start = () => {
      if (!raf) raf = requestAnimationFrame(tick)
    }
    const onMove = (event) => {
      if (event.pointerType && event.pointerType !== 'mouse') return
      const rect = card.getBoundingClientRect()
      const clamp = (v) => Math.min(1, Math.max(-1, v))
      target.x = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1)
      target.y = clamp(((event.clientY - rect.top) / rect.height) * 2 - 1)
      start()
    }
    const onLeave = () => {
      target.x = 0
      target.y = 0
      start()
    }

    let listening = false
    const sync = () => {
      if (query.matches && !listening) {
        card.addEventListener('pointermove', onMove, { passive: true })
        card.addEventListener('pointerleave', onLeave)
        listening = true
      } else if (!query.matches && listening) {
        card.removeEventListener('pointermove', onMove)
        card.removeEventListener('pointerleave', onLeave)
        listening = false
        onLeave()
      }
    }
    sync()
    query.addEventListener('change', sync)
    return () => {
      query.removeEventListener('change', sync)
      card.removeEventListener('pointermove', onMove)
      card.removeEventListener('pointerleave', onLeave)
      if (raf) cancelAnimationFrame(raf)
      frame.style.removeProperty('--hero-mx')
      frame.style.removeProperty('--hero-my')
    }
  }, [reduced])

  return (
    <div ref={rootRef} className={`${styles.root} ${reduced ? '' : styles.live}`} data-testid="hero-parallax">
      {LAYERS.map((layer, n) => {
        // The far layer and the house layer are preloaded by app/page.jsx.
        const priority = n === 0 || n === 2
        return (
          <div key={n} className={styles.layer} data-depth={n}>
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
        )
      })}
      <div className={styles.spotFrame} aria-hidden="true">
        <div className={styles.spot} />
      </div>
    </div>
  )
}
