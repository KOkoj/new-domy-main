'use client'

import { useLayoutEffect, useRef } from 'react'
import styles from './HeroLoader.module.css'

const script = '(function(){var e=document.currentScript&&document.currentScript.previousElementSibling;if(!e)return;var s=!!window.__domyHeroLoaderSeen;try{s=s||sessionStorage.getItem("domy-hero-loader-seen")==="1"}catch(_){}if(s)e.dataset.repeat="true";})();'

export default function HeroLoaderFallback() {
  const ref = useRef(null)
  useLayoutEffect(() => {
    let seen = !!window.__domyHeroLoaderSeen
    try { seen = seen || sessionStorage.getItem('domy-hero-loader-seen') === '1' } catch (_) {}
    if (seen && ref.current) ref.current.dataset.repeat = 'true'
  }, [])

  // Passive continuation of the branded screen: the actual homepage loader starts after this fallback.
  return (
    <>
      <div ref={ref} className={styles.loader} data-testid="hero-loader-fallback" data-state="fallback" suppressHydrationWarning>
        <div className={styles.content}>
          <span className={styles.logo} role="img" aria-label="Domy v Itálii" />
          <div className={styles.track}><div /></div>
        </div>
      </div>
      <script type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: script }} />
    </>
  )
}
