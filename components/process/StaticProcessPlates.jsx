'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './ProcessPlates.module.css'

const WIDE = '(min-width: 960px)'

function source(index, wide = window.matchMedia(WIDE).matches) {
  return '/process-plates/plate-' + (index + 1) + (wide ? '-wide' : '') + '.svg?v=2'
}

const preloaded = new Set()
function preload(src) {
  if (preloaded.has(src)) return Promise.resolve()
  const img = new Image()
  img.src = src
  return img.decode().then(() => { preloaded.add(src) }).catch(() => {})
}

export default function StaticProcessPlates({ step, reduced, active }) {
  const [layers, setLayers] = useState(() => [{ id: 0, plate: step, phase: 'still' }])
  const nextId = useRef(1)

  useEffect(() => {
    let alive = true
    preload(source(step)).then(() => {
      if (!alive) return
      setLayers((current) => {
        const top = current[current.length - 1]
        if (top.plate === step) return current
        if (reduced) return [{ id: nextId.current++, plate: step, phase: 'still' }]
        return [
          { ...top, phase: 'static-out' },
          { id: nextId.current++, plate: step, phase: 'static-in' },
        ]
      })
    })
    return () => { alive = false }
  }, [step, reduced])

  useEffect(() => {
    preload(source((step + 1) % 4))
  }, [step])

  return (
    <div className={styles.plates} data-active={active ? 'true' : 'false'} data-static="true" aria-hidden="true" data-testid="process-plate">
      {layers.map((layer) => (
        <div
          key={layer.id}
          className={styles.layer}
          data-phase={layer.phase}
          data-plate={layer.plate + 1}
          onAnimationEnd={(event) => {
            if (event.target !== event.currentTarget) return
            if (layer.phase === 'static-out') setLayers((current) => current.filter((l) => l.id !== layer.id))
          }}
        >
          <picture>
            <source media={WIDE} srcSet={source(layer.plate, true)} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={styles.svg} src={source(layer.plate, false)} alt="" draggable={false} />
          </picture>
        </div>
      ))}
    </div>
  )
}
