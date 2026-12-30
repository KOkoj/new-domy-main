'use client'

import styles from './HeroLoader.module.css'

const script = '(function(){if(typeof window.__heroLoaderFallbackAt!=="number")window.__heroLoaderFallbackAt=performance.now();})();'

export default function HeroLoaderFallback() {
  // The same branded screen remains visible until the homepage itself has streamed in.
  return (
    <>
      <div className={styles.loader} data-testid="hero-loader-fallback" data-state="fallback" suppressHydrationWarning>
        <div className={styles.content}>
          <span className={styles.logo} role="img" aria-label="Domy v Itálii" />
          <div className={styles.track}><div /></div>
        </div>
      </div>
      <script type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: script }} />
      <noscript><style>{'[data-testid="hero-loader-fallback"]{display:none!important}'}</style></noscript>
    </>
  )
}
