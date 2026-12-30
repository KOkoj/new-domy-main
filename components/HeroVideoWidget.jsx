'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, ChevronLeft, ChevronRight, Maximize2, Pause, Play, Volume2, VolumeX, X } from 'lucide-react'
import styles from './HeroVideoWidget.module.css'
import { getHeroIntro, onHeroIntro, HERO_TIMELINE, afterHeroIntro } from '@/lib/heroIntro'
import useHeroVideoScrollLock from './useHeroVideoScrollLock'
import { HERO_SERIES, HERO_SERIES_NEWEST, formatEpisodeDate } from './heroVideoSeries'

// The label above the card: a short lead with the actress's name emphasised.
const LABELS = {
  cs: { closeMini: 'Zavřít malý přehrávač', playCard: 'Přehrát video v kartě se zvukem: Lucie Benešová s námi koupila dům na Sicílii', pauseCard: 'Pozastavit video v kartě', resumeCard: 'Pokračovat ve videu v kartě', lead: 's námi koupila dům na Sicílii', leadNumbered: (n) => 'Nový díl ' + n, name: 'Lucie Benešová', open: 'Zvětšit video: Lucie Benešová s námi koupila dům na Sicílii', series: 'Sicilské dobrodružství', with: 'Lucie Benešová s námi koupila dům na Sicílii', episode: 'Díl', episodes: 'Díly seriálu Sicilské dobrodružství', prev: 'Předchozí díl', next: 'Další díl', close: 'Zavřít', play: 'Přehrát', pause: 'Pozastavit', mute: 'Vypnout zvuk', unmute: 'Zapnout zvuk', cta: 'Napište nám' },
  it: { closeMini: 'Chiudi il mini lettore', playCard: 'Riproduci il video nella scheda con audio: Lucie Benešová ha comprato casa in Sicilia con noi', pauseCard: 'Metti in pausa il video nella scheda', resumeCard: 'Riprendi il video nella scheda', lead: 'ha comprato casa in Sicilia con noi', leadNumbered: (n) => 'Nuova puntata ' + n, name: 'Lucie Benešová', open: 'Ingrandisci il video: Lucie Benešová ha comprato casa in Sicilia con noi', series: 'Avventura siciliana', with: 'Lucie Benešová ha comprato casa in Sicilia con noi', episode: 'Puntata', episodes: 'Puntate di Avventura siciliana', prev: 'Puntata precedente', next: 'Puntata successiva', close: 'Chiudi', play: 'Riproduci', pause: 'Pausa', mute: 'Disattiva audio', unmute: 'Attiva audio', cta: 'Scriveteci' },
  en: { closeMini: 'Close mini player', playCard: 'Play video with sound in the card: Lucie Benešová bought her house in Sicily with us', pauseCard: 'Pause video in the card', resumeCard: 'Resume video in the card', lead: 'bought her house in Sicily with us', leadNumbered: (n) => 'New episode ' + n, name: 'Lucie Benešová', open: 'Enlarge video: Lucie Benešová bought her house in Sicily with us', series: 'Sicilian Adventure', with: 'Lucie Benešová bought her house in Sicily with us', episode: 'Episode', episodes: 'Episodes of Sicilian Adventure', prev: 'Previous episode', next: 'Next episode', close: 'Close', play: 'Play', pause: 'Pause', mute: 'Mute', unmute: 'Unmute', cta: 'Write to us' },
}

const LOOP_SECONDS = 8
// Hover-capable desktop pointers get the hover preview; touch keeps the muted loop in the card.
const canHoverPlay = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches

