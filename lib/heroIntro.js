// Signals between the hero parallax and the video card.
const EVENT = 'hero-parallax-intro'

// Single timeline for the homepage loader and intro. Sequence times start when the loader has fully exited.
export const HERO_TIMELINE = {
  loaderMin: 400,
  loaderMax: 5000,
  loaderExit: 500,
  reducedExit: 150,
  background: 0,
  headline: 900,
  headlineDuration: 1200,
  subtitle: 1700,
  nav: 1700,
  buttons: 2100,
  unlock: 2100,
  video: 2600,
  contentDuration: 850,
  reducedFade: 250,
  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
}

let intro = { status: 'pending', at: 0 }

export function announceHeroIntro(status) {
  // A later 'done' must not replace the moment the entrance actually started.
  if (status === 'skipped' && intro.status === 'started') return
  intro = { status, at: performance.now() }
  window.dispatchEvent(new Event(EVENT))
}

export function resetHeroIntro() {
  intro = { status: 'pending', at: 0 }
}

export function getHeroIntro() {
  return intro
}

export function onHeroIntro(listener) {
  window.addEventListener(EVENT, listener)
  return () => window.removeEventListener(EVENT, listener)
}

// Run nonessential work only after the homepage intro has finished and the browser is idle.
export function afterHeroIntro(callback) {
  let cancelled = false
  let idle = 0
  let timer = 0
  let fallback = 0

  const cleanup = () => {
    window.removeEventListener('hero-intro-complete', schedule)
    window.clearTimeout(fallback)
    window.clearTimeout(timer)
    if (idle && window.cancelIdleCallback) window.cancelIdleCallback(idle)
  }
  const run = () => {
    idle = 0
    timer = 0
    if (cancelled) return
    cancelled = true
    cleanup()
    callback()
  }
  function schedule() {
    if (cancelled || idle || timer) return
    if (typeof window.requestIdleCallback === 'function') {
      idle = window.requestIdleCallback(run, { timeout: 700 })
    } else {
      timer = window.setTimeout(run, 100)
    }
  }

  const home = document.querySelector('[data-testid="homepage-container"]')
  if ((home && home.dataset.heroSequence === 'complete') || (!home && !document.querySelector('[data-testid="hero-loader"]'))) {
    schedule()
  } else {
    window.addEventListener('hero-intro-complete', schedule)
    fallback = window.setTimeout(schedule, HERO_TIMELINE.loaderMax + HERO_TIMELINE.loaderExit + HERO_TIMELINE.video + HERO_TIMELINE.contentDuration + 6000)
  }
  return () => {
    cancelled = true
    cleanup()
  }
}
