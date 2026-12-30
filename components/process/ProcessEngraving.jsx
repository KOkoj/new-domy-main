'use client'

import { useEffect, useRef } from 'react'
import ART from './engravingArt'
import styles from './ProcessEngraving.module.css'

// "Incisione": the hero's landscape as an engraved plate, finished stage by stage as the four
// process steps are read. Server markup is the finished drawing, so no-JS and reduced-motion
// visitors get the complete plate; motion is only layered on when the plate is still below the fold.

// Stage windows on the scrub progress, overlapping so the drawing never stops dead.
const STAGES = [[0, 0.32], [0.23, 0.57], [0.48, 0.82], [0.73, 1]]
// Far-to-near lead in time, the hero's 60 ms per plane expressed as progress.
const BAND_LEAD = 0.02
// Parallax per plane in % of plate height, the hero's ratios scaled to the plate. Far lags, near leads.
const BAND_SHIFT = [3, 1, -1.2, -3.6]
const SETTLE_SPAN = 0.08
const SCRUB_START = 0.86
const SCRUB_VIEW = 0.5
const SCRUB_PLATE = 0.2

// The hero's depth ease, cubic-bezier(0.25, 0.3, 0.15, 1), solved for y(x).
const bezier = (x1, y1, x2, y2) => {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by
  const sx = (t) => ((ax * t + bx) * t + cx) * t
  const sy = (t) => ((ay * t + by) * t + cy) * t
  const dx = (t) => (3 * ax * t + 2 * bx) * t + cx
  return (x) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 6; i++) {
      const err = sx(t) - x
      const d = dx(t)
      if (Math.abs(err) < 1e-5 || Math.abs(d) < 1e-6) break
      t -= err / d
    }
    return sy(Math.min(1, Math.max(0, t)))
  }
}
const ease = bezier(0.25, 0.3, 0.15, 1)
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)

const BANDS = [0, 1, 2, 3].map((band) => ART.map((row, index) => ({ row, index })).filter(({ row }) => row[1] === band))

function windowOf(row) {
  const [, band, stage, a, b] = row
  const [s0, s1] = STAGES[stage - 1]
  const lead = band * BAND_LEAD
  const g0 = Math.min(0.99, s0 + (s1 - s0) * a + lead)
  const g1 = Math.min(1, Math.max(g0 + 0.01, s0 + (s1 - s0) * b + lead))
  return [g0, g1, s1]
}

function Mark({ row, index }) {
  const [kind, , , , , ink, weight, settle, onMobile, d] = row
  const cls = [styles[ink], styles[weight], kind === 0 ? styles.ln : '', onMobile ? '' : styles.desk].join(' ')
  const style = settle ? { opacity: settle } : undefined
  if (kind === 2) return <path d={d} className={cls} data-i={index} />
  return <path d={d} className={cls} data-i={index} style={style} pathLength={kind === 0 ? 1 : undefined} />
}

