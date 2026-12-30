'use client'

import { useRef } from 'react'
import { Phone } from 'lucide-react'
import { LABELS } from '@/components/ConciergeContact'
import { WhatsAppIcon } from '@/components/HeroContact'
import { useExclusiveMenu } from '@/components/SiteNavControls'
import { CONTACT_PHONE_DISPLAY, CONTACT_PHONE_E164, buildWhatsappUrl } from '@/lib/contactDetails'

const COPY = {
  cs: { button: 'Kontaktovat telefonem nebo přes WhatsApp', call: 'Zavolat', hours: 'Lucie Kučerová, po–pá 9–20 h' },
  it: { button: 'Contatta per telefono o su WhatsApp', call: 'Chiama', hours: 'Lucie Kučerová, lun–ven 9–20' },
  en: { button: 'Contact by phone or WhatsApp', call: 'Call', hours: 'Lucie Kučerová, Mon–Fri 9–20' },
}

// Phone and WhatsApp behind one round button in the sticky navigation.
// Clicks are counted by components/ConversionTracking through data-track-location.
export default function NavContactMenu({ language = 'cs', className = '', triggerClassName = '', panelClassName = '' }) {
  const menu = useExclusiveMenu('nav-contact')
  const trigger = useRef(null)
  const copy = COPY[language] || COPY.cs
  const labels = LABELS[language] || LABELS.cs

  const onKeyDown = (event) => {
    if (event.key === 'Escape' && menu.open) {
      menu.setOpen(false)
      trigger.current?.focus({ preventScroll: true })
      return
    }
    const items = [...(menu.ref.current?.querySelectorAll('[role="menuitem"]') || [])]
    if (!items.length) return
    const index = items.indexOf(document.activeElement)
    let next = null
    if (event.key === 'ArrowDown') next = (index + 1) % items.length
    else if (event.key === 'ArrowUp') next = index <= 0 ? items.length - 1 : index - 1
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = items.length - 1
    if (next !== null) {
      event.preventDefault()
      items[next]?.focus({ preventScroll: true })
    }
  }

  const onTriggerKeyDown = (event) => {
    if (event.key !== 'ArrowDown' || menu.open) return
    event.preventDefault()
    menu.setOpen(true)
    requestAnimationFrame(() => menu.ref.current?.querySelector('[role="menuitem"]')?.focus({ preventScroll: true }))
  }

  return (
    <div
      ref={menu.ref}
      className={`relative ${className}`}
      data-track-location="navigation"
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        if (menu.open && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) menu.setOpen(false)
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={triggerClassName}
        aria-label={copy.button}
        title={copy.button}
        aria-haspopup="menu"
        aria-expanded={menu.open}
        aria-controls={menu.open ? 'nav-contact-menu' : undefined}
        onClick={() => menu.setOpen(!menu.open)}
        onKeyDown={onTriggerKeyDown}
        data-testid="nav-contact-button"
      >
        <Phone aria-hidden="true" strokeWidth={1.6} />
      </button>
      {menu.open && (
        <div className={panelClassName}>
          <div id="nav-contact-menu" role="menu" aria-label={copy.button} data-testid="nav-contact-menu">
            <p aria-hidden="true">{copy.hours}</p>
            <a
              href={`tel:${CONTACT_PHONE_E164}`}
              role="menuitem"
              aria-label={`${labels.call}: ${CONTACT_PHONE_DISPLAY}`}
              onClick={() => menu.setOpen(false)}
              data-testid="nav-contact-call"
            >
              <Phone aria-hidden="true" strokeWidth={1.6} />
              <span>{copy.call}</span>
              <span>{CONTACT_PHONE_DISPLAY}</span>
            </a>
            <a
              href={buildWhatsappUrl(labels.whatsappText)}
              target="_blank"
              rel="noopener noreferrer"
              role="menuitem"
              onClick={() => menu.setOpen(false)}
              data-testid="nav-contact-whatsapp"
            >
              <WhatsAppIcon />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>
      )}
    </div>
  )
}
