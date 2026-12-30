// Signals between the hero parallax and the video card, so the card rises after the intro has begun.
const EVENT = 'hero-parallax-intro'

let intro = { status: 'pending', at: 0 }

export function announceHeroIntro(status) {
  // A later 'done' must not replace the moment the entrance actually started.
  if (status === 'skipped' && intro.status === 'started') return
  intro = { status, at: performance.now() }
  window.dispatchEvent(new Event(EVENT))
}

export function getHeroIntro() {
  return intro
}

export function onHeroIntro(listener) {
  window.addEventListener(EVENT, listener)
  return () => window.removeEventListener(EVENT, listener)
}
