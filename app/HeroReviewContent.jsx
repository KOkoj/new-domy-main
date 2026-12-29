'use client'

import { useEffect, useState } from 'react'
import { readLanguageFromBrowser, getInitialLanguage } from '@/lib/userPreferences'
import heroStyles from './HomeHero.module.css'
import { HeroCta, HeroTitle } from './HomeHeroParts'
import HeroVideoWidget from '@/components/HeroVideoWidget'
import HeroContact from '@/components/HeroContact'

// /hero review copy that follows the language switcher in the hero navigation.
export default function HeroReviewContent() {
  const [language, setLanguage] = useState(getInitialLanguage)
  useEffect(() => {
    setLanguage(readLanguageFromBrowser())
    const onChange = (event) => setLanguage(event.detail)
    window.addEventListener('languageChange', onChange)
    return () => window.removeEventListener('languageChange', onChange)
  }, [])
  return (
    <>
      <HeroContact language={language} className={heroStyles.enter} />
      <div className={heroStyles.copy} data-testid="hero-copy">
        <div>
          <HeroTitle language={language} />
          <HeroCta language={language} />
        </div>
      </div>
      <HeroVideoWidget language={language} />
    </>
  )
}
