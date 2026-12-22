'use client'

import { ITALY, NEIGHBOURS } from './italyLand'
import { placeTownLabel, projectToPeel } from '@/lib/italyPeelMap'

// Rendered once in app/layout.js and reused by every card through <use>. Keep the shapes
// inline: as a separate SVG asset the map returned 404 on Vercel previews.
export function ItalyLand() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <symbol id="italy-land" viewBox="0 0 260 187.2" preserveAspectRatio="none">
        <path
          fill="#BFC2BC"
          stroke="#BFC2BC"
          strokeWidth=".4"
          strokeLinejoin="round"
          fillRule="evenodd"
          d={NEIGHBOURS}
        />
        <path fill="#F1E1C6" fillRule="evenodd" d={ITALY} />
      </symbol>
    </svg>
  )
}

export function ItalyMap({ point, town }) {
  const [x, y] = projectToPeel(point)
  const label = town ? placeTownLabel(point, town) : null
  return (
    <span
      className="dvi-card-map"
      style={{ '--mx': `${x.toFixed(1)}%`, '--my': `${y.toFixed(1)}%` }}
    >
      <svg aria-hidden="true">
        <use href="#italy-land" width="100%" height="100%" />
      </svg>
      <span className="dvi-card-marker" />
      {label && (
        <span className="dvi-card-town" data-side={label.side} style={{ maxWidth: label.maxWidth, '--shift': `${label.shift}px` }}>
          {town}
        </span>
      )}
    </span>
  )
}