export default function ProcessEngraving() {
  const rootRef = useRef(null)

  useEffect(() => {
    const root = rootRef.current
    if (!root) return undefined
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reduce.matches) return undefined
    const mobile = window.matchMedia('(max-width: 639px)')

    const bands = [...root.querySelectorAll('[data-band]')]
    const marks = [...root.querySelectorAll('[data-i]')].map((el) => {
      const row = ART[Number(el.dataset.i)]
      const [g0, g1, stageEnd] = windowOf(row)
      return { el, kind: row[0], settle: row[7], desk: !row[8], g0, g1, stageEnd, last: -1 }
    })

    let top = 0
    let height = 1
    let vh = window.innerHeight
    let drawn = 0
    let lastDrawn = -1
    let lastP = -1
    let near = false
    let lenis = null
    let offLenis = null
    let done = false

    const paint = () => {
      const skipDesk = mobile.matches
      for (const m of marks) {
        if (skipDesk && m.desk) continue
        const e = ease(clamp01((drawn - m.g0) / (m.g1 - m.g0)))
        // Candidates that are not chosen keep their outline but settle back once step 02 ends.
        const op = m.settle ? 1 - (1 - m.settle) * ease(clamp01((drawn - m.stageEnd + SETTLE_SPAN) / SETTLE_SPAN)) : 1
        const key = e * 2 + op
        if (key === m.last) continue
        m.last = key
        const s = m.el.style
        if (m.kind === 0) {
          s.strokeDashoffset = e >= 1 ? '0' : (1 - e).toFixed(4)
          s.visibility = e > 0 ? '' : 'hidden'
          s.opacity = op >= 1 ? '' : op.toFixed(3)
        } else {
          const v = e * op
          s.opacity = v >= 1 ? '' : v.toFixed(3)
        }
      }
    }

    const write = (scroll) => {
      if (done) return
      // 0 once the plate's top edge is a little inside the viewport (so the first lines are seen
      // being drawn), 1 once the plate is a little above the middle, so the drawing completes while
      // the steps above it are still on screen.
      const p = clamp01((vh * SCRUB_START - (top - scroll)) / (vh * (SCRUB_START - SCRUB_VIEW) + height * SCRUB_PLATE))
      // The drawing only ever advances: scrolling back never un-draws it.
      if (p > drawn) drawn = p
      if (Math.abs(drawn - lastDrawn) >= 0.0005 || (drawn === 1 && lastDrawn !== 1)) {
        lastDrawn = drawn
        paint()
      }
      // Parallax stays live in both directions and rests at zero once the plate is finished.
      if (Math.abs(p - lastP) < 0.0005 && !(p === 1 && lastP !== 1)) return
      lastP = p
      const dpr = window.devicePixelRatio || 1
      for (let n = 0; n < 4; n++) {
        const y = Math.round((p - 1) * (BAND_SHIFT[n] / 100) * height * dpr) / dpr
        bands[n].style.transform = y === 0 ? '' : `translate3d(0, ${y}px, 0)`
      }
    }

    const current = () => (lenis ? lenis.animatedScroll : window.scrollY)
    const attachLenis = () => {
      const next = window.lenis || null
      if (next === lenis) return
      offLenis?.()
      offLenis = null
      lenis = next
      if (lenis?.on) offLenis = lenis.on('scroll', (instance) => { if (near) write(instance.animatedScroll) })
    }
    const onNativeScroll = () => {
      attachLenis()
      if (!lenis && near) write(window.scrollY)
    }
    const measure = () => {
      const rect = root.getBoundingClientRect()
      top = rect.top + window.scrollY
      height = Math.max(1, rect.height)
      vh = window.innerHeight
      lastP = -1
      lastDrawn = -1
      write(current())
    }

    // Arriving with the plate already in or above the viewport (anchor, back navigation, refresh):
    // show it finished, never replay.
    const startRect = root.getBoundingClientRect()
    if (startRect.top < window.innerHeight) {
      drawn = 1
    } else {
      root.dataset.state = 'live'
      paint()
    }

    const io = new IntersectionObserver((entries) => {
      near = entries[0].isIntersecting
      root.classList.toggle(styles.inview, near)
      if (near) write(current())
    }, { rootMargin: '20% 0px' })
    io.observe(root)

    attachLenis()
    measure()
    const raf = requestAnimationFrame(attachLenis)
    const ro = new ResizeObserver(measure)
    ro.observe(root)
    window.addEventListener('scroll', onNativeScroll, { passive: true })
    window.addEventListener('resize', measure)
    document.fonts?.ready?.then(measure).catch(() => {})
    const onMobileChange = () => { for (const m of marks) m.last = -1; paint() }
    mobile.addEventListener('change', onMobileChange)

    const detach = () => {
      cancelAnimationFrame(raf)
      offLenis?.()
      io.disconnect()
      ro.disconnect()
      window.removeEventListener('scroll', onNativeScroll)
      window.removeEventListener('resize', measure)
      mobile.removeEventListener('change', onMobileChange)
    }
    const finish = () => {
      done = true
      detach()
      root.classList.remove(styles.inview)
      delete root.dataset.state
      for (const b of bands) b.style.transform = ''
      for (const m of marks) {
        m.el.style.strokeDashoffset = ''
        m.el.style.visibility = ''
        m.el.style.opacity = m.settle ? String(m.settle) : ''
      }
    }
    const onPreference = () => { if (reduce.matches) finish() }
    reduce.addEventListener('change', onPreference)

    return () => {
      reduce.removeEventListener('change', onPreference)
      if (!done) finish()
    }
  }, [])

  return (
    <div ref={rootRef} className={styles.plate} aria-hidden="true" data-testid="process-engraving">
      {BANDS.map((items, band) => (
        <div key={band} className={styles.band} data-band={band}>
          <svg className={styles.svg} viewBox="0 0 1600 400" preserveAspectRatio="xMidYMid meet" focusable="false">
            {items.map(({ row, index }) => <Mark key={index} row={row} index={index} />)}
          </svg>
        </div>
      ))}
    </div>
  )
}
