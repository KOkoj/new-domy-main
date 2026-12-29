'use client'

import { useEffect, useState } from 'react'
import { readLanguageFromBrowser, getInitialLanguage } from '@/lib/userPreferences'
import heroStyles from './HomeHero.module.css'
import { HeroCta, HeroTitle } from './HomeHeroParts'
import HeroVideoWidget from '@/components/HeroVideoWidget'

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
