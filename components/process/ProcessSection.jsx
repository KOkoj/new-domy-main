'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import styles from './ProcessSection.module.css'

// Four engraved plates, one per step. The renderer and each plate's path data are fetched only
// once the section is near the viewport (the earlier single-scene plate lives in ./legacy).
const ProcessPlates = dynamic(() => import('./ProcessPlates'), { ssr: false })

// How long each step stays before the next one (ms), counted from the step change. The new
// plate takes about 3 s to be cut, so each one rests on the paper for 2-3 s.
const HOLD = [5400, 5800, 5800, 6200]

const COPY = {
  cs: {
    title: 'Čtyři kroky od prvního hovoru k předání klíčů.',
    more: 'Celý proces',
    steps: 'Kroky procesu',
    items: [
      ['Zadání & nabídka', 'Sepíšeme, co hledáte, a řekneme, jestli to v Itálii dává smysl.'],
      ['Výběr nemovitostí', 'Nabídky prověříme a komunikaci s italskou stranou vedeme my.'],
      ['Podpis & převod', 'Smlouvu, daně i formality zkontrolujeme dřív, než podepíšete.'],
      ['Péče po koupí', 'Po předání klíčů pomůžeme s účty, správou i prvním provozem.'],
    ],
  },
  en: {
    title: 'Four steps from the first call to handing over the keys.',
    more: 'Full process',
    steps: 'Process steps',
    items: [
      ['Brief & Proposal', 'We write down what you want and tell you whether it makes sense in Italy.'],
      ['Property Selection', 'We check the listings and handle all contact with the Italian side.'],
      ['Signing & Transfer', 'We review the contract, taxes, and formalities before you sign.'],
      ['Post-Purchase Support', 'After the keys, we help with utilities, management, and the first months.'],
    ],
  },
  it: {
    title: 'Quattro passi dalla prima chiamata alla consegna delle chiavi.',
    more: 'Processo completo',
    steps: 'Passi del processo',
    items: [
      ['Esigenze & proposta', 'Mettiamo per iscritto cosa cercate e vi diciamo se ha senso in Italia.'],
      ["Scelta dell'immobile", 'Verifichiamo le offerte e seguiamo noi i contatti con la parte italiana.'],
      ['Firma & trasferimento', 'Controlliamo contratto, tasse e formalità prima della firma.'],
      ['Assistenza post-acquisto', 'Dopo le chiavi vi aiutiamo con utenze, gestione e i primi mesi.'],
    ],
  },
}

