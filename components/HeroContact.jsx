'use client'

import { useEffect, useRef, useState } from 'react'
import { Phone } from 'lucide-react'
import { LABELS } from '@/components/ConciergeContact'
import { CONTACT_PHONE_DISPLAY, CONTACT_PHONE_E164, buildWhatsappUrl } from '@/lib/contactDetails'
import { getPragueParts } from '@/lib/zoneSchedule'
import styles from './HeroContact.module.css'

// Call hours as shown in the hero navigation, and the status of the dot for screen readers and the hover title.
const COPY = {
  cs: { hours: '9–20 h', hoursLabel: 'Volat můžete', online: 'Teď můžete volat', offline: 'Teď mimo hodiny volání' },
  it: { hours: '9–20', hoursLabel: 'Potete chiamare', online: 'Potete chiamare ora', offline: 'Ora fuori orario' },
  en: { hours: '9–20', hoursLabel: 'You can call', online: 'Available to call now', offline: 'Outside call hours now' },
}

// The dot is green Mon–Fri 9:00–20:00, Prague time.
// lib/zoneSchedule's isOfficeHours (9–21) is a wider window used elsewhere.
const CALL_START = 9 * 60
const CALL_END = 20 * 60

export function isCallHours(date = new Date()) {
  const { weekday, minutes } = getPragueParts(date)
  if (weekday < 1 || weekday > 5) return false
  return minutes >= CALL_START && minutes < CALL_END
}

// Unknown until mounted, so server and client render the same markup.
function useCallHours() {
  const [online, setOnline] = useState(null)
  useEffect(() => {
    const update = () => setOnline(isCallHours())
    update()
    const timer = window.setInterval(update, 60 * 1000)
    return () => window.clearInterval(timer)
  }, [])
  return online
}

export function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.7.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35zM12.04 21.5h-.01a9.45 9.45 0 0 1-4.82-1.32l-.35-.21-3.58.94.96-3.49-.23-.36a9.43 9.43 0 0 1-1.45-5.03c0-5.22 4.25-9.47 9.48-9.47 2.53 0 4.91.99 6.7 2.78a9.42 9.42 0 0 1 2.77 6.7c0 5.22-4.25 9.46-9.47 9.46zm8.06-17.53A11.32 11.32 0 0 0 12.04.63C5.76.63.65 5.74.65 12.02c0 2.01.52 3.97 1.52 5.69L.55 23.6l6.03-1.58a11.36 11.36 0 0 0 5.45 1.39h.01c6.28 0 11.39-5.11 11.39-11.39 0-3.04-1.18-5.9-3.33-8.05z" />
    </svg>
  )
}

// Lucie's contact in the hero navigation: status dot, name, call hours, phone and WhatsApp. No photo.
// variant="bar" sits in the header bar (from 768px as text, below that as two icons);
// variant="menu" is the fuller block inside the mobile menu.
// Phone and WhatsApp clicks are counted by components/ConversionTracking (global a[href] listener);
// data-track-location gives them the hero location, so there are no extra onClick events here.
export default function HeroContact({ language = 'cs', variant = 'bar', className = '', showWhatsapp = true }) {
  const labels = LABELS[language] || LABELS.cs
  const copy = COPY[language] || COPY.cs
  const online = useCallHours()

  const statusText = online === null ? '' : online ? copy.online : copy.offline
  const hoursTitle = `Lucie Kučerová · ${copy.hours}${statusText ? ` · ${statusText}` : ''}`
  const dot = null
  const srHours = (
    <span className={styles.srOnly}>
      {copy.hoursLabel}: {copy.hours}{statusText ? ` (${statusText})` : ''}
    </span>
  )
  const whatsappHref = buildWhatsappUrl(labels.whatsappText)

  if (variant === 'menu') {
    return (
      <div
        className={`${styles.menuContact} ${className}`}
        role="group"
        aria-label={labels.contact}
        data-track-location="hero_contact"
        data-testid="hero-menu-contact"
      >
        <div className={styles.menuWho}>
          {dot}
          <span className={styles.menuName}>Lucie Kučerová</span>
          <span className={styles.menuHours} aria-hidden="true">{copy.hours}</span>
          {srHours}
        </div>
        <div className={styles.menuActions}>
          <a
            href={`tel:${CONTACT_PHONE_E164}`}
            className={styles.menuPhone}
            aria-label={`${labels.call}: ${CONTACT_PHONE_DISPLAY}`}
            data-testid="hero-menu-contact-phone"
          >
            <Phone aria-hidden="true" strokeWidth={1.75} />
            {CONTACT_PHONE_DISPLAY}
          </a>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.menuWhatsapp}
            aria-label={labels.whatsapp}
            data-testid="hero-menu-contact-whatsapp"
          >
            <WhatsAppIcon />
            <span className={styles.menuWhatsappLabel}>WhatsApp</span>
          </a>
        </div>
      </div>
    )
  }

  return (
    <div
      className={`${styles.contact} ${className}`}
      role="group"
      aria-label={labels.contact}
      title={hoursTitle}
      data-track-location="hero_contact"
      data-testid="hero-contact"
    >
      <span className={styles.text}>
        <span className={styles.who}>
          {dot}
          <span className={styles.name}>Lucie Kučerová</span>
          <span className={styles.hours} aria-hidden="true">{copy.hours}</span>
          {srHours}
        </span>
        <a
          href={`tel:${CONTACT_PHONE_E164}`}
          className={styles.phone}
          aria-label={`${labels.call}: ${CONTACT_PHONE_DISPLAY}`}
          data-testid="hero-contact-phone"
        >
          {CONTACT_PHONE_DISPLAY}
        </a>
      </span>

      {/* Phones: the phone number becomes an icon with the status dot. */}
      <a
        href={`tel:${CONTACT_PHONE_E164}`}
        className={`${styles.icon} ${styles.phoneIcon}`}
        aria-label={`${labels.call}: ${CONTACT_PHONE_DISPLAY}`}
        data-testid="hero-contact-phone-icon"
      >
        <Phone aria-hidden="true" strokeWidth={1.6} />
        {dot}
      </a>

      {showWhatsapp && (
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className={`${styles.icon} ${styles.whatsapp}`}
          aria-label={labels.whatsapp}
          data-testid="hero-contact-whatsapp"
        >
          <WhatsAppIcon />
        </a>
      )}
    </div>
  )
}

