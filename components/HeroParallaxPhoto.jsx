'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import styles from './HeroParallaxPhoto.module.css'
import { announceHeroIntro, getHeroIntro, onHeroIntro, resetHeroIntro, HERO_TIMELINE } from '@/lib/heroIntro'
import useDesktopHeroTitleIntro from './useDesktopHeroTitleIntro'

// The hero photo split into four depth layers, far to near. As the hero scrolls out, the far layers
// lag and the near ones lead. The shift amounts per breakpoint live in app/HomeHero.module.css.
//
// Every moving piece has two nested boxes:
// - the outer box carries the scroll shift. It is written here, as a plain transform, in the same
//   frame in which Lenis moves the page;
// - the inner box carries the entrance. It is a CSS animation (HeroParallaxPhoto.module.css), so it
//   runs on the compositor and stays smooth while the page is still busy hydrating.
// The two add up, so scrolling during the entrance never jumps.

const WIDTHS = [1280, 1920, 2560]
const LAYERS = [0, 1, 2, 3].map((n) => ({
  avif: WIDTHS.map((w) => `/hero-parallax/layer-${n}-${w}.avif ${w}w`).join(', '),
  webp: WIDTHS.map((w) => `/hero-parallax/layer-${n}-${w}.webp ${w}w`).join(', '),
  src: `/hero-parallax/layer-${n}-1920.webp`,
}))
const SIZES = '150vw'
const ALT = 'Mlha a dům v toskánské krajině'

// Normalized tips of the cypresses in layer 2.
const CYPRESS_TIPS = [[0.52266, 0.3857], [0.55234, 0.37163], [0.62187, 0.41735], [0.74297, 0.3939], [0.79844, 0.41852]]
const CYPRESS_OVERLAP = 0.18

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

// Must match the entrance in HeroParallaxPhoto.module.css: 1850 ms per layer, 60 ms stagger.
const INTRO_TOTAL = 1850 + 3 * 60
// Longest wait for the layer images before the entrance starts anyway.
const IMAGE_TIMEOUT = 3000
// A short pause once the decoded layers have been painted, before the entrance begins.
const INTRO_DELAY = 600
// Module state survives client-side navigation, so the intro plays only once per full page load.
const introSession = { claimed: false, done: false, owner: null }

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

// Resolves once the image is loaded and decoded, or has failed: either way it is safe to reveal.
function imageReady(img, cleanups) {
  return new Promise((resolve) => {
    const decode = () => {
      if (img.decode) img.decode().catch(() => {}).then(resolve)
      else resolve()
    }
    if (img.complete) {
      decode()
      return
    }
    img.addEventListener('load', decode, { once: true })
    img.addEventListener('error', resolve, { once: true })
    cleanups.push(() => {
      img.removeEventListener('load', decode)
      img.removeEventListener('error', resolve)
    })
  })
}

