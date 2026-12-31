'use client'

import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import styles from './ProcessPlates.module.css'
import StaticProcessPlates from './StaticProcessPlates'

// "Incisione", one plate per process step. Each plate is its own engraving (plates/plateN.js,
// generated offline). On a step change the old plate is lifted off the paper (contours rewind
// along their stroke, tone fades, far planes first) while the new one is cut in a beat later
// (contours draw with stroke-dashoffset, tone inks in, far to near). Everything is CSS
// animation keyed on data-phase; nothing here runs per frame.

const LOADERS = [
  () => import('./plates/plate1'),
  () => import('./plates/plate2'),
  () => import('./plates/plate3'),
  () => import('./plates/plate4'),
]
const cache = []
const pending = []

function loadPlate(index) {
  if (cache[index]) return Promise.resolve(cache[index])
  if (!pending[index]) {
    pending[index] = LOADERS[index]().then((mod) => {
      cache[index] = { rows: mod.default, view: mod.VIEW }
      return cache[index]
    })
  }
  return pending[index]
}

// Timing (s). Exit: each mark leaves on its own delay over EXIT_SPREAD, far first.
// Entry: starts ENTRY_LEAD after the exit began and spreads its marks over ENTRY_SPREAD.
const EXIT_SPREAD = 0.32
const EXIT_TIME = 0.5
const ENTRY_LEAD = 0.42
const ENTRY_SPREAD = 2.1

function Mark({ row, lead }) {
  const [kind, order, ink, weight, draw, d] = row
  const delay = lead + order * ENTRY_SPREAD
  const style = {
    '--in': `${delay.toFixed(2)}s`,
    '--out': `${(order * EXIT_SPREAD).toFixed(2)}s`,
  }
  if (kind === 0) {
    style['--t'] = `${draw}s`
    return <path d={d} className={`${styles.ln} ${styles[ink]} ${styles[weight]}`} style={style} pathLength={1} />
  }
  if (kind === 1) return <path d={d} className={`${styles.ht} ${styles[ink]} ${styles[weight]}`} style={style} />
  return <path d={d} className={`${styles.fl} ${styles[ink]}`} style={style} />
}

// A plate's paths never change after mount; only its layer's data-phase does. Each plate is
// framed by its own viewBox (its content box at the box's 5:4), so the still lifes and the
// landscapes sit at a similar visual size.
const Plate = memo(function Plate({ rows, view, lead }) {
  return (
    <svg className={styles.svg} viewBox={view} preserveAspectRatio="xMidYMid meet" focusable="false">
      {rows.map((row, i) => <Mark key={i} row={row} lead={lead} />)}
    </svg>
  )
})

function ProcessPlates({ step, reduced, active }) {
  // layers: the plate on the paper now, and the one being lifted off (if any)
  const [layers, setLayers] = useState(() => [{ id: 0, plate: step, phase: reduced ? 'still' : 'in', lead: 0, born: performance.now() }])
  const nextId = useRef(1)
  const [, setLoaded] = useState(0)
  const rootRef = useRef(null)

  // Path animationend events bubble into React's root listener. The layer only needs its own
  // hold/fade end, so stop the descendant events before they reach React.
  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return undefined
    const stop = (event) => {
      if (event.target !== event.currentTarget && event.target.parentElement !== event.currentTarget) event.stopPropagation()
    }
    root.addEventListener('animationend', stop, true)
    return () => root.removeEventListener('animationend', stop, true)
  }, [])

  useEffect(() => {
    setLayers((current) => {
      const top = current[current.length - 1]
      if (top.plate === step) return current
      if (reduced) return [{ id: nextId.current++, plate: step, phase: 'still', lead: 0, born: 0 }]
      // A plate still being cut is not rewound line by line (its unfinished lines would flash
      // in first); it is lifted off whole. Anything older than the top plate simply goes.
      const now = performance.now()
      const settled = top.phase === 'still' || now - top.born > (top.lead + ENTRY_SPREAD + 1.2) * 1000
      return [
        { ...top, phase: settled ? 'out' : 'cut' },
        { id: nextId.current++, plate: step, phase: 'in', lead: ENTRY_LEAD, born: now },
      ]
    })
  }, [step, reduced])

  // Fetch the plates in use, then the next one, so a step change never waits on the network.
  useEffect(() => {
    let alive = true
    const want = new Set(layers.map((l) => l.plate))
    want.forEach((i) => {
      if (!cache[i]) loadPlate(i).then(() => { if (alive) setLoaded((n) => n + 1) })
    })
    const next = (step + 1) % 4
    if (!cache[next]) {
      const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 400))
      idle(() => loadPlate(next))
    }
    return () => { alive = false }
  }, [layers, step])

  const onExitEnd = (id) => (event) => {
    if (event.target !== event.currentTarget) return
    setLayers((current) => current.filter((l) => l.id !== id))
  }

  return (
    <div ref={rootRef} className={styles.plates} data-active={active ? 'true' : 'false'} aria-hidden="true" data-testid="process-plate">
      {layers.map((layer) => {
        const plate = cache[layer.plate]
        return (
          <div
            key={layer.id}
            className={styles.layer}
            data-phase={layer.phase}
            data-plate={layer.plate + 1}
            onAnimationEnd={layer.phase === 'out' || layer.phase === 'cut' ? onExitEnd(layer.id) : undefined}
          >
            {plate && <Plate rows={plate.rows} view={plate.view} lead={layer.lead} />}
          </div>
        )
      })}
    </div>
  )
}

const AnimatedProcessPlates = memo(ProcessPlates)
const STATIC_QUERY = '(max-width: 899.98px), (pointer: coarse)'

function ResponsiveProcessPlates(props) {
  const [isStatic, setIsStatic] = useState(() => typeof window !== 'undefined' && window.matchMedia(STATIC_QUERY).matches)
  useEffect(() => {
    const query = window.matchMedia(STATIC_QUERY)
    const sync = () => setIsStatic(query.matches)
    sync()
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])
  return isStatic ? <StaticProcessPlates {...props} /> : <AnimatedProcessPlates {...props} />
}

export default memo(ResponsiveProcessPlates)