// WhatsApp on its own, beside the Kontakt button in the hero navigation.
export function HeroWhatsApp({ language = 'cs' }) {
  const labels = LABELS[language] || LABELS.cs
  return (
    <div className={`${styles.contact} ${styles.solo}`} data-track-location="hero_contact">
      <a
        href={buildWhatsappUrl(labels.whatsappText)}
        target="_blank"
        rel="noopener noreferrer"
        className={`${styles.icon} ${styles.whatsapp}`}
        aria-label={labels.whatsapp}
        title={labels.whatsapp}
        data-testid="hero-contact-whatsapp"
      >
        <WhatsAppIcon />
      </a>
    </div>
  )
}

export function HeroMobileContact({ language = 'cs' }) {
  const labels = LABELS[language] || LABELS.cs
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const button = useRef(null)
  const copy = {
    cs: { button: 'Kontaktovat telefonem nebo přes WhatsApp', call: 'Zavolat' },
    it: { button: 'Contatta per telefono o su WhatsApp', call: 'Chiama' },
    en: { button: 'Contact by phone or WhatsApp', call: 'Call' },
  }[language] || { button: 'Kontaktovat telefonem nebo přes WhatsApp', call: 'Zavolat' }

  useEffect(() => {
    if (!open) return undefined
    const outside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    const key = (e) => {
      if (e.key === 'Escape') {
        setOpen(false)
        button.current?.focus({ preventScroll: true })
      }
    }
    const media = window.matchMedia('(max-width: 767px)')
    const resize = () => { if (!media.matches) setOpen(false) }
    const other = (e) => { if (e.detail !== 'hero-mobile-contact') setOpen(false) }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key)
    media.addEventListener('change', resize)
    window.addEventListener('hero-mobile-menu-open', other)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', key)
      media.removeEventListener('change', resize)
      window.removeEventListener('hero-mobile-menu-open', other)
    }
  }, [open])

  const onMenuKey = (e) => {
    if (!open) return
    const items = [...ref.current.querySelectorAll('[role="menuitem"]')]
    if (!items.length) return
    const index = items.indexOf(document.activeElement)
    let next = null
    if (e.key === 'ArrowDown') next = (index + 1) % items.length
    else if (e.key === 'ArrowUp') next = index <= 0 ? items.length - 1 : index - 1
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = items.length - 1
    if (next !== null) {
      e.preventDefault()
      items[next]?.focus({ preventScroll: true })
    }
  }

  return (
    <div
      ref={ref}
      className={styles.mobileContact}
      data-track-location="hero_contact"
      onKeyDown={onMenuKey}
      onBlur={(e) => {
        if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
    >
      <div className={styles.contact} style={{ margin: 0 }}>
        <button
          ref={button}
          type="button"
          className={styles.icon + ' ' + styles.phoneIcon + ' ' + styles.mobileContactButton}
          aria-label={copy.button}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? 'hero-mobile-contact-menu' : undefined}
          onClick={() => setOpen((value) => !value)}
          data-testid="hero-mobile-contact-button"
        >
          <Phone aria-hidden="true" strokeWidth={1.6} />
        </button>
      </div>
      {open && (
        <div id="hero-mobile-contact-menu" className={styles.mobileContactMenu} role="menu" aria-label={copy.button} data-testid="hero-mobile-contact-menu">
          <a href={'tel:' + CONTACT_PHONE_E164} role="menuitem" className={styles.mobileContactItem} onClick={() => setOpen(false)} data-testid="hero-mobile-call">
            <Phone aria-hidden="true" strokeWidth={1.6} />
            <span>{copy.call}</span>
          </a>
          <a href={buildWhatsappUrl(labels.whatsappText)} target="_blank" rel="noopener noreferrer" role="menuitem" className={styles.mobileContactItem + ' ' + styles.mobileWhatsapp} onClick={() => setOpen(false)} data-testid="hero-mobile-whatsapp">
            <WhatsAppIcon />
            <span>WhatsApp</span>
          </a>
        </div>
      )}
    </div>
  )
}
