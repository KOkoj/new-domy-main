'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { Clock } from 'lucide-react'
import { LABELS } from '@/components/ConciergeContact'
import { CONTACT_PHONE_DISPLAY, CONTACT_PHONE_E164, buildWhatsappUrl } from '@/lib/contactDetails'
import { getPragueParts } from '@/lib/zoneSchedule'
import styles from './HeroContact.module.css'

// Status of the green dot, for screen readers and the hover title.
const STATUS = {
  cs: { online: 'Teď můžete volat', offline: 'Teď mimo hodiny volání' },
  it: { online: 'Potete chiamare ora', offline: 'Ora fuori orario' },
  en: { online: 'Available to call now', offline: 'Outside call hours now' },
}

// Call hours shown in the block: Mon–Fri 9:00–16:00 and 18:00–20:00, Prague time.
// lib/zoneSchedule's isOfficeHours (9–21) is a wider window used elsewhere.
const CALL_WINDOWS = [[9 * 60, 16 * 60], [18 * 60, 20 * 60]]

export function isCallHours(date = new Date()) {
  const { weekday, minutes } = getPragueParts(date)
  if (weekday < 1 || weekday > 5) return false
  return CALL_WINDOWS.some(([start, end]) => minutes >= start && minutes < end)
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.7.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35zM12.04 21.5h-.01a9.45 9.45 0 0 1-4.82-1.32l-.35-.21-3.58.94.96-3.49-.23-.36a9.43 9.43 0 0 1-1.45-5.03c0-5.22 4.25-9.47 9.48-9.47 2.53 0 4.91.99 6.7 2.78a9.42 9.42 0 0 1 2.77 6.7c0 5.22-4.25 9.46-9.47 9.46zm8.06-17.53A11.32 11.32 0 0 0 12.04.63C5.76.63.65 5.74.65 12.02c0 2.01.52 3.97 1.52 5.69L.55 23.6l6.03-1.58a11.36 11.36 0 0 0 5.45 1.39h.01c6.28 0 11.39-5.11 11.39-11.39 0-3.04-1.18-5.9-3.33-8.05z" />
    </svg>
  )
}

// Compact contact for Lucie in the hero: photo with a call-hours dot, name, phone and WhatsApp.
// Phone and WhatsApp clicks are counted by components/ConversionTracking (global a[href] listener);
// data-track-location gives them the hero location, so there are no extra onClick events here.
export default function HeroContact({ language = 'cs', className = '' }) {
  const labels = LABELS[language] || LABELS.cs
  const status = STATUS[language] || STATUS.cs
  // Unknown until mounted, so server and client render the same markup.
  const [online, setOnline] = useState(null)

  useEffect(() => {
    const update = () => setOnline(isCallHours())
    update()
    const timer = window.setInterval(update, 60 * 1000)
    return () => window.clearInterval(timer)
  }, [])

  const statusText = online === null ? '' : online ? status.online : status.offline

  return (
    <aside
      className={`${styles.contact} ${className}`}
      aria-label={labels.contact}
      data-track-location="hero_contact"
      data-testid="hero-contact"
    >
      <span className={styles.portrait}>
        <Image
          src="/images/home-concierge/lucie-portrait.png"
          alt=""
          width={104}
          height={104}
          className={styles.photo}
        />
        <span
          className={styles.dot}
          data-online={online === null ? undefined : String(online)}
          title={statusText || undefined}
          aria-hidden="true"
        />
      </span>

      <span className={styles.text}>
        <span className={styles.who}>
          <span className={styles.name}>Lucie Kučerová</span>
          <span className={styles.role}>{labels.role}</span>
        </span>
        <a
          href={`tel:${CONTACT_PHONE_E164}`}
          className={styles.phone}
          aria-label={`${labels.call}: ${CONTACT_PHONE_DISPLAY}`}
          data-testid="hero-contact-phone"
        >
          {CONTACT_PHONE_DISPLAY}
        </a>
        <span className={styles.hours}>
          <Clock aria-hidden="true" strokeWidth={1.75} />
          <span className={styles.srOnly}>{labels.hoursLabel} </span>
          {labels.hours}
          {statusText && <span className={styles.srOnly}> ({statusText})</span>}
        </span>
      </span>

      <a
        href={buildWhatsappUrl(labels.whatsappText)}
        target="_blank"
        rel="noopener noreferrer"
        className={styles.whatsapp}
        aria-label={labels.whatsapp}
        data-testid="hero-contact-whatsapp"
      >
        <WhatsAppIcon />
        <span className={styles.whatsappLabel}>WhatsApp</span>
      </a>
    </aside>
  )
}
