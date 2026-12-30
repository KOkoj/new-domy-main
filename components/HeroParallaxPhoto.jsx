'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import styles from './HeroParallaxPhoto.module.css'
import { announceHeroIntro, getHeroIntro, onHeroIntro } from '@/lib/heroIntro'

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
    const resuming = introSession.claimed && !introSession.done && introSession.owner === root
    if (query.matches || (introSession.claimed && !resuming)) {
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
      // One frame for the decoded images to be painted (still hidden) and promoted, then go.
      const raf = requestAnimationFrame(() => {
        if (disposed) return
        timers.push(setTimeout(() => {
          if (disposed || introSession.done) return
          if (query.matches) {
            finish()
            return
          }
          root.dataset.intro = 'running'
          announceHeroIntro('started')
          watchEnd()
        }, INTRO_DELAY))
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

  // Mobile intro: a visual copy rises behind the distant slope and the nearer landscape layers.
  // An inverse mask of those layers reproduces their occlusion while keeping the text above the dark overlays.
  useEffect(() => {
    const root = rootRef.current
    const heroCard = root?.parentElement?.parentElement
    const title = heroCard?.querySelector('[data-testid="hero-title"]')
    if (!root || !heroCard || !title) return undefined

    const mobile = window.matchMedia('(max-width: 639px) and (min-height: 481px)')
    const reduce = window.matchMedia(REDUCED_MOTION)
    let stage = null
    let animation = null
    let timer = 0
    let frameId = 0
    let finished = false

    const end = () => {
      if (finished) return
      finished = true
      window.clearTimeout(timer)
      window.cancelAnimationFrame(frameId)
      animation?.cancel()
      stage?.remove()
      stage = null
      if (title.dataset.depthIntro) title.dataset.depthIntro = 'done'
      off()
    }

    const sync = () => {
      const intro = getHeroIntro()
      if (reduce.matches || !mobile.matches || intro.status === 'skipped') {
        end()
        return
      }
      if (intro.status !== 'started' || stage || finished) return
      const elapsed = performance.now() - intro.at
      if (elapsed >= 2000) {
        end()
        return
      }

      const rect = title.getBoundingClientRect()
      const frame = heroCard.getBoundingClientRect()
      const ns = 'http://www.w3.org/2000/svg'
      const make = (name, attrs = {}) => {
        const el = document.createElementNS(ns, name)
        for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value))
        return el
      }
      const suffix = Math.random().toString(36).slice(2)
      const maskId = 'hero-title-mask-' + suffix
      const filterId = 'hero-title-invert-' + suffix
      const bounds = { x: 0, y: 0, width: frame.width, height: frame.height }
      const svg = make('svg', { width: frame.width, height: frame.height, 'aria-hidden': 'true' })
      svg.setAttribute('style', 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none')
      const defs = make('defs')
      const filter = make('filter', { id: filterId, filterUnits: 'userSpaceOnUse', ...bounds, 'color-interpolation-filters': 'sRGB' })
      const transfer = make('feComponentTransfer')
      transfer.appendChild(make('feFuncA', { type: 'table', tableValues: '1 0' }))
      filter.appendChild(transfer)
      const mask = make('mask', { id: maskId, maskUnits: 'userSpaceOnUse', ...bounds })
      mask.style.maskType = 'alpha'
      const group = make('g', { filter: 'url(#' + filterId + ')' })
      const shapes = [...root.querySelectorAll('[data-depth]')]
        .filter((layer) => layer.dataset.depth !== '0')
        .map((layer) => {
          const img = layer.querySelector('img')
          const shape = make('image', { href: img.currentSrc || img.src, preserveAspectRatio: 'none' })
          group.appendChild(shape)
          return { img, shape, position: getComputedStyle(img).objectPosition.split(' ').map((v) => parseFloat(v) / 100) }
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
      copy.className = [...title.classList].filter((name) => !name.includes('HomeHero_enter__')).join(' ') + ' ' + styles.titleDepth
      Object.assign(copy.style, {
        left: (rect.left - frame.left) + 'px',
        top: (rect.top - frame.top) + 'px',
        width: rect.width + 'px',
        margin: '0',
      })
      for (const name of ['--lead', '--room', '--lead-em']) {
        copy.style.setProperty(name, getComputedStyle(title).getPropertyValue(name))
      }
      masked.appendChild(copy)
      stage.appendChild(svg)
      stage.appendChild(masked)
      heroCard.appendChild(stage)
      title.dataset.depthIntro = 'running'

      const updateMask = () => {
        const base = heroCard.getBoundingClientRect()
        for (const { img, shape, position } of shapes) {
          const r = img.getBoundingClientRect()
          if (!img.naturalWidth || !img.naturalHeight) continue
          const scale = Math.max(r.width / img.naturalWidth, r.height / img.naturalHeight)
          const width = img.naturalWidth * scale
          const height = img.naturalHeight * scale
          shape.setAttribute('x', String(r.left - base.left + (r.width - width) * position[0]))
          shape.setAttribute('y', String(r.top - base.top + (r.height - height) * position[1]))
          shape.setAttribute('width', String(width))
          shape.setAttribute('height', String(height))
        }
        frameId = window.requestAnimationFrame(updateMask)
      }
      updateMask()

      const distance = Math.max(rect.height + 130, frame.height * 0.25)
      animation = copy.animate([
        { transform: 'translate3d(0, ' + distance + 'px, 0)' },
        { transform: 'translate3d(0, 0, 0)' },
      ], {
        duration: 2000,
        easing: 'cubic-bezier(0.25, 0.3, 0.15, 1)',
        fill: 'both',
      })
      animation.currentTime = Math.max(0, elapsed)
      animation.onfinish = end
      timer = window.setTimeout(end, 2400 - elapsed)
    }

    const off = onHeroIntro(sync)
    const preference = () => {
      if (reduce.matches || !mobile.matches) end()
    }
    function endResize() {
      if (stage) end()
    }
    reduce.addEventListener('change', preference)
    mobile.addEventListener('change', preference)
    window.addEventListener('resize', endResize)
    sync()
    return () => {
      end()
      reduce.removeEventListener('change', preference)
      mobile.removeEventListener('change', preference)
      window.removeEventListener('resize', endResize)
      if (!root.isConnected) delete title.dataset.depthIntro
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

    const write = (scroll) => {
      const p = Math.min(1, Math.max(0, (scroll - top) / height))
      if (Math.abs(p - last) < 0.00005) return
      last = p
      // At the top the transform is cleared, so the rest state is exactly the original composite.
      const scale = (1 + p * cover).toFixed(5)
      const at = (n) => (p === 0 ? '' : `translate3d(0, ${(p * shift[n] * height).toFixed(2)}px, 0) scale(${scale})`)
      for (let n = 0; n < 4; n++) layers[n].style.transform = at(n)
      const house = at(2)
      for (const el of followers) el.style.transform = house
    }

    const attachLenis = () => {
      const current = window.lenis
      if (current === lenis) return
      offLenis?.()
      offLenis = null
      lenis = current || null
      if (lenis?.on) offLenis = lenis.on('scroll', (instance) => write(instance.animatedScroll))
    }

    const onNativeScroll = () => {
      attachLenis()
      if (!lenis) write(window.scrollY)
    }

    const measure = () => {
      const style = getComputedStyle(frame)
      shift = [0, 1, 2, 3].map((n) => (parseFloat(style.getPropertyValue(`--par-${n}`)) || 0) / 100)
      cover = parseFloat(style.getPropertyValue('--cover-scroll')) || 0
      const rect = card.getBoundingClientRect()
      top = rect.top + window.scrollY
      height = Math.max(1, rect.height)
      last = -1
      write(lenis ? lenis.animatedScroll : window.scrollY)
    }

    attachLenis()
    measure()
    // HomePageClient creates Lenis after this effect has run, so look again on the next frame.
    const raf = requestAnimationFrame(attachLenis)
    const observer = new ResizeObserver(measure)
    observer.observe(card)
    window.addEventListener('scroll', onNativeScroll, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(raf)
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