export default function ProcessSection({ language = 'cs' }) {
  const t = COPY[language] || COPY.cs
  const rootRef = useRef(null)
  const stageRef = useRef(null)
  const listRef = useRef(null)
  const swipe = useRef(null)

  const [step, setStep] = useState(0)
  const [cycle, setCycle] = useState(0)
  const [near, setNear] = useState(false)
  const [started, setStarted] = useState(false)
  const [inView, setInView] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [pageHidden, setPageHidden] = useState(false)
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduced(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    const onVisibility = () => setPageHidden(document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      mq.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return undefined
    // Fetch and mount the plates a viewport ahead; run the steps only while the section is seen.
    const nearIo = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setNear(true); nearIo.disconnect() }
    }, { rootMargin: '100% 0px' })
    let first = true
    const viewIo = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1]
      // A section taller than the viewport also counts once it fills 40% of the screen.
      const tall = entry.boundingClientRect.height > window.innerHeight
      const visible = entry.isIntersecting && (
        entry.intersectionRatio >= 0.4 ||
        (tall && entry.intersectionRect.height >= window.innerHeight * 0.4)
      )
      setInView(visible)
      if (visible && first) {
        first = false
        setStep(0)
        setStarted(true)
      }
    }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) })
    nearIo.observe(root)
    viewIo.observe(root)
    return () => { nearIo.disconnect(); viewIo.disconnect() }
  }, [])

  const playing = started && inView && !hovered && !focused && !pageHidden && !reduced

  const goTo = useCallback((next) => {
    setStep(((next % 4) + 4) % 4)
    setCycle((c) => c + 1)
  }, [])

  // The active step's progress line is a CSS animation; its end advances the plate, and pausing
  // it (off-screen, hover, focus, the pause button) pauses the step with no timer left running.
  const onProgressEnd = (event) => {
    if (event.target === event.currentTarget && playing) goTo(step + 1)
  }

  const onKeyDown = (event) => {
    const keys = { ArrowRight: step + 1, ArrowDown: step + 1, ArrowLeft: step - 1, ArrowUp: step - 1, Home: 0, End: 3 }
    if (!(event.key in keys)) return
    event.preventDefault()
    const next = ((keys[event.key] % 4) + 4) % 4
    goTo(next)
    listRef.current?.querySelectorAll('button')[next]?.focus()
  }

  // Keyboard focus pauses; a mouse click on a step does not (it restarts the step instead).
  const onFocus = (event) => {
    if (event.target.matches?.(':focus-visible')) setFocused(true)
  }
  const onBlur = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
  }

  const onPointerDown = (event) => {
    if (event.pointerType === 'mouse') return
    swipe.current = { x: event.clientX, y: event.clientY }
  }
  const onPointerUp = (event) => {
    const s = swipe.current
    swipe.current = null
    if (!s) return
    const dx = event.clientX - s.x
    const dy = event.clientY - s.y
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.4) goTo(step + (dx < 0 ? 1 : -1))
  }

  // Reserve room for the longest description so switching steps never moves the content below.
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return undefined
    const desktop = window.matchMedia('(min-width: 960px)')
    const measure = () => {
      if (!desktop.matches) {
        list.style.removeProperty('min-height')
        return
      }
      let base = 0
      let longest = 0
      for (const li of list.children) {
        const text = li.querySelector('[data-process-description]')
        const box = text?.parentElement?.parentElement
        if (!text || !box) continue
        base += li.getBoundingClientRect().height - box.getBoundingClientRect().height - (parseFloat(getComputedStyle(box).marginTop) || 0)
        longest = Math.max(longest, text.getBoundingClientRect().height + 4)
      }
      const total = Math.ceil(base + longest)
      list.style.minHeight = total + 'px'
    }
    let frame = 0
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    measure()
    const observer = new ResizeObserver(schedule)
    observer.observe(list)
    list.querySelectorAll('[data-process-description]').forEach((el) => observer.observe(el))
    desktop.addEventListener('change', schedule)
    document.fonts?.ready.then(schedule)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      desktop.removeEventListener('change', schedule)
    }
  }, [language])

  // Reading the steps holds the current one; hovering the plate does not.
  const hoverPause = {
    onPointerEnter: (e) => { if (e.pointerType === 'mouse') setHovered(true) },
    onPointerLeave: () => setHovered(false),
  }

  return (
    <section
      ref={rootRef}
      className={styles.section}
      data-testid="how-it-works-section"
      data-playing={playing ? 'true' : 'false'}
      data-step={step + 1}
      aria-labelledby="process-title"
      onFocus={onFocus}
      onBlur={onBlur}
    >
      <div className={styles.text}>
        <h2 id="process-title" className={styles.title}>{t.title}</h2>

        <ol ref={listRef} className={styles.steps} aria-label={t.steps} onKeyDown={onKeyDown} {...hoverPause} data-testid="process-steps">
          {t.items.map(([label, sub], index) => {
            const active = index === step
            return (
              <li key={index} className={styles.step} data-active={active ? 'true' : undefined}>
                <button
                  type="button"
                  className={styles.tab}
                  aria-current={active ? 'step' : undefined}
                  onClick={() => goTo(index)}
                  data-testid={`process-step-${index + 1}`}
                >
                  <span className={styles.track} aria-hidden="true">
                    {active && !reduced && (
                      <span
                        key={cycle}
                        className={styles.fill}
                        style={{ animationDuration: `${HOLD[index]}ms` }}
                        onAnimationEnd={onProgressEnd}
                      />
                    )}
                  </span>
                  <span className={styles.num} aria-hidden="true">{index + 1}</span>
                  <span className={styles.label}>{label}</span>
                  <span className={styles.desc}><span className={styles.descClip}><span className={styles.descText} data-process-description="">{sub}</span></span></span>
                </button>
              </li>
            )
          })}
        </ol>

        {/* phones: the active step's text, under the numbered rail (the list above holds it for
            assistive tech, so this copy is presentational) */}
        <div className={styles.caption} aria-hidden="true">
          {t.items.map(([label, sub], index) => (
            <div key={index} className={styles.slide} data-active={index === step ? 'true' : undefined}>
              <p className={styles.slideTitle}>{label}</p>
              <p className={styles.slideText}>{sub}</p>
            </div>
          ))}
        </div>

        <div className={styles.actions}>
          <Link href="/process" className={styles.more}>{t.more}</Link>
        </div>
      </div>

      <div
        ref={stageRef}
        className={styles.plateBox}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { swipe.current = null }}
      >
        {near && <ProcessPlates step={started || reduced ? step : 0} reduced={reduced} active={inView && !pageHidden} />}
      </div>
    </section>
  )
}
