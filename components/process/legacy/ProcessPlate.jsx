'use client'

import { memo, useEffect, useRef, useState } from 'react'
import ART from './engravingArt'
import styles from './ProcessPlate.module.css'

// "Incisione": the hero's landscape as an engraved plate. Each process step is a scene of the
// same plate; `scene` (1-4) decides which engraved layers are cut in. The transitions are plain
// CSS (stroke-dashoffset for contours, opacity for hatching) keyed on data-scene, so nothing
// here runs per frame. Row format: see engravingArt.js. Stage 5 is the dusk tone of step 04.

// Seconds of drawing per scene, and the far-to-near lead per plane (the hero's 60 ms).
const DRAW = 2.6
const BAND_LEAD = 0.06
const DUSK_START = 0.9
const DUSK_SPAN = 2.4
const LAMP = [3.1, 0.9]

// Mobile: the plate is cropped to 720 of its 1600 units and pans to each step's scene.
// x is the left edge of the crop on the house plane; nearer planes travel further.
const PAN = [760, 450, 780, 860]
const PAN_DEPTH = [0.75, 0.9, 1, 1.15]
const CROP = 720

function timing(row) {
  const [kind, band, stage, a, b] = row
  if (kind === 2) return LAMP
  // Hatching fades in quickly so each mass lands crisp instead of lingering as a grey ghost;
  // contours keep their full drawing span.
  const cap = kind === 1 ? (stage === 5 ? 0.8 : 0.6) : Infinity
  if (stage === 5) return [DUSK_START + a * DUSK_SPAN, Math.min(cap, Math.max(0.4, (b - a) * DUSK_SPAN))]
  return [a * DRAW + band * BAND_LEAD, Math.min(cap, Math.max(0.3, (b - a) * DRAW))]
}

function Mark({ row }) {
  const [kind, , stage, , , ink, weight, , onMobile, d] = row
  const [delay, span] = timing(row)
  const cls = [
    styles.el,
    styles[ink],
    styles[weight],
    styles['s' + stage],
    kind === 0 ? styles.ln : styles.ht,
    ink === 'copper' ? styles.sun : '',
    onMobile ? '' : styles.desk,
  ].join(' ')
  const style = { '--d': `${delay.toFixed(2)}s`, '--t': `${span.toFixed(2)}s` }
  return <path d={d} className={cls} style={style} pathLength={kind === 0 ? 1 : undefined} />
}

const BANDS = [0, 1, 2, 3].map((band) => {
  const rows = ART.filter((row) => row[1] === band)
  return { band, plain: rows.filter((row) => !row[7]), candidates: rows.filter((row) => row[7]) }
})

// The paths never change after mount; only the root's data-scene does.
const Art = memo(function Art() {
  return BANDS.map(({ band, plain, candidates }) => (
    <div key={band} className={styles.band} data-band={band}>
      <svg className={styles.svg} viewBox="0 -230 1600 630" preserveAspectRatio="xMidYMid meet" focusable="false">
        {plain.map((row, i) => <Mark key={i} row={row} />)}
        {candidates.length > 0 && (
          <g className={styles.cand}>{candidates.map((row, i) => <Mark key={i} row={row} />)}</g>
        )}
      </svg>
    </div>
  ))
})

function ProcessPlate({ scene, reduced }) {
  // Mount with nothing cut, then move to the requested scene on the next frames so the first
  // scene is drawn in rather than appearing finished.
  const [ready, setReady] = useState(reduced)
  useEffect(() => {
    if (ready) return undefined
    let b = 0
    const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => setReady(true)) })
    return () => { cancelAnimationFrame(a); cancelAnimationFrame(b) }
  }, [ready])

  const shown = ready ? scene : 0
  // Going back, the layers leave newest first, one stage after another; --top is the newest
  // stage that was on the plate (stage 5 is step 04's dusk), so the first exit never waits.
  const last = useRef(shown)
  const top = last.current >= 4 ? 5 : last.current
  useEffect(() => { last.current = shown }, [shown])
  const x = PAN[Math.max(0, shown - 1)]
  const style = { '--top': top }
  PAN_DEPTH.forEach((f, band) => {
    const bx = Math.min(1600 - CROP, Math.max(0, PAN[0] + (x - PAN[0]) * f))
    style[`--pan${band}`] = `${(-bx / 16).toFixed(3)}%`
  })

  return (
    <div className={styles.plate} data-scene={shown} data-reduced={reduced ? '' : undefined} style={style} aria-hidden="true" data-testid="process-plate">
      <Art />
    </div>
  )
}

export default memo(ProcessPlate)
