'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { Menu, User, X } from 'lucide-react'
import SocialLinks from '@/components/SocialLinks'
import { LanguageMenu, SiteNavMenu, getSiteNav } from '@/components/SiteNavControls'
import { readLanguageFromBrowser, persistLanguage, getInitialLanguage } from '@/lib/userPreferences'
import { useSiteAuthUser, notifySiteAuthChanged, getUserDisplayName } from '@/lib/siteAuthUser'
import HeroContact, { HeroWhatsApp } from '@/components/HeroContact'
import heroStyles from './HomeHero.module.css'

const AuthModal = dynamic(() => import('@/components/AuthModal'), { ssr: false })

// Same hero navigation as the homepage: links, language switcher, account, consultation CTA, mobile menu.
const COPY = {
  cs: { consult: 'Kontakt', login: 'Přihlásit / Registrovat', account: 'Můj účet', openMenu: 'Otevřít menu', closeMenu: 'Zavřít menu' },
  it: { consult: 'Contatti', login: 'Accedi / Registrati', account: 'Il mio account', openMenu: 'Apri il menu', closeMenu: 'Chiudi il menu' },
  en: { consult: 'Contact', login: 'Login / Register', account: 'My account', openMenu: 'Open menu', closeMenu: 'Close menu' },
}

export default function HeroHeader() {
  const [language, setLanguage] = useState(getInitialLanguage)
  const { user: siteUser } = useSiteAuthUser()
  const [user, setUser] = useState(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const menuButtonRef = useRef(null)

  useEffect(() => {
    const saved = readLanguageFromBrowser()
    setLanguage(saved)
    document.documentElement.lang = saved
    const onChange = (event) => setLanguage(event.detail)
    window.addEventListener('languageChange', onChange)
    return () => window.removeEventListener('languageChange', onChange)
  }, [])

  useEffect(() => { setUser(siteUser) }, [siteUser])

  useEffect(() => {
    if (!menuOpen) return
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      setMenuOpen(false)
      menuButtonRef.current?.focus()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [menuOpen])

  const changeLanguage = (next) => {
    setLanguage(next)
    document.documentElement.lang = next
    persistLanguage(next)
    window.dispatchEvent(new CustomEvent('languageChange', { detail: next }))
  }

  const openLogin = () => {
    setMenuOpen(false)
    setAuthOpen(true)
  }

  const copy = COPY[language] || COPY.cs
  const menuLinks = getSiteNav(language).flatMap((item) => (item.type === 'group' ? item.items : [item])).filter((item) => item.testId !== 'contact')

  return (
    <>
      <header className={heroStyles.header}>
        <Link href="/" className={heroStyles.logo} aria-label="Domy v Itálii" data-testid="hero-logo-link">
          <span className={heroStyles.logoMark} data-testid="hero-logo" />
        </Link>

        <div className={heroStyles.bar}>
          <SiteNavMenu
            language={language}
            isActive={(href) => href === '/'}
            tone="hero"
            testIdPrefix="hero-nav-"
            exclude={['contact']}
            className={heroStyles.nav}
          />

          <div className={heroStyles.actions}>
            <LanguageMenu
              language={language}
              onChange={changeLanguage}
              testIdPrefix="hero-language-"
              className={heroStyles.quiet}
            />

            <HeroContact language={language} showWhatsapp={false} />

            <HeroWhatsApp language={language} />

            <Link href="/contact" className={heroStyles.consult} data-testid="hero-consultation-link">
              {copy.consult}
            </Link>

            {user ? (
              <Link
                href="/dashboard"
                className={`${heroStyles.iconButton} ${heroStyles.accountRing}`}
                aria-label={copy.account}
                title={user.user_metadata?.name || getUserDisplayName(user, null) || user.email}
                data-testid="hero-account-link"
              >
                <User strokeWidth={2} aria-hidden="true" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={openLogin}
                className={`${heroStyles.iconButton} ${heroStyles.accountRing}`}
                aria-label={copy.login}
                title={copy.login}
                data-testid="hero-login-button"
              >
                <User strokeWidth={2} aria-hidden="true" />
              </button>
            )}

            <button
              ref={menuButtonRef}
              type="button"
              className={`${heroStyles.iconButton} ${heroStyles.menuButton}`}
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={menuOpen ? copy.closeMenu : copy.openMenu}
              aria-expanded={menuOpen}
              aria-controls={menuOpen ? 'hero-mobile-menu' : undefined}
              data-testid="hero-menu-button"
            >
              {menuOpen ? <X strokeWidth={2} aria-hidden="true" /> : <Menu strokeWidth={2} aria-hidden="true" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav id="hero-mobile-menu" className={heroStyles.menu} data-lenis-prevent data-testid="hero-mobile-menu">
            {menuLinks.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setMenuOpen(false)}
                className={heroStyles.menuLink}
                aria-current={href === '/' ? 'page' : undefined}
              >
                {label}
              </Link>
            ))}
            {user ? (
              <Link href="/dashboard" className={heroStyles.menuLink}>{copy.account}</Link>
            ) : (
              <button type="button" onClick={openLogin} className={heroStyles.menuLink}>{copy.login}</button>
            )}
            <HeroContact language={language} variant="menu" />
            <Link href="/contact" onClick={() => setMenuOpen(false)} className={heroStyles.consult}>
              {copy.consult}
            </Link>
            <div className={heroStyles.menuSocial}>
              <SocialLinks tone="light" testIdPrefix="hero-menu-social" />
            </div>
          </nav>
        )}
      </header>
      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthSuccess={(authUser) => { setUser(authUser); notifySiteAuthChanged(); setAuthOpen(false) }}
        defaultTab="login"
        language={language}
      />
    </>
  )
}
