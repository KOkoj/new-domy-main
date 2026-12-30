'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import NavContactMenu from './NavContactMenu'
import styles from './Navigation.module.css'
import { usePathname } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuLabel, 
  DropdownMenuSeparator, 
  DropdownMenuTrigger 
} from '@/components/ui/dropdown-menu'
import { Menu, X, User, XCircle, Crown, LayoutDashboard, LogOut, Settings } from 'lucide-react'
import AuthModal from './AuthModal'
import PremiumPdfComingSoonTrigger from '@/components/PremiumPdfComingSoonTrigger'
import { PREMIUM_PDFS_ENABLED } from '@/lib/featureFlags'
import { supabase } from '@/lib/supabase'
import { useSiteAuthUser, notifySiteAuthChanged, getUserDisplayName, getUserFirstName } from '@/lib/siteAuthUser'
import { readLanguageFromBrowser, persistLanguage, getInitialLanguage } from '@/lib/userPreferences'
import { LanguageMenu, SiteNavMenu, LANGUAGE_OPTIONS, useExclusiveMenu } from '@/components/SiteNavControls'
import SocialLinks from '@/components/SocialLinks'

export default function Navigation({ appearAfterHero = false }) {
  const pathname = usePathname()
  const { user: siteUser } = useSiteAuthUser()
  const [user, setUser] = useState(null)
  const { open: isMenuOpen, setOpen: setIsMenuOpen, ref: navRef } = useExclusiveMenu('sticky-menu')
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false)
  const [authModalDefaultTab, setAuthModalDefaultTab] = useState('login')
  const [language, setLanguage] = useState(getInitialLanguage)
  const [isPopupBarVisible, setIsPopupBarVisible] = useState(true)
  const [isAdmin, setIsAdmin] = useState(false)
  const [isPastHero, setIsPastHero] = useState(!appearAfterHero)
  const menuButton = useRef(null)

  const isActive = (path) => {
    if (path === '/') return pathname === '/'
    return pathname?.startsWith(path)
  }

  useEffect(() => {
    const savedLanguage = readLanguageFromBrowser()
    setLanguage(savedLanguage)
    document.documentElement.lang = savedLanguage

    // Check if popup bar was dismissed
    const popupDismissed = localStorage.getItem('premium-club-popup-dismissed')
    if (popupDismissed === 'true') {
      setIsPopupBarVisible(false)
    }

    const handleLanguageChange = (event) => {
      if (!event.detail) return
      setLanguage(event.detail)
    }
    window.addEventListener('languageChange', handleLanguageChange)
    return () => window.removeEventListener('languageChange', handleLanguageChange)
  }, [])

  useEffect(() => {
    if (!appearAfterHero) return

    const panel = document.querySelector('[data-process-panel]')
    const lite = window.matchMedia('(max-width: 899.98px), (pointer: coarse)').matches
    let panelTop = 0
    const measurePanel = () => {
      if (panel) panelTop = panel.getBoundingClientRect().top + window.scrollY
    }
    if (lite) measurePanel()
    const update = () => {
      if (lite && panel) {
        setIsPastHero(window.scrollY >= panelTop - 80)
        return
      }
      setIsPastHero((panel?.getBoundingClientRect().top ?? window.innerHeight) <= 80)
    }
    const onResize = () => {
      if (lite) measurePanel()
      update()
    }
    const observer = lite && window.ResizeObserver ? new ResizeObserver(onResize) : null
    if (observer) {
      const track = document.querySelector('[data-hero-track]')
      if (track) observer.observe(track)
    }

    update()
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', update, { passive: true })
    let frame = 0
    let attempts = 0
    const attachLenis = () => {
      if (window.lenis?.on) {
        window.lenis.on('scroll', update)
        return
      }
      if (attempts > 120) return
      attempts += 1
      frame = requestAnimationFrame(attachLenis)
    }
    attachLenis()
    return () => {
      window.removeEventListener('resize', onResize)
      observer?.disconnect()
      window.removeEventListener('scroll', update)
      cancelAnimationFrame(frame)
      window.lenis?.off?.('scroll', update)
    }
  }, [appearAfterHero])

  // Close mobile menu on route change
  useEffect(() => {
    setIsMenuOpen(false)
  }, [pathname, isPastHero])

  // Same session source as the dashboard (see lib/siteAuthUser.js).
  useEffect(() => {
    setUser(siteUser)
  }, [siteUser])

  // Admin flag: looked up outside any auth callback (awaiting Supabase calls
  // inside onAuthStateChange deadlocks the auth client).
  useEffect(() => {
    if (!supabase || !user?.id) {
      setIsAdmin(false)
      return
    }
    let active = true
    supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data: profile }) => {
        if (active) setIsAdmin(profile?.role === 'admin')
      }, () => {
        if (active) setIsAdmin(false)
      })
    return () => {
      active = false
    }
  }, [user?.id])

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
    } catch {
      // Continue with client sign-out even if the cookie route fails.
    }
    if (supabase) {
      // Local cleanup only; never let a stuck client block the redirect.
      await Promise.race([
        supabase.auth.signOut({ scope: 'local' }).catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 2000))
      ])
    }
    notifySiteAuthChanged(null)
    setUser(null)
    setIsMenuOpen(false)
    window.location.assign('/')
  }

  const handleAuthSuccess = (user) => {
    setUser(user)
    // Re-read the full session (name etc.) for every component on the page.
    notifySiteAuthChanged()
    setIsAuthModalOpen(false)
  }

  const handleLanguageChange = (newLanguage) => {
    setLanguage(newLanguage)
    document.documentElement.lang = newLanguage
    persistLanguage(newLanguage)
    window.dispatchEvent(new CustomEvent('languageChange', { detail: newLanguage }))
  }

  const authButtonLabel = language === 'cs'
    ? 'Přihlásit / Registrovat'
    : language === 'it'
      ? 'Accedi / Registrati'
      : 'Login / Register'

  const handleClosePopup = () => {
    setIsPopupBarVisible(false)
    localStorage.setItem('premium-club-popup-dismissed', 'true')
  }

  // First name only; without a real name the header shows no (cut) e-mail.
  const headerFirstName = user ? getUserFirstName(user) : ''

  const navLabels = {
    home: language === 'cs' ? 'Domů' : language === 'it' ? 'Casa' : 'Home',
    properties: language === 'cs' ? 'Nemovitosti' : language === 'it' ? 'Proprietà' : 'Properties',
    regions: language === 'cs' ? 'Regiony' : language === 'it' ? 'Regioni' : 'Regions',
    about: language === 'cs' ? 'O nás' : language === 'it' ? 'Chi siamo' : 'About',
    reference: language === 'cs' ? 'Reference' : language === 'it' ? 'Referenze' : 'References',
    contact: language === 'cs' ? 'Kontakt' : language === 'it' ? 'Contatto' : 'Contact',
    dashboard: language === 'cs' ? 'Nástěnka' : language === 'it' ? 'Cruscotto' : 'Dashboard',
    admin: language === 'cs' ? 'Admin' : language === 'it' ? 'Amministrazione' : 'Admin',
    logout: language === 'cs' ? 'Odhlásit' : language === 'it' ? 'Esci' : 'Log out',
    userFallback: language === 'cs' ? 'Uživatel' : language === 'it' ? 'Utente' : 'User'
  }

  const navHidden = appearAfterHero && !isPastHero

  return (
    <>
    <nav 
      ref={navRef}
      className={`${styles.nav} ${navHidden ? styles.hidden : ''}`}
      aria-hidden={navHidden || undefined}
      inert={navHidden}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && isMenuOpen) menuButton.current?.focus()
      }}
      data-testid="navigation-component"
    >
      <div className={styles.container} data-testid="nav-container">
        <div className={styles.row} data-testid="nav-content">
          <div data-testid="nav-brand-links">
            <Link href="/" data-testid="nav-brand-link" aria-label="Domy v Itálii">
              <span className={styles.logo} data-testid="nav-brand-logo" />
            </Link>
          </div>
          <SiteNavMenu
            language={language}
            isActive={isActive}
            tone="bar"
            testIdPrefix="nav-"
            exclude={['home', 'contact']}
            className={styles.links}
          />

          <div className={styles.actions} data-testid="nav-user-controls">
            <LanguageMenu
              language={language}
              onChange={handleLanguageChange}
              testIdPrefix="language-option-"
              className={styles.language}
            />
            <NavContactMenu language={language} triggerClassName={styles.circle} panelClassName={styles.panel} />
            <Link href="/contact" className={styles.contact} data-testid="nav-contact-link">
              {navLabels.contact}
            </Link>

            {/* User Authentication */}
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="hidden md:flex items-center gap-2 rounded-full text-white hover:bg-white/10 hover:text-white" aria-label={getUserDisplayName(user) || navLabels.dashboard}>
                    <span className="h-7 w-7 sm:h-8 sm:w-8 border border-white/20 rounded-full bg-white/10 text-white text-sm inline-flex items-center justify-center">
                      {(headerFirstName || getUserDisplayName(user) || 'U').charAt(0).toUpperCase()}
                    </span>
                    {headerFirstName ? (
                      <span className="text-base font-medium hidden min-[1400px]:inline-block max-w-[140px] truncate" data-testid="nav-user-name">
                        {headerFirstName}
                      </span>
                    ) : null}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 bg-[#0e152e] border-white/20 text-gray-200">
                  <DropdownMenuLabel className="font-normal">
                    <div className="flex flex-col space-y-1">
                      <p className="text-base font-medium leading-none text-white">{user.user_metadata?.name || navLabels.userFallback}</p>
                      <p className="text-xs leading-none text-gray-400">{user.email}</p>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator className="bg-white/10" />
                  <DropdownMenuItem className="focus:bg-white/10 focus:text-white cursor-pointer" asChild>
                    <Link href="/dashboard" className="flex w-full items-center">
                      <LayoutDashboard className="mr-2 h-4 w-4" />
                      <span>{navLabels.dashboard}</span>
                    </Link>
                  </DropdownMenuItem>
                  {isAdmin && (
                    <DropdownMenuItem className="focus:bg-white/10 focus:text-white cursor-pointer" asChild>
                      <Link href="/admin" className="flex w-full items-center">
                        <Settings className="mr-2 h-4 w-4" />
                        <span>{navLabels.admin}</span>
                      </Link>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator className="bg-white/10" />
                  <DropdownMenuItem onClick={handleLogout} className="focus:bg-white/10 focus:text-white cursor-pointer text-red-400 focus:text-red-400">
                    <LogOut className="mr-2 h-4 w-4" />
                    <span>{navLabels.logout}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <button
                onClick={() => { setAuthModalDefaultTab('login'); setIsAuthModalOpen(true) }}
                className={styles.circle}
                aria-label={authButtonLabel}
                title={authButtonLabel}
                data-testid="login-button"
              >
                <User aria-hidden="true" strokeWidth={1.6} />
              </button>
            )}
            {user && (
              <Link href="/dashboard" className={styles.circle} aria-label={navLabels.dashboard} data-testid="mobile-dashboard-button">
                <User aria-hidden="true" strokeWidth={1.6} />
              </Link>
            )}
            <button
              ref={menuButton}
              className={`${styles.circle} ${styles.burger}`}
              aria-label={language === 'it' ? 'Menù' : 'Menu'}
              aria-expanded={isMenuOpen}
              aria-controls="sticky-menu"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              data-testid="mobile-menu-button"
            >
              {isMenuOpen ? <X className="h-6 w-6 text-gray-200" /> : <Menu className="h-6 w-6 text-gray-200" />}
            </button>
          </div>
        </div>
        
        {/* Mobile menu */}
        <div 
          id="sticky-menu"
          hidden={!isMenuOpen}
          className={styles.drawer}
          data-testid="mobile-menu"
        >
          <div className="flex flex-col space-y-1 pb-6 overflow-y-auto max-h-[calc(100dvh-80px)]" data-lenis-prevent="" data-testid="mobile-menu-links">
            <div className="md:hidden flex gap-2 py-3">
              {LANGUAGE_OPTIONS.map(({ id, label }) => (
                <button key={id} aria-pressed={language === id} onClick={() => handleLanguageChange(id)}
                  className="flex-1 rounded-full border border-white/25 py-2 text-sm text-white aria-pressed:bg-[#f4b57e] aria-pressed:text-[#0e152e]"
                  data-testid={`mobile-language-option-${id}`}>
                  {label}
                </button>
              ))}
            </div>
            {[
              { href: '/', label: navLabels.home, testId: 'mobile-home-link' },
              { href: '/properties', label: navLabels.properties, testId: 'mobile-properties-link' },
              { href: '/regions', label: navLabels.regions, testId: 'mobile-regions-link' },
              { href: '/process', label: language === 'cs' ? 'Náš proces' : language === 'it' ? 'Il nostro processo' : 'Our Process', testId: 'mobile-process-link' },
              { href: '/blog', label: language === 'cs' ? 'Články' : language === 'it' ? 'Articoli' : 'Articles', testId: 'mobile-blog-link' },
              { href: '/faq', label: 'FAQ', testId: 'mobile-faq-link' },
              { href: '/about', label: navLabels.about, testId: 'mobile-about-link' },
              { href: '/reference', label: navLabels.reference, testId: 'mobile-reference-link' },
              { href: '/contact', label: navLabels.contact, testId: 'mobile-contact-link' },
            ].map(({ href, label, testId }) => (
              <Link 
                key={href}
                href={href}
                className={`rounded-lg px-3 py-2.5 text-base transition-colors duration-200 ${
                  isActive(href)
                    ? 'bg-white/10 font-medium text-white shadow-[inset_3px_0_0_0_#c48759]'
                    : 'text-gray-300 hover:bg-white/5 hover:text-white'
                }`}
                aria-current={isActive(href) ? 'page' : undefined}
                onClick={() => setIsMenuOpen(false)}
                data-testid={testId}
              >
                {label}
              </Link>
            ))}
            {user && (
              <Link 
                href="/dashboard" 
                className={`px-3 py-2.5 rounded-lg text-base transition-colors ${isActive('/dashboard') ? 'text-white bg-white/10 font-medium' : 'text-gray-300 hover:text-white hover:bg-white/5'}`}
                onClick={() => setIsMenuOpen(false)}
                data-testid="mobile-dashboard-link"
              >
                {navLabels.dashboard}
              </Link>
            )}
            {user && isAdmin && (
              <Link 
                href="/admin" 
                className="px-3 py-2.5 rounded-lg text-base text-gray-300 hover:text-white hover:bg-white/5 transition-colors"
                onClick={() => setIsMenuOpen(false)}
                data-testid="mobile-admin-link"
              >
                {navLabels.admin}
              </Link>
            )}
            {!user && (
              <button
                onClick={() => {
                  setIsMenuOpen(false)
                  setIsAuthModalOpen(true)
                }}
                className="px-3 py-2.5 rounded-lg text-base leading-none cursor-pointer text-copper-300 hover:text-copper-200 hover:bg-white/5 transition-colors text-left font-medium"
                data-testid="mobile-login-link"
              >
                {authButtonLabel}
              </button>
            )}
            {user && (
              <button
                onClick={handleLogout}
                className="px-3 py-2.5 rounded-lg text-base leading-none cursor-pointer text-copper-300 hover:text-copper-200 hover:bg-white/5 transition-colors text-left font-medium"
                data-testid="mobile-logout-link"
              >
                {navLabels.logout}
              </button>
            )}
            <div className="mt-2 border-t border-white/10 px-3 pt-4">
              <p className="mb-3 text-sm font-semibold text-gray-300">
                {language === 'cs' ? 'Sledujte nás' : language === 'it' ? 'Seguici' : 'Follow us'}
              </p>
              <SocialLinks tone="dark" testIdPrefix="mobile-menu-social" />
            </div>
          </div>
        </div>
      </div>
      
      <AuthModal 
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
        defaultTab={authModalDefaultTab}
        language={language}
      />
      
      {/* Premium Club Popup Bar - inside nav so it flows directly below */}
      {PREMIUM_PDFS_ENABLED && isPopupBarVisible && (
        <div 
          className="w-full backdrop-blur-sm transition-all duration-300 border-t border-white/10"
          style={{ 
            background: 'linear-gradient(to right, rgba(199, 137, 91, 0.68), rgba(153, 105, 69, 0.68))',
          }}
        >
          <div className="container mx-auto px-4 py-0.5 sm:py-1">
            <div className="flex items-center justify-center relative">
              <PremiumPdfComingSoonTrigger
                language={language}
                className="flex items-center gap-2 sm:gap-3 group hover:opacity-90 transition-opacity"
              >
                <Crown className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-white/90 flex-shrink-0" />
                <span className="text-white/90 font-normal text-xs">
                  {language === 'cs' ? 'Klub pro klienty - Zaregistrujte se zdarma nyní' :
                   language === 'it' ? 'Klub pro klienty - Registrati gratuitamente ora' :
                   'Klub pro klienty - Register for Free Now'}
                </span>
              </PremiumPdfComingSoonTrigger>
              <button
                onClick={handleClosePopup}
                className="absolute right-0 p-1 sm:p-1.5 cursor-pointer hover:bg-white/15 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-white/40"
                aria-label="Close popup"
              >
                <XCircle className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-white/90" />
              </button>
            </div>
          </div>
        </div>
      )}
    </nav>
    </>
  )
}
