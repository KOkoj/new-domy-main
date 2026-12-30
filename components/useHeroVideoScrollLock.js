'use client'

import { useEffect, useRef } from 'react'

export default function useHeroVideoScrollLock({ videoRef, rootRef, listRef, panelRef, expanded, manual, playing, muted }) {
  const control = useRef(null)
  const state = useRef(null)
  state.current = { expanded, manual, playing, muted }

  useEffect(() => {
    const v = videoRef.current
    if (!v) return undefined

    let locked = false
    let closed = false
    let ended = false
    let release = null
    let suppressSpaceUp = false

    const lock = () => {
      if (locked) return
      locked = true
      const html = document.documentElement
      const body = document.body
      const x = window.scrollX
      const y = window.scrollY
      const lenis = window.lenis
      const lenisWasStopped = !!lenis?.isStopped
      const saved = []
      const set = (el, property, value) => {
        saved.push({ el, property, value: el.style.getPropertyValue(property), priority: el.style.getPropertyPriority(property) })
        el.style.setProperty(property, value, 'important')
      }

      const scrollbar = Math.max(0, window.innerWidth - html.clientWidth)
      lenis?.stop()
      for (const el of [html, body]) {
        set(el, 'overflow', 'hidden')
        set(el, 'overscroll-behavior', 'none')
      }
      if (window.matchMedia('(max-width: 639px), (pointer: coarse)').matches) {
        set(html, 'touch-action', 'none')
        set(body, 'touch-action', 'none')
      }
      if (scrollbar > 0) {
        const padding = parseFloat(getComputedStyle(body).paddingRight) || 0
        set(body, 'padding-right', (padding + scrollbar) + 'px')
      }
      html.setAttribute('data-hero-video-scroll-lock', 'true')

      let touchX = 0
      let touchY = 0
      const inList = (target) => listRef.current && target instanceof Node && listRef.current.contains(target)

      const onTouchStart = (e) => {
        if (e.touches.length) {
          touchX = e.touches[0].clientX
          touchY = e.touches[0].clientY
        }
      }
      const onTouchMove = (e) => {
        // iOS can ignore overflow:hidden; cancel the gesture itself without fixing or moving the body.
        if (e.cancelable) e.preventDefault()
        if (e.touches.length === 1) {
          const touch = e.touches[0]
          if (inList(e.target)) {
            const list = listRef.current
            list.scrollLeft += touchX - touch.clientX
            list.scrollTop += touchY - touch.clientY
          }
          touchX = touch.clientX
          touchY = touch.clientY
        }
      }
      const onWheel = (e) => {
        if (e.cancelable) e.preventDefault()
        if (!inList(e.target) || e.ctrlKey) return
        const list = listRef.current
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1
        if (list.scrollHeight > list.clientHeight) list.scrollTop += e.deltaY * unit
        if (list.scrollWidth > list.clientWidth) {
          list.scrollLeft += (e.deltaX || (list.scrollHeight <= list.clientHeight ? e.deltaY : 0)) * unit
        }
      }
      const restorePosition = () => {
        if (Math.abs(window.scrollX - x) > 1 || Math.abs(window.scrollY - y) > 1) {
          window.scrollTo({ left: x, top: y, behavior: 'instant' })
        }
      }

      window.addEventListener('touchstart', onTouchStart, { passive: true, capture: true })
      window.addEventListener('touchmove', onTouchMove, { passive: false, capture: true })
      window.addEventListener('wheel', onWheel, { passive: false, capture: true })
      window.addEventListener('scroll', restorePosition, { passive: true })
      restorePosition()

      release = () => {
        window.removeEventListener('touchstart', onTouchStart, true)
        window.removeEventListener('touchmove', onTouchMove, true)
        window.removeEventListener('wheel', onWheel, true)
        window.removeEventListener('scroll', restorePosition)
        for (let i = saved.length - 1; i >= 0; i--) {
          const item = saved[i]
          if (item.value) item.el.style.setProperty(item.property, item.value, item.priority)
          else item.el.style.removeProperty(item.property)
        }
        html.removeAttribute('data-hero-video-scroll-lock')
        restorePosition()
        if (lenis && !lenisWasStopped && window.lenis === lenis) lenis.start()
        locked = false
        release = null
      }
    }

    const unlock = () => {
      if (locked && release) release()
    }

    const sync = () => {
      const s = state.current
      const real = s.expanded || s.manual || !v.muted
      if (!closed && !ended && real && !v.paused && !v.ended) lock()
      else unlock()
    }

    const onPlay = () => {
      ended = false
      sync()
    }
    const onPause = () => unlock()
    const onEnded = () => {
      ended = true
      unlock()
    }
    v.addEventListener('play', onPlay)
    v.addEventListener('playing', sync)
    v.addEventListener('pause', onPause)
    v.addEventListener('ended', onEnded)
    v.addEventListener('emptied', onPause)
    v.addEventListener('volumechange', sync)

    const isSpace = (e) => e.key === ' ' || e.code === 'Space' || e.key === 'Spacebar'
    const onKeyDown = (e) => {
      const s = state.current
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      const target = e.target
      if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return

      const expanded = s.expanded && !closed
      const space = isSpace(e)
      const arrow = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
      const inside = target instanceof Node && (rootRef.current?.contains(target) || panelRef.current?.contains(target))
      const cardActive = !expanded && s.manual && (locked || inside)

      if (locked && ['PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) {
        e.preventDefault()
        return
      }
      if (!expanded && !cardActive) {
        if (locked && (space || arrow)) e.preventDefault()
        return
      }
      if (!space && !arrow) return

      e.preventDefault()
      // Preserve the expanded player's existing previous/next episode shortcuts.
      if (expanded && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return
      e.stopPropagation()

      if (space) {
        suppressSpaceUp = true
        if (e.repeat) return
        if (v.paused || v.ended) v.play().catch(() => {})
        else v.pause()
        return
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const delta = e.key === 'ArrowRight' ? 5 : -5
        const duration = Number.isFinite(v.duration) ? v.duration : v.currentTime + 5
        v.currentTime = Math.max(0, Math.min(duration, v.currentTime + delta))
      } else if (e.key === 'ArrowUp') {
        v.volume = Math.min(1, v.volume + 0.1)
      } else if (e.key === 'ArrowDown') {
        v.volume = Math.max(0, v.volume - 0.1)
      }
    }
    const onKeyUp = (e) => {
      if (isSpace(e) && suppressSpaceUp) {
        e.preventDefault()
        suppressSpaceUp = false
      }
    }
    // Capture before the existing controls handler changes keyboard-focus state;
    // that handler is independent of this one for these prevented defaults.
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('keyup', onKeyUp, true)

    control.current = {
      sync,
      close: () => {
        closed = true
        unlock()
      },
      open: () => {
        closed = false
        ended = false
      },
      startCard: () => {
        closed = false
        ended = false
      },
    }
    sync()

    return () => {
      unlock()
      control.current = null
      v.removeEventListener('play', onPlay)
      v.removeEventListener('playing', sync)
      v.removeEventListener('pause', onPause)
      v.removeEventListener('ended', onEnded)
      v.removeEventListener('emptied', onPause)
      v.removeEventListener('volumechange', sync)
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('keyup', onKeyUp, true)
    }
  }, [videoRef, rootRef, listRef, panelRef])

  useEffect(() => {
    control.current?.sync()
  }, [expanded, manual, playing, muted])

  return control
}