// Vertical (9:16) story widget in the bottom-right corner of the hero.
export default function HeroVideoWidget({ language = 'cs', compact = false, defer = false }) {
  const [videoEnabled, setVideoEnabled] = useState(!defer)
  const videoEnabledRef = useRef(!defer)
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
  // On desktop the card slides up once the parallax intro is under way, then tucks back after one preview loop.
  const [revealed, setRevealed] = useState(false)
  const [tucked, setTucked] = useState(false)
  const revealedRef = useRef(false)
  revealedRef.current = revealed
  // After the first reveal the preview keeps looping, even when the card has tucked back.
  const wasRevealedRef = useRef(false)
  if (revealed) wasRevealedRef.current = true
  const sequenceRef = useRef({ enabled: false, played: 0, previous: 0, complete: false, engaged: false, clearSince: 0, deferred: false })
  useLayoutEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const desktop = window.matchMedia('(min-width: 1024px)').matches
    sequenceRef.current.enabled = desktop && !reduce

    let id = 0
    let scheduled = false
    let finished = false
    const reveal = () => {
      finished = true
      window.clearTimeout(fallback)
      off()
      if (!sequenceRef.current.complete) setRevealed(true)
    }
    const schedule = (delay) => {
      if (scheduled || finished) return
      scheduled = true
      id = window.setTimeout(reveal, Math.max(0, delay))
    }
    const sync = () => {
      const intro = getHeroIntro()
      if (intro.status === 'started') {
        const elapsed = performance.now() - intro.at
        schedule(Math.max(0, HERO_TIMELINE.video - elapsed))
      } else if (intro.status === 'skipped') {
        schedule(0)
      }
    }
    const fallback = window.setTimeout(() => {
      window.clearTimeout(id)
      reveal()
    }, HERO_TIMELINE.loaderMax + HERO_TIMELINE.loaderExit + HERO_TIMELINE.video + 5000)
    const off = onHeroIntro(sync)
    sync()
    return () => {
      window.clearTimeout(id)
      window.clearTimeout(fallback)
      off()
    }
  }, [])
  const completePreviewCycle = () => {
    if (sequenceRef.current.enabled) sequenceRef.current.complete = true
  }
  // Which episode of the series is loaded. The card always shows the newest one; the open player can switch.
  const [episode, setEpisode] = useState(HERO_SERIES_NEWEST)
  const current = HERO_SERIES[episode]
  const panelRef = useRef(null)
  const listRef = useRef(null)

  // The same <video> stays mounted in both states.
  // In the resting card the first few seconds loop muted; hover or sound plays the episode continuously.
  // Reduced motion: never plays on its own.
  const fullRef = useRef(false)
  // Playback the visitor started in the card continues independently of the pointer.
  const [manual, setManual] = useState(false)
  const manualRef = useRef(false)
  const scrollLock = useHeroVideoScrollLock({ videoRef, rootRef, listRef, panelRef, expanded, manual, playing, muted })
  const changeManual = (value) => {
    manualRef.current = value
    setManual(value)
  }

  const enableVideo = () => {
    if (videoEnabledRef.current) return
    const v = videoRef.current
    videoEnabledRef.current = true
    if (v && !v.getAttribute('src')) {
      v.preload = 'metadata'
      v.src = current.src
    }
    setVideoEnabled(true)
  }
  useEffect(() => {
    if (!defer || videoEnabledRef.current) return undefined
    return afterHeroIntro(enableVideo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defer])

  const startRestingLoop = (reset = false) => {
    const v = videoRef.current
    if (!v || !videoEnabledRef.current) return
    changeManual(false)
    fullRef.current = false
    v.loop = true
    v.muted = true
    setMuted(true)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      v.pause()
      if (reset || v.currentTime > 0) v.currentTime = 0
      return
    }
    if (reset || v.currentTime >= LOOP_SECONDS) v.currentTime = 0
    if (compact && window.matchMedia('(max-width: 639px)').matches) {
      v.pause()
      return
    }
    v.play().catch(() => {})
  }

  const startFullPreview = () => {
    const v = videoRef.current
    if (!v || !videoEnabledRef.current) return
    fullRef.current = true
    v.muted = true
    setMuted(true)
    v.currentTime = 0
    v.play().catch(() => {})
  }

  // Only playback started by the visitor follows the page once the card's place in the hero scrolls away.
  const slotRef = useRef(null)
  const outOfView = useRef(false)
  const expandedRef = useRef(false)
  expandedRef.current = expanded
  const [floating, setFloating] = useState(false)
  const mini = floating && manual && !expanded
  const returnToMini = useRef(false)

  useEffect(() => {
    const slot = slotRef.current
    if (!slot || !window.IntersectionObserver) return undefined
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1]
      const out = !entry.isIntersecting || entry.intersectionRatio < 0.1
      outOfView.current = out
      if (!out) {
        setFloating(false)
        return
      }
      const v = videoRef.current
      if (!expandedRef.current && manualRef.current && v && !v.paused && !v.ended) {
        hoveredRef.current = false
        setHovered(false)
        setFloating(true)
      }
    }, { threshold: [0, 0.1, 0.25] })
    observer.observe(slot)
    return () => observer.disconnect()
  }, [])

  // Sit above any floating button, contact bar or cookie prompt in the bottom-right corner.
  useLayoutEffect(() => {
    if (!mini) return undefined
    const el = rootRef.current
    if (!el) return undefined
    let candidates = []
    let lastScan = 0
    const hero = el.closest('[data-testid="hero-section"]')
    const previousZ = hero?.style.zIndex || ''
    if (hero) hero.style.zIndex = '60'

    const scan = () => {
      candidates = [...document.querySelectorAll('body *')].filter((node) => {
        if (el.parentElement?.contains(node)) return false
        return getComputedStyle(node).position === 'fixed'
      })
      lastScan = Date.now()
    }

    const visible = (node) => {
      if (node.checkVisibility && !node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, opacityProperty: true, visibilityProperty: true })) return false
      const cs = getComputedStyle(node)
      return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05
    }

    const rectsOf = (node) => {
      if (!visible(node)) return []
      const cs = getComputedStyle(node)
      if (cs.pointerEvents === 'none' && node.children.length) {
        return [...node.children].flatMap(rectsOf)
      }
      const r = node.getBoundingClientRect()
      if (!r.width || !r.height) return []
      if (r.width > window.innerWidth * 0.95 && r.height > window.innerHeight * 0.6) return []
      return [r]
    }

    const place = () => {
      if (Date.now() - lastScan > 1500) scan()
      const vw = document.documentElement.clientWidth || window.innerWidth
      const vh = window.innerHeight
      const width = el.offsetWidth
      const height = el.offsetHeight
      const mobile = window.innerWidth < 768
      const right = mobile ? 12 : 24
      const left = vw - right - width
      let bottom = right
      const obstacles = candidates
        .filter((node) => node.isConnected && node !== backdropRef.current && node !== minimizeRef.current && node !== panelRef.current)
        .flatMap(rectsOf)
        .filter((r) => r.bottom > vh / 3 && r.top < vh && r.right > left && r.left < vw - right)
        .sort((a, b) => b.bottom - a.bottom)
      for (let i = 0; i < obstacles.length + 1; i += 1) {
        let changed = false
        for (const r of obstacles) {
          const top = vh - bottom - height
          const end = vh - bottom
          if (r.top < end + 8 && r.bottom > top - 8) {
            const next = vh - r.top + 12
            if (next > bottom) {
              bottom = next
              changed = true
            }
          }
        }
        if (!changed) break
      }
      el.style.setProperty('--mini-bottom', String(Math.round(bottom)) + 'px')
    }

    scan()
    place()
    const interval = window.setInterval(place, 500)
    window.addEventListener('resize', place)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('resize', place)
      el.style.removeProperty('--mini-bottom')
      if (hero) hero.style.zIndex = previousZ
    }
  }, [mini])

  const lastPointer = useRef(null)
  const wasExpanded = useRef(false)
  useEffect(() => {
    const v = videoRef.current
    if (!v || !videoEnabled) return
    const closing = wasExpanded.current && !expanded
    wasExpanded.current = expanded
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (expanded) {
      changeManual(false)
      fullRef.current = true
      v.muted = false
      setMuted(false)
      v.play().catch(() => {})
      return
    }
    if (closing) {
      const restoreMini = returnToMini.current
      returnToMini.current = false
      if (restoreMini && outOfView.current && !v.ended) {
        changeManual(true)
        fullRef.current = true
        v.loop = false
        hoveredRef.current = false
        setHovered(false)
        setFloating(true)
        return
      }
      const pointer = lastPointer.current
      const zone = rootRef.current?.parentElement
      let over = false
      if (pointer && zone && canHoverPlay()) {
        const area = zone.getBoundingClientRect()
        const hit = getComputedStyle(zone, '::before')
        if (hit.content && hit.content !== 'none') {
          const right = area.right - parseFloat(hit.right)
          const left = right - parseFloat(hit.width)
          const top = area.bottom - parseFloat(hit.height)
          over = pointer.x >= left && pointer.x <= right && pointer.y >= top && pointer.y <= area.bottom
        }
      }
      hoveredRef.current = over
      setHovered(over)
      if (over && !reduce) startFullPreview()
      else startRestingLoop(true)
      return
    }
    if (manualRef.current) return
    if (hoveredRef.current && canHoverPlay() && !reduce) {
      if (!fullRef.current) startFullPreview()
      return
    }
    // Desktop starts together with the slide-up; phones and tablets show the card at once, so they start at once.
    if (revealed || wasRevealedRef.current || !window.matchMedia('(min-width: 1024px)').matches) {
      // Later reveal on mobile must not interrupt a video the visitor has unmuted.
      if (!fullRef.current) startRestingLoop(false)
    } else {
      v.pause()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded, revealed, videoEnabled])

  const limitPreview = () => {
    const v = videoRef.current
    if (!v || expanded || fullRef.current) return
    if (v.currentTime >= LOOP_SECONDS) {
      completePreviewCycle()
      v.currentTime = 0
    }
  }

  // Check every frame while the resting card plays, so the loop restarts close to eight seconds.
  useEffect(() => {
    if (expanded) return undefined
    let frame = 0
    const tick = () => {
      const v = videoRef.current
      if (v && !fullRef.current && !v.paused && v.currentTime >= LOOP_SECONDS) {
        completePreviewCycle()
        v.currentTime = 0
      }
      frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [expanded])

  // Count actual preview playback, including time spent on a muted hover preview.
  // Once eight seconds have played, tuck the card away unless the visitor is using it.
  useEffect(() => {
    const seq = sequenceRef.current
    if (!seq.enabled) return undefined
    let frame = 0
    seq.previous = videoRef.current?.currentTime || 0
    const tick = () => {
      const v = videoRef.current
      if (v) {
        const current = v.currentTime
        if (!seq.complete) {
          if (current > seq.previous && (revealedRef.current || wasRevealedRef.current)) seq.played += current - seq.previous
          // A hover restarts the preview; count only the part that was actually played before the reset.
          if (seq.played >= LOOP_SECONDS - 0.02) seq.complete = true
        }
        seq.previous = current
      }

      if (seq.complete && !seq.engaged && revealedRef.current) {
        const desktop = window.matchMedia('(min-width: 1024px)').matches
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        const active = document.activeElement
        const keyboardFocus = Boolean(active && rootRef.current?.contains(active) && active.matches(':focus-visible'))
        const busy = hoveredRef.current || manualRef.current || expandedRef.current || keyboardFocus || (v && !v.muted)
        if (manualRef.current || expandedRef.current) {
          seq.engaged = true
        } else if (busy || !desktop || reduce) {
          seq.clearSince = 0
          seq.deferred = true
        } else {
          const now = performance.now()
          if (!seq.clearSince) seq.clearSince = now
          if (!seq.deferred || now - seq.clearSince >= 700) {
            setRevealed(false)
            setTucked(true)
            seq.clearSince = 0
            seq.deferred = false
          }
        }
      }
      frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [])

  // Hover preview: restart from the beginning and play muted and continuously.
  const onPointerEnter = (e) => {
    if (e.pointerType !== 'mouse') return
    if (sequenceRef.current.complete) {
      sequenceRef.current.deferred = true
      sequenceRef.current.clearSince = 0
    }
    hoveredRef.current = true
    setHovered(true)
    setRevealed(true)
    const v = videoRef.current
    if (expanded || !v || manualRef.current || !canHoverPlay() || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    startFullPreview()
  }
  const onPointerLeave = (e) => {
    if (e.pointerType !== 'mouse') return
    hoveredRef.current = false
    setHovered(false)
    if (!expanded && !manualRef.current && canHoverPlay()) startRestingLoop(true)
  }

  // The card button and the close button replace each other, so keyboard focus follows the switch.
  const flipFrom = useRef(null)
  const flipAnimation = useRef(null)
  const toggleExpanded = (next, { focus = true } = {}) => {
    if (next !== expanded) {
      if (next) scrollLock.current?.open()
      else scrollLock.current?.close()
    }
    if (next && sequenceRef.current.enabled) sequenceRef.current.engaged = true
    if (next && !expanded) returnToMini.current = mini
    else if (!next && episode !== HERO_SERIES_NEWEST) returnToMini.current = false
    moveFocus.current = focus
    const el = rootRef.current
    if (el && next !== expanded) {
      flipFrom.current = el.getBoundingClientRect()
      el.classList.add(styles.switching)
    }
    // Back in the card, the newest episode is shown again, and opening the card starts on it.
    if (!next) setEpisode(HERO_SERIES_NEWEST)
    setExpanded(next)
  }

  // The compact mobile entry opens this same player.
  const compactTrigger = useRef(null)
  const compactOpen = useRef(null)
  compactOpen.current = (trigger) => {
    if (expanded) return
    compactTrigger.current = trigger
    enableVideo()
    toggleExpanded(true)
    flipFrom.current = trigger.getBoundingClientRect()
    const v = videoRef.current
    if (v) {
      v.muted = false
      setMuted(false)
      v.play().catch(() => {})
    }
  }
  useEffect(() => {
    if (!compact) return undefined
    const hero = rootRef.current?.closest('[data-testid="hero-section"]')
    if (!hero) return undefined
    const open = (e) => compactOpen.current?.(e.detail.trigger)
    hero.addEventListener('hero-video-open-compact', open)
    return () => hero.removeEventListener('hero-video-open-compact', open)
  }, [compact])

  // Grow from the resting or hovered card into the centre of the viewport, and shrink back into the card.
  const previousExpanded = useRef(false)
  useEffect(() => {
    const track = (e) => {
      lastPointer.current = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null
      if (rootRef.current) rootRef.current.dataset.pointerFocus = 'true'
    }
    const key = (e) => {
      if (['Tab', 'Enter', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Escape'].includes(e.key) && rootRef.current) {
        delete rootRef.current.dataset.pointerFocus
      }
    }
    const leave = () => { lastPointer.current = null }
    window.addEventListener('pointermove', track, true)
    window.addEventListener('pointerdown', track, true)
    window.addEventListener('keydown', key, true)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      window.removeEventListener('pointermove', track, true)
      window.removeEventListener('pointerdown', track, true)
      window.removeEventListener('keydown', key, true)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [])
  const clearClosingPosition = useRef(() => {})
  useLayoutEffect(() => {
    if (previousExpanded.current === expanded) return
    previousExpanded.current = expanded
    const el = rootRef.current
    const zone = el?.parentElement
    const from = flipFrom.current
    flipFrom.current = null
    flipAnimation.current?.cancel()
    flipAnimation.current = null
    if (!el) return

    const withoutTransitions = (fn) => {
      el.style.transition = 'none'
      for (const animation of el.getAnimations()) {
        if (animation instanceof CSSTransition) animation.cancel()
      }
      fn?.()
      // Apply the new position before restoring the transitions used for hovering.
      void el.offsetWidth
      el.style.transition = ''
    }
    clearClosingPosition.current = () => {
      withoutTransitions(() => {
        for (const property of ['position', 'top', 'right', 'bottom', 'left']) el.style[property] = ''
      })
    }
    if (zone) {
      delete zone.dataset.returnHover
      const pointer = lastPointer.current
      if (!expanded && pointer && window.matchMedia('(min-width: 1024px) and (hover: hover)').matches) {
        const area = zone.getBoundingClientRect()
        const hit = getComputedStyle(zone, '::before')
        const right = area.right - parseFloat(hit.right)
        const left = right - parseFloat(hit.width)
        const top = area.bottom - parseFloat(hit.height)
        if (pointer.x >= left && pointer.x <= right && pointer.y >= top && pointer.y <= area.bottom) {
          zone.dataset.returnHover = 'true'
        }
      }
    }
    withoutTransitions(() => {
      el.classList.remove(styles.switching)
      for (const property of ['position', 'top', 'right', 'bottom', 'left']) el.style[property] = ''
    })
    const to = el.getBoundingClientRect()
    const finish = () => {
      if (zone) {
        delete zone.dataset.animating
        delete zone.dataset.returnHover
      }
    }
    finish()
    if (!from || !to.width || !to.height || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    if (zone) zone.dataset.animating = 'true'
    // Keep the closing player outside the hero's clipping until it returns to the card.
    if (!expanded) {
      withoutTransitions(() => {
        el.style.position = 'fixed'
        el.style.top = String(to.top) + 'px'
        el.style.left = String(to.left) + 'px'
        el.style.right = 'auto'
        el.style.bottom = 'auto'
      })
    }
    const animation = el.animate([
      { transformOrigin: '0 0', transform: 'translate(' + (from.left - to.left) + 'px, ' + (from.top - to.top) + 'px) scale(' + (from.width / to.width) + ', ' + (from.height / to.height) + ')' },
      { transformOrigin: '0 0', transform: 'translate(0px, 0px) scale(1, 1)' },
    ], { duration: 420, easing: 'cubic-bezier(0.22, 0.8, 0.25, 1)' })
    flipAnimation.current = animation
    animation.onfinish = () => {
      if (flipAnimation.current === animation) {
        flipAnimation.current = null
        if (!expanded) clearClosingPosition.current()
        finish()
      }
    }
  }, [expanded])

  useEffect(() => {
    if (moveFocus.current) {
      const compactFocus = !expanded && compactTrigger.current?.getClientRects().length ? compactTrigger.current : null
      ;(expanded ? minimizeRef.current : compactFocus || openRef.current)?.focus({ preventScroll: true })
    }
    moveFocus.current = false
    if (!expanded) return
    const onKey = (e) => {
      if (e.key === 'Escape') {
        toggleExpanded(false)
        return
      }
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      // ArrowRight = next (newer) episode, ArrowLeft = previous; the page does not scroll behind the player.
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        const step = e.key === 'ArrowRight' ? 1 : -1
        setEpisode((i) => Math.min(HERO_SERIES.length - 1, Math.max(0, i + step)))
      }
    }
    // A press anywhere outside the player minimises it too; the press itself still does what it was aimed at.
    const onPointer = (e) => {
      // The backdrop closes on click, so the same press cannot activate the page underneath.
      if (backdropRef.current?.contains(e.target) || panelRef.current?.contains(e.target) || minimizeRef.current?.contains(e.target)) return
      if (!rootRef.current?.contains(e.target)) toggleExpanded(false, { focus: false })
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [expanded])

  // A new episode in the open player loads and plays straight away (the muted choice is kept).
  const previousEpisode = useRef(episode)
  useEffect(() => {
    if (previousEpisode.current === episode) return
    previousEpisode.current = episode
    if (expanded) videoRef.current?.play().catch(() => {})
  }, [episode, expanded])

  // Keep the current episode in view in the list (vertical on desktop, horizontal strip on smaller screens).
  useEffect(() => {
    const list = listRef.current
    if (!expanded || !list) return
    const item = list.querySelector('[aria-current="true"]')
    if (!item) return
    const smooth = list.dataset.ready === 'true' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const top = item.offsetTop - (list.clientHeight - item.offsetHeight) / 2
    const left = item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2
    list.scrollTo({ top: Math.max(0, top), left: Math.max(0, left), behavior: smooth ? 'smooth' : 'auto' })
    list.dataset.ready = 'true'
  }, [episode, expanded])

  const goTo = (index) => setEpisode(Math.min(HERO_SERIES.length - 1, Math.max(0, index)))
  // When an episode ends in the open player, the next one follows; the newest episode simply stops at its end.
  const onEnded = () => {
    if (expanded && episode < HERO_SERIES.length - 1) goTo(episode + 1)
    else if (!expanded) {
      setFloating(false)
      startRestingLoop(true)
    }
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

  const toggleCardPlayback = (e) => {
    e?.stopPropagation()
    const v = videoRef.current
    scrollLock.current?.startCard()
    if (!v) return
    if (sequenceRef.current.enabled) sequenceRef.current.engaged = true
    setRevealed(true)
    if (!manualRef.current) {
      changeManual(true)
      fullRef.current = true
      v.loop = false
      v.currentTime = 0
      v.muted = false
      setMuted(false)
      v.play().catch(() => {})
    } else if (v.paused) {
      v.play().catch(() => {})
    } else {
      v.pause()
    }
  }

  const closeMini = (e) => {
    e.stopPropagation()
    scrollLock.current?.close()
    videoRef.current?.pause()
    setFloating(false)
    hoveredRef.current = false
    setHovered(false)
    startRestingLoop(true)
  }

  const toggleCardSound = (e) => {
    e.stopPropagation()
    const v = videoRef.current
    scrollLock.current?.startCard()
    if (!v) return
    if (manualRef.current) {
      v.muted = !v.muted
      setMuted(v.muted)
      return
    }
    if (v.muted) {
      if (!canHoverPlay()) {
        // Sound on a touch device turns the preview into continuous playback in the card.
        changeManual(true)
        v.loop = false
      }
      fullRef.current = true
      v.muted = false
      setMuted(false)
      v.play().catch(() => {})
    } else if (hoveredRef.current && canHoverPlay() && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      v.muted = true
      setMuted(true)
      v.play().catch(() => {})
    } else {
      startRestingLoop(true)
    }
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
        if (!expanded && e.target === e.currentTarget) toggleCardPlayback(e)
        }}
      >
    <div ref={slotRef} className={styles.cardSlot} aria-hidden="true" data-testid="hero-video-slot" />
    <div
      ref={rootRef}
      className={`${styles.widget} ${expanded ? styles.expanded : ''} ${mini ? styles.mini : ''}`}
      data-testid="hero-video-widget"
      data-expanded={expanded ? 'true' : 'false'}
      data-hovered={hovered ? 'true' : 'false'}
      data-manual={!expanded && manual ? 'true' : 'false'}
      data-mini={mini ? 'true' : 'false'}
      data-previewing={!expanded && playing ? 'true' : 'false'}
      data-revealed={revealed ? 'true' : 'false'}
      data-tucked={tucked && !revealed ? 'true' : 'false'}
      data-language={language}
      data-episode={current.n}
    >
      <div className={styles.clip} onClickCapture={enableVideo} onKeyDownCapture={(e) => {
        if (e.key === 'Enter' || e.key === ' ') enableVideo()
      }}>
        <video
          ref={videoRef}
          className={styles.video}
          src={videoEnabled ? current.src : undefined}
          poster={current.poster}
          muted
          loop={!expanded && !manual}
          playsInline
          preload={videoEnabled ? 'metadata' : 'none'}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEmptied={() => setPlaying(false)}
          onEnded={onEnded}
          onTimeUpdate={limitPreview}
        />
      </div>

      {!expanded && (
        <>
          <button ref={openRef} type="button" className={styles.openArea} onClick={toggleCardPlayback} aria-label={!manual ? t.playCard : playing ? t.pauseCard : t.resumeCard} data-testid="hero-video-card">
            <span className={styles.label} data-testid="hero-video-label">
              <span className={styles.labelHover}>{t.leadNumbered(HERO_SERIES[HERO_SERIES_NEWEST].n)}</span>
              <strong className={styles.labelName}>{t.name}</strong>{' '}
              <span className={styles.labelLead}>{t.lead}</span>
            </span>
          </button>
          <button
            type="button"
            className={styles.cardPlay}
            onClick={toggleCardPlayback}
            aria-label={manual && playing ? t.pause : manual ? t.resumeCard : t.playCard}
            data-testid="hero-video-card-play"
          >
            {manual && playing
              ? <Pause strokeWidth={2} aria-hidden="true" />
              : <Play strokeWidth={2} aria-hidden="true" />}
          </button>
          <div className={styles.cardControls}>
            <button
              type="button"
              className={styles.cardSound}
              onClick={toggleCardSound}
              aria-label={muted ? t.unmute : t.mute}
              aria-pressed={!muted}
              data-testid="hero-video-card-sound"
            >
              {muted ? <VolumeX strokeWidth={2} aria-hidden="true" /> : <Volume2 strokeWidth={2} aria-hidden="true" />}
            </button>
            <button type="button" className={styles.expandHint} onClick={(e) => { e.stopPropagation(); toggleExpanded(true) }} aria-label={t.open} data-testid="hero-video-open">
              <Maximize2 strokeWidth={2} aria-hidden="true" />
            </button>
            {mini && (
              <button type="button" className={styles.miniClose} onClick={closeMini} aria-label={t.closeMini} data-testid="hero-video-mini-close">
                <X strokeWidth={2} aria-hidden="true" />
              </button>
            )}
          </div>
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
          </div>
          <button type="button" className={`${styles.iconButton} ${styles.step} ${styles.stepPrev}`} onClick={() => goTo(episode - 1)} disabled={episode === 0} aria-label={t.prev} data-testid="hero-video-prev">
            <ChevronLeft strokeWidth={2} aria-hidden="true" />
          </button>
          <button type="button" className={`${styles.iconButton} ${styles.step} ${styles.stepNext}`} onClick={() => goTo(episode + 1)} disabled={episode === HERO_SERIES.length - 1} aria-label={t.next} data-testid="hero-video-next">
            <ChevronRight strokeWidth={2} aria-hidden="true" />
          </button>
          <div className={styles.bottomBar}>
            <p className={styles.nowPlaying} aria-live="polite" data-testid="hero-video-now-playing">
              <span className={styles.nowPlayingNumber}>{t.episode} {current.n}</span>
              <span className={styles.nowPlayingTitle}>{current.title[language] || current.title.cs}</span>
            </p>
            <Link href="/contact" className={styles.cta} data-testid="hero-video-cta">
              {t.cta}
              <span className={styles.ctaArrow}><ArrowRight strokeWidth={2} aria-hidden="true" /></span>
            </Link>
          </div>
        </div>
      )}
    </div>
      </div>
      {expanded && (
        <button ref={minimizeRef} type="button" className={styles.close} onClick={() => toggleExpanded(false)} aria-label={t.close} data-testid="hero-video-close">
          <X strokeWidth={2} aria-hidden="true" />
          <span className={styles.closeText}>{t.close}</span>
        </button>
      )}
      {expanded && (
        <nav ref={panelRef} className={styles.episodes} aria-label={t.episodes} data-testid="hero-video-episodes">
          <div className={styles.episodesHead}>
            <p className={styles.episodesSeries}>{t.series}</p>
            <p className={styles.episodesWith}>{t.with}</p>
          </div>
          <ol ref={listRef} className={styles.episodeList}>
            {HERO_SERIES.map((item, index) => {
              const active = index === episode
              return (
                <li key={item.n} className={styles.episodeItem}>
                  <button
                    type="button"
                    className={`${styles.episodeButton} ${active ? styles.episodeActive : ''}`}
                    onClick={() => (active ? videoRef.current?.play().catch(() => {}) : goTo(index))}
                    aria-current={active ? 'true' : undefined}
                    data-testid="hero-video-episode"
                    data-episode={item.n}
                  >
                    <span className={styles.episodeThumb}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={item.poster} alt="" width={720} height={1280} loading="lazy" decoding="async" />
                      {active && <span className={styles.episodeNow} aria-hidden="true"><Play strokeWidth={0} /></span>}
                    </span>
                    <span className={styles.episodeText}>
                      <span className={styles.episodeNumber}>{t.episode} {item.n}</span>
                      <span className={styles.episodeTitle}>{item.title[language] || item.title.cs}</span>
                      <span className={styles.episodeDate}>{formatEpisodeDate(item.date, language)}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>
      )}
    </>
  )
}
