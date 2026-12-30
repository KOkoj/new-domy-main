'use client'

import { useLayoutEffect } from 'react'
import styles from './HeroParallaxPhoto.module.css'
import { getHeroIntro, onHeroIntro, HERO_TIMELINE } from '@/lib/heroIntro'

const ease = (t) => {
  // Same quick start and gentle landing as the mobile headline.
  let lo = 0
  let hi = 1
  let u = t
  for (let i = 0; i < 12; i++) {
    u = (lo + hi) / 2
    const x = 3 * (1 - u) * (1 - u) * u * 0.25 + 3 * (1 - u) * u * u * 0.15 + u * u * u
    if (x < t) lo = u
    else hi = u
  }
  return 3 * (1 - u) * (1 - u) * u * 0.3 + 3 * (1 - u) * u * u + u * u * u
}

export default function useDesktopHeroTitleIntro(rootRef) {
  useLayoutEffect(() => {
    const root = rootRef.current
    const card = root?.parentElement?.parentElement
    const title = card?.querySelector('[data-testid="hero-title"]')
    if (!root || !card || !title) return undefined

    const desktop = window.matchMedia('(min-width: 1024px) and (prefers-reduced-motion: no-preference)')
    let stage = null
    let frame = 0
    let finished = false
    let timing = null

    const clear = () => {
      window.cancelAnimationFrame(frame)
      frame = 0
      stage?.remove()
      stage = null
      delete title.dataset.desktopIntro
    }
    const finish = () => {
      const hadStage = !!stage
      finished = true
      clear()
      // Do not replay the original fade when the original headline becomes visible again.
      if (hadStage) title.dataset.desktopIntro = 'done'
    }

    const start = (prepare = false) => {
      if (finished || stage) return
      const controller = card.closest('[data-testid="homepage-container"]') ? window.__heroIntroController : null
      if (controller && !controller.exited && !prepare) return
      const intro = getHeroIntro()
      if (!desktop.matches || intro.status === 'skipped') {
        finished = true
        return
      }
      if (intro.status !== 'started' && !(prepare && intro.status === 'pending')) return
      timing = { at: prepare ? null : intro.at }
      const controlled = !!card.closest('[data-testid="homepage-container"]')
      const headlineDelay = controlled ? HERO_TIMELINE.headline : 0
      const headlineDuration = controlled ? HERO_TIMELINE.headlineDuration : 2000
      if (!prepare && performance.now() - intro.at >= headlineDelay + headlineDuration) {
        finished = true
        return
      }

      const img = root.querySelector('[data-depth="3"] img')
      if (!img) return

      const ns = 'http://www.w3.org/2000/svg'
      const make = (name, attrs = {}) => {
        const el = document.createElementNS(ns, name)
        for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value))
        return el
      }
      const id = 'hero-desktop-title-' + Math.random().toString(36).slice(2)
      const svg = make('svg')
      svg.setAttribute('style', 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none')
      const defs = make('defs')
      const filter = make('filter', { id: id + '-invert' })
      const components = make('feComponentTransfer')
      components.appendChild(make('feFuncA', { type: 'table', tableValues: '1 0' }))
      filter.appendChild(components)
      const mask = make('mask', { id, maskUnits: 'userSpaceOnUse', x: 0, y: 0 })
      mask.style.maskType = 'alpha'
      const group = make('g', { filter: 'url(#' + id + '-invert)' })
      const shape = make('image', { href: img.currentSrc || img.src, preserveAspectRatio: 'none' })
      const extension = make('rect', { fill: '#000' })
      const foreground = make('g')
      foreground.appendChild(shape)
      foreground.appendChild(extension)
      group.appendChild(foreground)
      mask.appendChild(group)
      defs.appendChild(filter)
      defs.appendChild(mask)
      svg.appendChild(defs)

      stage = document.createElement('div')
      stage.className = styles.titleStage
      stage.dataset.testid = 'hero-title-desktop-intro'
      stage.setAttribute('aria-hidden', 'true')
      const masked = document.createElement('div')
      masked.className = styles.titleMask
      masked.style.mask = 'url(#' + id + ')'
      masked.style.webkitMaskImage = 'url(#' + id + ')'
      const copy = title.cloneNode(true)
      copy.removeAttribute('data-testid')
      copy.className = [...title.classList].filter((name) => !name.includes('HomeHero_enter__')).join(' ') + ' ' + styles.titleDepth
      masked.appendChild(copy)
      stage.appendChild(svg)
      stage.appendChild(masked)
      card.appendChild(stage)
      title.dataset.desktopIntro = 'running'

      // Find the highest foreground edge under the headline, so the mask can settle below every letter.
      let alpha = null
      try {
        const canvas = document.createElement('canvas')
        canvas.width = 320
        canvas.height = Math.round(320 * (img.naturalHeight || 853) / (img.naturalWidth || 1280))
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        alpha = { width: canvas.width, height: canvas.height, data: ctx.getImageData(0, 0, canvas.width, canvas.height).data }
      } catch (_) {}

      // Extract the foreground contour once. A narrow isolated tree should not cut
      // a large hole through the headline while the surrounding letters are visible.
      let contour = null
      if (alpha) {
        contour = []
        for (let ix = 0; ix < alpha.width; ix++) {
          let edge = 1
          for (let iy = 0; iy < alpha.height; iy++) {
            if (alpha.data[(iy * alpha.width + ix) * 4 + 3] > 24) {
              edge = iy / alpha.height
              break
            }
          }
          contour.push(edge)
        }
      }

      const path = make('path', { fill: '#000' })
      if (contour) {
        foreground.replaceChildren(path)
      }

      let cached = null
      const setAttr = (el, name, value) => {
        const next = String(value)
        if (el.getAttribute(name) !== next) el.setAttribute(name, next)
      }
      const draw = () => {
        if (!stage) return
        frame = 0
        const preparing = timing.at === null
        const elapsed = preparing ? -1 : performance.now() - timing.at - headlineDelay
        if (!preparing && elapsed < 0 && cached) {
          frame = window.requestAnimationFrame(draw)
          return
        }
        const t = Math.min(1, Math.max(0, elapsed / headlineDuration))
        const progress = ease(t)
        const base = card.getBoundingClientRect()
        // The original headline stays in normal flow; only its visibility changes.
        const rect = title.getBoundingClientRect()
        const leadRect = title.firstElementChild.getBoundingClientRect()
        const ir = img.getBoundingClientRect()
        const geometry = [base.left, base.top, base.width, base.height, rect.left, rect.top, rect.width, rect.height, leadRect.left, leadRect.right, leadRect.bottom, ir.left, ir.top, ir.width, ir.height]
        let geometryChanged = !cached || cached.geometry.some((value, index) => value !== geometry[index])
        if (geometryChanged) cached = measureGeometry(base, rect, leadRect, ir, geometry)
        const { x, y, width, height, top, points, finalShift, distance } = cached
        const release = ease(Math.min(1, Math.max(0, (t - 0.12) / 0.88)))
        const shift = finalShift * release
        if (geometryChanged) {
          const titleStyle = getComputedStyle(title)
          Object.assign(copy.style, {
            left: (rect.left - base.left) + 'px',
            top: top + 'px',
            width: rect.width + 'px',
            margin: '0',
          })
          for (const name of ['--lead', '--room', '--lead-em']) copy.style.setProperty(name, titleStyle.getPropertyValue(name))
        }
        setAttr(path, 'd', 'M 0 ' + (base.height * 3) + ' ' +
          points.map(([sx, sy]) => 'L ' + sx + ' ' + (sy + shift).toFixed(2)).join(' ') +
          ' L ' + base.width + ' ' + (base.height * 3) + ' Z')
        setAttr(shape, 'x', x)
        setAttr(shape, 'y', y + shift)
        setAttr(shape, 'width', width)
        setAttr(shape, 'height', height)
        setAttr(extension, 'x', 0)
        setAttr(extension, 'y', y + shift + height - 2)
        setAttr(extension, 'width', base.width)
        setAttr(extension, 'height', base.height * 3)
        for (const el of [filter, mask]) {
          setAttr(el, 'x', 0)
          setAttr(el, 'y', 0)
          setAttr(el, 'width', base.width)
          setAttr(el, 'height', base.height)
        }
        setAttr(filter, 'filterUnits', 'userSpaceOnUse')
        const dpr = window.devicePixelRatio || 1
        const translate = Math.round(distance * (1 - progress) * dpr) / dpr
        copy.style.transform = 'translate3d(0, ' + translate + 'px, 0)'

        if (t >= 1) {
          finish()
          return
        }
        if (!preparing) frame = window.requestAnimationFrame(draw)
      }

      function measureGeometry(base, rect, leadRect, ir, geometry) {
        const cs = getComputedStyle(img)
        const iw = img.naturalWidth || 1280
        const ih = img.naturalHeight || 853
        const cover = Math.max(ir.width / iw, ir.height / ih)
        const width = iw * cover
        const height = ih * cover
        const pos = cs.objectPosition.split(' ').map((v) => parseFloat(v) / 100)
        const x = ir.left - base.left + (ir.width - width) * (Number.isFinite(pos[0]) ? pos[0] : 0.5)
        const y = ir.top - base.top + (ir.height - height) * (Number.isFinite(pos[1]) ? pos[1] : 0.5)

        const bottom = Math.max(rect.bottom, leadRect.bottom) - base.top
        const top = rect.top - base.top
        const points = []
        if (contour) {
          for (let sx = 0; sx <= base.width + 4; sx += 4) {
            const ix = Math.min(contour.length - 1, Math.max(0, Math.floor(((sx - x) / width) * contour.length)))
            points.push([sx, y + contour[ix] * height])
          }
        } else {
          points.push([0, bottom], [base.width, bottom])
        }

        const left = leadRect.left - base.left
        const right = leadRect.right - base.left
        const relevant = points.filter(([sx]) => sx >= left && sx <= right)
        const sorted = relevant.map((point) => point[1]).sort((a, b) => a - b)
        const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : bottom
        const threshold = median - rect.height * 0.42
        for (let i = 0; i < points.length; i++) {
          if (points[i][1] >= threshold) continue
          let j = i
          while (j < points.length && points[j][1] < threshold) j++
          const before = i > 0 ? points[i - 1][1] : (j < points.length ? points[j][1] : median)
          const after = j < points.length ? points[j][1] : before
          for (let k = i; k < j; k++) {
            points[k][1] = before + (after - before) * ((k - i + 1) / (j - i + 1))
          }
          i = j - 1
        }

        const edges = points.filter(([sx]) => sx >= left - 8 && sx <= right + 8).map((point) => point[1])
        const highest = edges.length ? Math.min(...edges) : bottom
        const lowest = edges.length ? Math.max(...edges) : bottom

        return {
          geometry, x, y, width, height, top, points,
          finalShift: Math.max(0, bottom + 12 - highest),
          distance: Math.max(rect.height + 20, lowest - top + 12),
        }
      }

      resume = draw
      draw()
    }

    const onChange = () => {
      if (!desktop.matches && stage) finish()
    }
    const languageObserver = new MutationObserver(() => {
      if (stage) finish()
    })
    languageObserver.observe(title, { childList: true, characterData: true, attributes: true, attributeFilter: ['data-language'] })
    const prepare = () => start(true)
    const off = onHeroIntro(() => {
      const current = getHeroIntro()
      if (stage && timing && timing.at === null) {
        if (current.status === 'skipped') {
          finish()
        } else if (current.status === 'started') {
          timing.at = current.at
          frame = window.requestAnimationFrame(resume)
        }
      } else if (current.status === 'skipped' && !stage) {
        finish()
      } else {
        start()
      }
    })
    let resume = () => {}
    window.addEventListener('hero-loader-prepare', prepare)
    desktop.addEventListener('change', onChange)
    start()

    return () => {
      off()
      window.removeEventListener('hero-loader-prepare', prepare)
      languageObserver.disconnect()
      desktop.removeEventListener('change', onChange)
      clear()
    }
  }, [rootRef])
}
