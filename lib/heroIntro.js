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
