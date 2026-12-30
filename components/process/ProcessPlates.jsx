'use client'

import { memo, useEffect, useRef, useState } from 'react'
import styles from './ProcessPlates.module.css'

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

// Mirrors the inks and weights in ProcessPlates.module.css.
const INKS = { far: '#9a9ca8', mid: '#646d78', near: '#34424a', navy: '#0e152e', blue: '#3d4f6e', copper: '#b8794a' }
const WEIGHTS = { w0: 0.8, w1: 1, w2: 1.2, w3: 1.45, w4: 1.8, w5: 2.3, h0: 0.6, h1: 0.7, h2: 0.82, h3: 0.95 }

// Phones and touch devices display one bitmap per plate instead of hundreds of SVG paths.
async function rasterize(plate) {
  const k = window.matchMedia('(max-width: 959px)').matches ? 1.3 : 1
  const width = Math.min(1600, Math.max(1200, Math.round(window.innerWidth * Math.min(window.devicePixelRatio || 1, 3))))
  const height = Math.round(width * 0.8)
  const paths = plate.rows.map(([kind, , ink, weight, , d]) => {
    if (ink === 'lamp') return '<path d="' + d + '" fill="#f8c08a" stroke="none"/>'
    if (ink === 'glow') return '<path d="' + d + '" fill="#f3b27a" fill-opacity="0.35" stroke="none"/>'
    return '<path d="' + d + '" fill="none" stroke="' + (INKS[ink] || INKS.near) + '" stroke-width="' + ((WEIGHTS[weight] || 1) * k).toFixed(3) + '"/>'
  }).join('')
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="' + plate.view + '" preserveAspectRatio="xMidYMid meet"><g stroke-linecap="round" stroke-linejoin="round">' + paths + '</g></svg>'
  const source = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.src = source
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No canvas context')
    context.drawImage(img, 0, 0, width, height)
    const blob = await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Rasterization failed'))), 'image/png'))
    const url = URL.createObjectURL(blob)
    const bitmap = new Image()
    bitmap.src = url
    await bitmap.decode()
    canvas.width = 0
    canvas.height = 0
    return url
  } finally {
    URL.revokeObjectURL(source)
  }
}

function loadPlate(index) {
  if (cache[index]) return Promise.resolve(cache[index])
  if (!pending[index]) {
    pending[index] = LOADERS[index]().then(async (mod) => {
      const plate = { rows: mod.default, view: mod.VIEW }
      if (window.matchMedia('(max-width: 899.98px), (pointer: coarse)').matches) {
        try {
          plate.bitmap = await rasterize(plate)
        } catch {
          // Keep the vector illustration if the browser cannot rasterize it.
        }
      }
      cache[index] = plate
      return plate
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
const Plate = memo(function Plate({ rows, view, lead, bitmap }) {
  if (bitmap) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={styles.svg} src={bitmap} alt="" draggable={false} />
  }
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
    <div className={styles.plates} data-active={active ? 'true' : 'false'} aria-hidden="true" data-testid="process-plate">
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
            {plate && <Plate rows={plate.rows} view={plate.view} lead={layer.lead} bitmap={plate.bitmap} />}
          </div>
        )
      })}
    </div>
  )
}

export default memo(ProcessPlates)
