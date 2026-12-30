'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import styles from './ProcessSection.module.css'

// The plate's path data is large; it is fetched only once the section is near the viewport.
const ProcessPlate = dynamic(() => import('./ProcessPlate'), { ssr: false })

// How long each step stays before the next one (ms). Step 04 holds a little longer: dusk and
// the lit window come last.
const HOLD = [5200, 5600, 5600, 6200]

const COPY = {
  cs: {
    title: 'Čtyři kroky od prvního hovoru k předání klíčů.',
    more: 'Celý proces',
    pause: 'Pozastavit',
    play: 'Přehrát',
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
    pause: 'Pause',
    play: 'Play',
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
    pause: 'Pausa',
    play: 'Riproduci',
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
  const [userPaused, setUserPaused] = useState(false)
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
    const stage = stageRef.current
    if (!root || !stage) return undefined
    // Fetch and mount the plate a viewport ahead; run the steps only while the plate is seen.
    const nearIo = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setNear(true); nearIo.disconnect() }
    }, { rootMargin: '100% 0px' })
    const viewIo = new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting)
      if (entry.isIntersecting) setStarted(true)
    }, { threshold: 0.35 })
    nearIo.observe(root)
    viewIo.observe(stage)
    return () => { nearIo.disconnect(); viewIo.disconnect() }
  }, [])

  const playing = started && inView && !hovered && !focused && !userPaused && !pageHidden && !reduced

  const goTo = useCallback((next) => {
    setStep(((next % 4) + 4) % 4)
    setCycle((c) => c + 1)
  }, [])

  // The active step's progress line is a CSS animation; its end advances the plate, and pausing
  // it (off-screen, hover, focus, the pause button) pauses the step with no timer left running.
  const onProgressEnd = () => goTo(step + 1)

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

  const scene = started || reduced ? step + 1 : 0
  // Reading the copy or the step list holds the current step; hovering the plate does not.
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
      <div className={styles.stage}>
        <div
          ref={stageRef}
          className={styles.plateBox}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={() => { swipe.current = null }}
        >
          {near && <ProcessPlate scene={scene} reduced={reduced} />}
        </div>

        <div className={styles.copy} {...hoverPause}>
          <h2 id="process-title" className={styles.intro}>{t.title}</h2>
          <div className={styles.slides}>
            {t.items.map(([label, sub], index) => (
              <div key={index} className={styles.slide} data-active={index === step ? 'true' : undefined} id={`process-step-${index + 1}`}>
                <h3 className={styles.slideTitle}>{label}</h3>
                <p className={styles.slideText}>{sub}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className={styles.rail}>
        <ol ref={listRef} className={styles.steps} aria-label={t.steps} onKeyDown={onKeyDown} {...hoverPause} data-testid="process-steps">
          {t.items.map(([label], index) => {
            const active = index === step
            return (
              <li key={index} className={styles.step} data-active={active ? 'true' : undefined}>
                <button
                  type="button"
                  className={styles.tab}
                  aria-current={active ? 'step' : undefined}
                  aria-describedby={`process-step-${index + 1}`}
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
                  <span className={styles.num}>{String(index + 1).padStart(2, '0')}</span>
                  <span className={styles.label}>{label}</span>
                </button>
              </li>
            )
          })}
        </ol>
        <div className={styles.actions}>
          {!reduced && (
            <button type="button" className={styles.pause} aria-pressed={userPaused} onClick={() => setUserPaused((p) => !p)} data-testid="process-pause">
              {userPaused ? t.play : t.pause}
            </button>
          )}
          <Link href="/process" className={styles.more}>{t.more}</Link>
        </div>
      </div>
    </section>
  )
}