export default function HeroParallaxPhoto() {
  const rootRef = useRef(null)
  const reduced = useReducedMotion()
  useDesktopHeroTitleIntro(rootRef)

  // Entrance: data-intro goes pending -> running -> done. While pending the layers are hidden
  // (CSS shows them anyway after a few seconds, so a failed script never leaves the hero blank).
  useIsoLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return undefined
    const query = window.matchMedia(REDUCED_MOTION)
    let disposed = false
    let started = false
    const timers = []
    const cleanups = []

    const finish = () => {
      introSession.claimed = true
      introSession.done = true
      root.dataset.intro = 'done'
      announceHeroIntro('skipped')
    }

    // React Strict Mode reattaches the same element; a different mount must not replay the intro.
    const controller = root.closest('[data-testid="homepage-container"]') ? window.__heroIntroController : null
    if (controller && introSession.controller !== controller) {
      resetHeroIntro()
      introSession.claimed = false
      introSession.done = false
      introSession.controller = controller
      root.dataset.intro = 'pending'
    }
    const resuming = introSession.claimed && !introSession.done && introSession.owner === root
    if ((query.matches && !controller) || (introSession.claimed && !resuming)) {
      finish()
      return undefined
    }
    introSession.claimed = true
    introSession.owner = root

    const watchEnd = () => {
      // The foreground layer ends last.
      const last = root.querySelector('[data-depth="3"] > *')
      const onEnd = (event) => {
        if (event.target === last) finish()
      }
      last?.addEventListener('animationend', onEnd)
      cleanups.push(() => last?.removeEventListener('animationend', onEnd))
      timers.push(setTimeout(finish, INTRO_TOTAL + 400))
    }

    const start = () => {
      if (started || disposed || introSession.done) return
      started = true
      if (query.matches) {
        finish()
        return
      }
      // The loader has already decoded and painted the initial scene.
      if (controller) {
        root.dataset.intro = 'running'
        announceHeroIntro('started')
        watchEnd()
        return
      }
      // One frame for the decoded images to be painted (still hidden) and promoted, then go.
      const raf = requestAnimationFrame(() => {
        if (disposed) return
        timers.push(setTimeout(() => {
          if (disposed || introSession.done) return
          if (query.matches) {
            if (controller) controller.reduced = true
            finish()
            return
          }
          root.dataset.intro = 'running'
          announceHeroIntro('started')
          watchEnd()
        }, controller ? HERO_TIMELINE.background : INTRO_DELAY))
      })
      cleanups.push(() => cancelAnimationFrame(raf))
    }

    const onPreference = () => {
      if (query.matches) finish()
    }
    query.addEventListener('change', onPreference)
    cleanups.push(() => query.removeEventListener('change', onPreference))

    if (root.dataset.intro === 'running') {
      watchEnd()
    } else if (controller) {
      const begin = () => {
        if (controller.exited) start()
      }
      window.addEventListener('hero-loader-exited', begin)
      cleanups.push(() => window.removeEventListener('hero-loader-exited', begin))
      controller.hydrate()
      begin()
    } else {
      // Wait for every layer, then for a quiet moment after hydration, so the first frames are not dropped.
      const images = [...root.querySelectorAll('img')].map((img) => imageReady(img, cleanups))
      Promise.all(images).then(() => {
        if (disposed) return
        if (typeof window.requestIdleCallback === 'function') {
          const idle = window.requestIdleCallback(start, { timeout: 250 })
          cleanups.push(() => window.cancelIdleCallback(idle))
        } else {
          timers.push(setTimeout(start, 50))
        }
      })
      timers.push(setTimeout(start, IMAGE_TIMEOUT))
    }

    // Navigating away ends the intro, so returning to the hero does not replay it.
    return () => {
      disposed = true
      timers.forEach(clearTimeout)
      cleanups.forEach((remove) => remove())
      queueMicrotask(() => {
        if (!root.isConnected) introSession.done = true
      })
    }
  }, [])

  // Mobile: keep a visual copy of the headline behind the house, cypresses and foreground trees, during the intro and at rest.
  // An inverse mask reproduces the layers' occlusion while keeping the text above the dark overlays.
  useEffect(() => {
    const root = rootRef.current
    const heroCard = root?.parentElement?.parentElement
    const title = heroCard?.querySelector('[data-testid="hero-title"]')
    if (!root || !heroCard || !title) return undefined

    const mobile = window.matchMedia('(max-width: 639px) and (min-height: 481px)')
    const reduce = window.matchMedia(REDUCED_MOTION)
    let stage = null
    let animation = null
    let frameId = 0
    let update = null
    let renderedLanguage = ''
    let disposed = false
    let beginPrepared = null

    const clear = () => {
      beginPrepared = null
      window.cancelAnimationFrame(frameId)
      frameId = 0
      animation?.cancel()
      animation = null
      stage?.remove()
      stage = null
      update = null
      title.style.removeProperty('top')
      heroCard.querySelector('[data-testid="hero-video-entry"]')?.style.removeProperty('--entry-title-top')
      delete title.dataset.depthIntro
    }

    const refresh = () => {
      if (disposed) return
      if (stage) update(true)
    }

    const sync = (prepare = false) => {
      if (disposed) return
      const intro = getHeroIntro()
      const preparing = prepare === true && intro.status === 'pending' && !reduce.matches
      if (!mobile.matches) {
        if (stage) clear()
        return
      }
      const still = reduce.matches || intro.status === 'skipped' || intro.status === 'done'
      if (intro.status === 'pending' && !still && !preparing) return
      if (stage) {
        if (beginPrepared && intro.status !== 'pending') {
          const begin = beginPrepared
          beginPrepared = null
          begin(getHeroIntro())
        }
        if (reduce.matches && animation) {
          animation.cancel()
          animation = null
          window.cancelAnimationFrame(frameId)
          frameId = 0
          update(true)
        }
        return
      }

      const ns = 'http://www.w3.org/2000/svg'
      const make = (name, attrs = {}) => {
        const el = document.createElementNS(ns, name)
        for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value))
        return el
      }
      const suffix = Math.random().toString(36).slice(2)
      const maskId = 'hero-title-mask-' + suffix
      const filterId = 'hero-title-invert-' + suffix
      const svg = make('svg', { 'aria-hidden': 'true' })
      svg.setAttribute('style', 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none')
      const defs = make('defs')
      const filter = make('filter', { id: filterId, filterUnits: 'userSpaceOnUse', x: 0, y: 0, 'color-interpolation-filters': 'sRGB' })
      const transfer = make('feComponentTransfer')
      transfer.appendChild(make('feFuncA', { type: 'table', tableValues: '1 0' }))
      filter.appendChild(transfer)
      const mask = make('mask', { id: maskId, maskUnits: 'userSpaceOnUse', x: 0, y: 0 })
      mask.style.maskType = 'alpha'
      const group = make('g', { filter: 'url(#' + filterId + ')' })
      const shapes = [...root.querySelectorAll('[data-depth]')]
        .filter((layer) => layer.dataset.depth === '2' || layer.dataset.depth === '3')
        .map((layer) => {
          const img = layer.querySelector('img')
          const shape = make('image', { href: img.currentSrc || img.src, preserveAspectRatio: 'none' })
          group.appendChild(shape)
          return { depth: layer.dataset.depth, img, shape }
        })
      mask.appendChild(group)
      defs.appendChild(filter)
      defs.appendChild(mask)
      svg.appendChild(defs)

      stage = document.createElement('div')
      stage.className = styles.titleStage
      stage.dataset.testid = 'hero-title-intro'
      stage.setAttribute('aria-hidden', 'true')
      const masked = document.createElement('div')
      masked.className = styles.titleMask
      masked.style.mask = 'url(#' + maskId + ')'
      masked.style.webkitMaskImage = 'url(#' + maskId + ')'

      const copy = title.cloneNode(true)
      copy.removeAttribute('data-testid')
      copy.style.removeProperty('top')
      copy.className = [...title.classList].filter((name) => !name.includes('HomeHero_enter__')).join(' ') + ' ' + styles.titleDepth
      masked.appendChild(copy)
      stage.appendChild(svg)
      stage.appendChild(masked)
      heroCard.appendChild(stage)
      title.dataset.depthIntro = 'running'
      renderedLanguage = title.getAttribute('data-language') + title.textContent

      const placeTitle = () => {
        const base = heroCard.getBoundingClientRect()
        const rootRect = root.getBoundingClientRect()
        const slope = shapes.find((item) => item.depth === '2')
        if (!slope || !base.width || !base.height) return
        const photoStyle = getComputedStyle(root.parentElement)
        const fraction = (name, fallback) => {
          const value = parseFloat(photoStyle.getPropertyValue(name))
          return Number.isFinite(value) ? value / 100 : fallback
        }
        const iw = slope.img.naturalWidth || 1280
        const ih = slope.img.naturalHeight || 853
        const w = rootRect.width
        const h = rootRect.height
        const cover = Math.max(w / iw, h / ih)
        const rw = iw * cover
        const rh = ih * cover
        const pos = getComputedStyle(slope.img).objectPosition.split(' ').map((v) => parseFloat(v) / 100)
        const ox = (w - rw) * pos[0]
        const oy = (h - rh) * pos[1]
        const scale = parseFloat(photoStyle.getPropertyValue('--photo-scale')) || 1
        const tx = fraction('--photo-x', 0) * w
        const ty = fraction('--photo-y', 0) * h
        // Base framing uses a centered transform origin.
        const zoomX = w * .5
        const zoomY = h * .5

        title.style.removeProperty('top')
        const rect = title.getBoundingClientRect()
        const lead = title.firstElementChild
        const font = parseFloat(getComputedStyle(lead).fontSize)
        // Use the second-highest cypress tip within the headline, so a few tips cut into the letters.
        const tips = []
        for (const [nx, ny] of CYPRESS_TIPS) {
          const screenX = rootRect.left - base.left + zoomX + tx + (ox + nx * rw - zoomX) * scale
          const screenY = rootRect.top - base.top + zoomY + ty + (oy + ny * rh - zoomY) * scale
          const left = rect.left - base.left
          if (screenX >= left + font * .1 && screenX <= left + rect.width - font * .1) tips.push(screenY)
        }
        tips.sort((a, b) => a - b)
        const edge = tips.length ? tips[Math.min(1, tips.length - 1)] : null

        const marker = document.createElement('span')
        marker.style.cssText = 'display:inline-block;width:0;height:0;padding:0;margin:0;border:0;vertical-align:baseline'
        ;(lead.lastElementChild || lead).appendChild(marker)
        const baseline = marker.getBoundingClientRect().top - rect.top
        marker.remove()

        const initialTop = rect.top - base.top
        const desiredTop = edge === null ? initialTop : edge + font * CYPRESS_OVERLAP - baseline
        const currentTop = parseFloat(getComputedStyle(title).top)
        title.style.top = (currentTop + desiredTop - (rect.top - base.top)) + 'px'
        const entry = heroCard.querySelector('[data-testid="hero-video-entry"]')
        if (entry) entry.style.setProperty('--entry-title-top', (title.getBoundingClientRect().top - base.top) + 'px')

        const next = title.getBoundingClientRect()
        Object.assign(copy.style, {
          left: (next.left - base.left) + 'px',
          top: (next.top - base.top) + 'px',
          width: next.width + 'px',
          margin: '0',
        })
        for (const name of ['--lead', '--room', '--lead-em']) {
          copy.style.setProperty(name, getComputedStyle(title).getPropertyValue(name))
        }
        for (const el of [filter, mask]) {
          el.setAttribute('width', String(base.width))
          el.setAttribute('height', String(base.height))
        }
      }

      let startedAt = performance.now()
      let positions = null
      let maskVersion = 0
      update = (layout = false) => {
        if (layout) maskVersion++
        if (!stage) return
        if (layout) {
          positions = shapes.map(({ img }) => getComputedStyle(img).objectPosition.split(' ').map((v) => parseFloat(v) / 100))
          placeTitle()
        }
        if (!positions) positions = shapes.map(({ img }) => getComputedStyle(img).objectPosition.split(' ').map((v) => parseFloat(v) / 100))
        // Read all geometry before writing any SVG attributes.
        const base = heroCard.getBoundingClientRect()
        const rects = shapes.map(({ img }) => img.getBoundingClientRect())
        shapes.forEach(({ img, shape }, index) => {
          const r = rects[index]
          if (!img.naturalWidth || !img.naturalHeight) return
          const src = img.currentSrc || img.src
          if (shape.getAttribute('href') !== src) shape.setAttribute('href', src)
          const scale = Math.max(r.width / img.naturalWidth, r.height / img.naturalHeight)
          const width = img.naturalWidth * scale
          const height = img.naturalHeight * scale
          const pos = positions[index]
          const values = {
            x: r.left - base.left + (r.width - width) * pos[0],
            y: r.top - base.top + (r.height - height) * pos[1],
            width,
            height,
          }
          for (const [key, value] of Object.entries(values)) {
            const rounded = value.toFixed(2)
            if (shape.getAttribute(key) !== rounded) shape.setAttribute(key, rounded)
          }
        })
      }
      update(true)

      const controlled = !!heroCard.closest('[data-testid="homepage-container"]')
      const headlineDelay = controlled ? HERO_TIMELINE.headline : 0
      const headlineDuration = controlled ? HERO_TIMELINE.headlineDuration : 2000
      const animateTitle = (current) => {
        const elapsed = Math.max(0, performance.now() - current.at)
        const unchanged = reduce.matches || current.status === 'skipped' || current.status === 'done'
        if (!unchanged && current.status === 'started' && elapsed < headlineDelay + headlineDuration) {
        const rect = title.getBoundingClientRect()
        const distance = Math.max(rect.height + 130, heroCard.getBoundingClientRect().height * .25)
        animation = copy.animate([
          { transform: 'translate3d(0, ' + distance + 'px, 0)' },
          { transform: 'translate3d(0, 0, 0)' },
        ], {
          duration: headlineDuration,
          delay: headlineDelay,
          easing: controlled ? HERO_TIMELINE.easing : 'cubic-bezier(0.25, 0.3, 0.15, 1)',
          fill: 'both',
        })
          animation.currentTime = elapsed
        }
      }
      if (preparing) {
        beginPrepared = (current) => {
          startedAt = performance.now()
          animateTitle(current)
          if (!frameId && stage) frameId = window.requestAnimationFrame(tick)
        }
      } else {
        animateTitle(intro)
      }

      const tick = () => {
        frameId = 0
        if (!stage) return
        update(false)
        if (beginPrepared) return
        const moving = !reduce.matches && (
          root.dataset.intro !== 'done' ||
          (animation && animation.playState === 'running') ||
          performance.now() - startedAt < 100
        )
        if (moving && performance.now() - startedAt < 8000) {
          frameId = window.requestAnimationFrame(tick)
        }
      }
      const requestUpdate = () => {
        if (!frameId && stage) frameId = window.requestAnimationFrame(tick)
      }
      // After the intro, derive the scrolling mask from cached geometry instead of reading layout.
      let maskCache = null
      const scrollUpdate = () => {
        if (!stage) return
        const motion = root.__scrollParallax
        if (!motion || root.dataset.intro !== 'done' || (animation && animation.playState === 'running')) {
          maskCache = null
          requestUpdate()
          return
        }
        if (!maskCache || maskCache.positions !== positions || maskCache.version !== maskVersion) {
          update(false)
          const base = heroCard.getBoundingClientRect()
          const box = root.getBoundingClientRect()
          const ox = box.left - base.left + motion.zoomX * box.width
          const oy = box.top - base.top + motion.zoomY * box.height
          maskCache = {
            positions,
            version: maskVersion,
            ox,
            oy,
            rest: shapes.map(({ shape }) => {
              const x = parseFloat(shape.getAttribute('x'))
              const y = parseFloat(shape.getAttribute('y'))
              const width = parseFloat(shape.getAttribute('width'))
              const height = parseFloat(shape.getAttribute('height'))
              return {
                x: ox + (x - ox) / motion.s,
                y: oy + (y - oy - motion.y) / motion.s,
                width: width / motion.s,
                height: height / motion.s,
              }
            }),
          }
          return
        }
        const { ox, oy, rest } = maskCache
        shapes.forEach(({ shape }, index) => {
          const r = rest[index]
          const values = {
            x: ox + (r.x - ox) * motion.s,
            y: oy + motion.y + (r.y - oy) * motion.s,
            width: r.width * motion.s,
            height: r.height * motion.s,
          }
          for (const key in values) {
            const value = values[key].toFixed(2)
            if (Number.isFinite(values[key]) && shape.getAttribute(key) !== value) shape.setAttribute(key, value)
          }
        })
      }

      stage.__requestUpdate = requestUpdate
      stage.__scrollUpdate = scrollUpdate
      requestUpdate()
    }

    const onScroll = () => {
      // Lenis updates both the background and its matching headline mask in the same frame.
      const current = window.lenis
      if (current && root.dataset.parallaxDriven === 'true') return
      // The mobile parallax frame also updates the headline mask.
      if (root.__scrollParallax && root.dataset.parallaxDriven === 'true') return
      if (stage?.__requestUpdate) stage.__requestUpdate()
    }
    let resizeFrame = 0
    const onResize = () => {
      window.cancelAnimationFrame(resizeFrame)
      resizeFrame = window.requestAnimationFrame(() => {
        if (!mobile.matches) {
          if (stage) clear()
        } else if (stage) {
          refresh()
        } else {
          sync()
        }
      })
    }
    const onPreference = () => {
      sync()
      onScroll()
    }

    const off = onHeroIntro(() => sync())
    const prepare = () => sync(true)
    window.addEventListener('hero-loader-prepare', prepare)
    const observer = new MutationObserver(() => {
      const current = title.getAttribute('data-language') + title.textContent
      if (stage && current !== renderedLanguage) {
        clear()
        sync()
      }
    })
    observer.observe(title, { childList: true, characterData: true, attributes: true, attributeFilter: ['data-language'] })
    const resizeObserver = new ResizeObserver(onResize)
    resizeObserver.observe(heroCard)

    const images = [...root.querySelectorAll('img')]
    const onImage = () => {
      if (stage) refresh()
    }
    images.forEach((img) => img.addEventListener('load', onImage))
    document.fonts?.ready.then(onImage)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize)
    reduce.addEventListener('change', onPreference)
    mobile.addEventListener('change', onResize)
    sync()

    return () => {
      disposed = true
      off()
      window.removeEventListener('hero-loader-prepare', prepare)
      clear()
      observer.disconnect()
      resizeObserver.disconnect()
      window.cancelAnimationFrame(resizeFrame)
      images.forEach((img) => img.removeEventListener('load', onImage))
      images.forEach((img) => img.removeEventListener('load', onImage))
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
      reduce.removeEventListener('change', onPreference)
      mobile.removeEventListener('change', onResize)
    }
  }, [])

  // Scroll: progress 0 while the hero top is at or below the viewport top, 1 once its bottom reaches it.
  // Lenis emits its scroll event right after it moves the page inside its own animation frame, so the
  // layers are written in that same frame. Without Lenis (or before it exists) native scroll events drive it.
  useEffect(() => {
    if (reduced) return undefined
    const root = rootRef.current
    // The photo frame holds the per-breakpoint shift amounts; the card is what scrolls out.
    const frame = root?.parentElement
    const card = frame?.parentElement
    if (!root || !frame || !card) return undefined

    const layers = [...root.querySelectorAll('[data-depth]')]
    // The sunlight and the clear spot move with the house layer.
    const followers = [...root.querySelectorAll('[data-follow]')]
    let top = 0
    let height = 1
    let shift = [0, 0, 0, 0]
    let cover = 0
    let last = -1
    let lenis = null
    let offLenis = null
    let scrollFrame = 0
    let releaseTimer = 0
    let promoted = false
    const liteQuery = window.matchMedia('(max-width: 899.98px), (pointer: coarse)')
    let lite = liteQuery.matches
    let cachedScroll = window.scrollY
    let maskStage = null
    let zoomX = 0.5
    let zoomY = 0.2

    const release = () => {
      releaseTimer = 0
      promoted = false
      for (const el of [...layers, ...followers]) el.style.removeProperty('will-change')
    }
    let inView = true
    root.dataset.heroVisible = 'true'
    const promote = () => {
      if (!promoted && inView) {
        promoted = true
        for (const el of [...layers, ...followers]) el.style.willChange = 'transform'
      }
    }
    // Prepare scrolling layers after the intro and release them when the hero leaves the viewport.
    const visibility = new IntersectionObserver((entries) => {
      inView = entries[entries.length - 1].isIntersecting
      if (liteQuery.matches) {
        root.dataset.heroVisible = inView && !document.hidden ? 'true' : 'false'
      }
      if (!inView) release()
      else {
        const home = root.closest('[data-testid="homepage-container"]')
        if (!home || home.dataset.heroSequence === 'complete') promote()
      }
    })
    const onIntroComplete = () => promote()

    const write = (scroll, moving = false) => {
      const p = Math.min(1, Math.max(0, (scroll - top) / height))
      if (Math.abs(p - last) < 0.00005) return
      if (last < 0 && p === 0) {
        // Initial rest state needs no compositor promotion.
      } else if (moving) {
        promote()
      }
      last = p
      // At the top the transform is cleared, so the rest state is exactly the original composite.
      const scale = (1 + p * (lite ? cover * 0.5 : cover)).toFixed(5)
      const dpr = window.devicePixelRatio || 1
      const at = (n) => {
        if (p === 0) return ''
        const y = Math.round(p * shift[n] * height * dpr) / dpr
        return 'translate3d(0, ' + y + 'px, 0) scale(' + scale + ')'
      }
      if (lite) {
        // Two independent movements on mobile: background (0, 1) and foreground (2, 3).
        const back = at(0)
        const front = at(3)
        layers[0].style.transform = back
        layers[1].style.transform = back
        layers[2].style.transform = front
        layers[3].style.transform = front
        for (const el of followers) el.style.transform = front
        const y = p === 0 ? 0 : Math.round(p * shift[3] * height * dpr) / dpr
        root.__scrollParallax = { y, s: p === 0 ? 1 : Number(scale), zoomX, zoomY }
      } else {
        for (let n = 0; n < 4; n++) layers[n].style.transform = at(n)
        const house = at(2)
        for (const el of followers) el.style.transform = house
      }
      if (moving) {
        if (lite) {
          if (!maskStage || !maskStage.isConnected) maskStage = card.querySelector('[data-testid="hero-title-intro"]')
          return maskStage?.__scrollUpdate || maskStage?.__requestUpdate
        }
        const mask = card.querySelector('[data-testid="hero-title-intro"]')
        mask?.__requestUpdate?.()
      }
    }

    const schedule = (scroll) => {
      cachedScroll = scroll
      if (scrollFrame) return
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0
        if (lite && document.hidden) return
        const updateMask = write(cachedScroll, true)
        if (typeof updateMask === 'function') updateMask()
      })
    }

    const attachLenis = () => {
      const current = window.lenis
      if (current === lenis) return
      offLenis?.()
      offLenis = null
      lenis = current || null
      if (lenis?.on) offLenis = lenis.on('scroll', (instance) => {
        if (lite) schedule(instance.animatedScroll)
        else write(instance.animatedScroll, true)
      })
    }

    const onNativeScroll = () => {
      attachLenis()
      if (!lenis) schedule(window.scrollY)
    }

    const measure = () => {
      const style = getComputedStyle(frame)
      shift = [0, 1, 2, 3].map((n) => (parseFloat(style.getPropertyValue('--par-' + n)) || 0) / 100)
      cover = parseFloat(style.getPropertyValue('--cover-scroll')) || 0
      lite = liteQuery.matches
      if (lite) {
        shift = shift.map((value) => value * 0.5)
        zoomX = (parseFloat(style.getPropertyValue('--zoom-x')) || 0) / 100
        zoomY = (parseFloat(style.getPropertyValue('--zoom-y')) || 0) / 100
      } else {
        delete root.__scrollParallax
      }
      const rect = card.getBoundingClientRect()
      top = (card.closest('[data-hero-track]')?.getBoundingClientRect().top ?? rect.top) + window.scrollY
      height = Math.max(1, rect.height)
      last = -1
      write(lenis ? lenis.animatedScroll : window.scrollY)
    }

    root.dataset.parallaxDriven = 'true'
    visibility.observe(card)
    window.addEventListener('hero-intro-complete', onIntroComplete)
    attachLenis()
    measure()
    // HomePageClient creates Lenis after this effect has run, so look again on the next frame.
    const raf = requestAnimationFrame(attachLenis)
    const onDocumentVisibility = () => {
      if (!lite) return
      root.dataset.heroVisible = inView && !document.hidden ? 'true' : 'false'
    }
    document.addEventListener('visibilitychange', onDocumentVisibility)
    liteQuery.addEventListener('change', measure)
    let observedSize = ''
    const observer = new ResizeObserver((entries) => {
      if (lite) {
        const box = entries[entries.length - 1].contentRect
        const size = box.width + 'x' + box.height
        if (size === observedSize) return
        observedSize = size
      }
      measure()
    })
    observer.observe(card)
    window.addEventListener('scroll', onNativeScroll, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      document.removeEventListener('visibilitychange', onDocumentVisibility)
      liteQuery.removeEventListener('change', measure)
      delete root.__scrollParallax
      delete root.dataset.heroVisible
      delete root.dataset.parallaxDriven
      visibility.disconnect()
      window.removeEventListener('hero-intro-complete', onIntroComplete)
      cancelAnimationFrame(raf)
      cancelAnimationFrame(scrollFrame)
      window.clearTimeout(releaseTimer)
      release()
      offLenis?.()
      observer.disconnect()
      window.removeEventListener('scroll', onNativeScroll)
      window.removeEventListener('resize', measure)
      for (const el of [...layers, ...followers]) el.style.transform = ''
    }
  }, [reduced])

  return (
    <div ref={rootRef} className={`${styles.root} ${reduced ? '' : styles.live}`} data-testid="hero-parallax" data-intro="pending" suppressHydrationWarning>
      <div className={styles.stack}>
        {LAYERS.map((layer, n) => {
          // The far layer and the house layer are preloaded by app/page.jsx.
          const priority = n === 0 || n === 2
          return (
            <div key={n} className={styles.layer} data-depth={n}>
              <div className={styles.intro}>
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
            </div>
          )
        })}
      </div>
      <noscript>
        <style>{'[data-testid="hero-parallax"]>div{opacity:1!important;animation:none!important}[data-testid="hero-title"]{opacity:1!important;visibility:visible!important;animation:none!important}'}</style>
      </noscript>
      <div className={styles.sunFrame} data-follow aria-hidden="true">
        <div className={styles.intro}>
          <div className={styles.sun} />
        </div>
      </div>
      <div className={styles.spotFrame} data-follow aria-hidden="true">
        <div className={styles.intro}>
          <div className={styles.spot} />
        </div>
      </div>
    </div>
  )
}
