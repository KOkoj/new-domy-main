import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import BackgroundImageTransition from '@/components/BackgroundImageTransition'
import heroStyles from './HomeHero.module.css'

// Hero pieces shared by the homepage and the isolated /hero review page.

// `lead` is one line, except on phones, where it breaks between its two parts.
// `support` is the lead paragraph under the headline.
const HERO_TITLE = {
  cs: { lead: ['Dům v', 'Itálii?'], support: 'Pomáháme Čechům koupit dům v Itálii. Právní, technická i praktická podpora během celého procesu.' },
  it: { lead: ['Casa in', 'Italia?'], support: 'Aiutiamo i cechi ad acquistare casa in Italia. Supporto legale, tecnico e pratico durante tutto il processo.' },
  en: { lead: ['A home', 'in Italy?'], support: 'We help Czechs buy a home in Italy. Legal, technical and practical support throughout the whole process.' },
}

const HERO_CTA = {
  cs: { label: 'Prohlédnout domy', note: 'Nabídka z celé Itálie', second: 'Konzultace zdarma' },
  it: { label: 'Vedi le case', note: 'Immobili in tutta Italia', second: 'Consulenza gratuita' },
  en: { label: 'Browse homes', note: 'Properties across Italy', second: 'Free consultation' },
}

const HERO_IMAGES = [
  {
    src: '/hero-mlha-1920.webp',
    avifSrc: '/hero-mlha.avif',
    avifSrcSet: '/hero-mlha-1280.avif 1280w, /hero-mlha-1920.avif 1920w, /hero-mlha-2560.avif 2560w, /hero-mlha.avif 3840w',
    webpSrc: '/hero-mlha.webp',
    webpSrcSet: '/hero-mlha-1280.webp 1280w, /hero-mlha-1920.webp 1920w, /hero-mlha-2560.webp 2560w, /hero-mlha.webp 3840w',
    sizes: '150vw',
    alt: 'Mlha a dům v toskánské krajině',
    transform: 'var(--hero-photo-transform)',
    objectPosition: 'var(--hero-photo-position)',
  },
]

export function HeroPhoto() {
  return (
    <>
      <BackgroundImageTransition
        images={HERO_IMAGES}
        transitionDuration={6000}
        fadeDuration={1500}
        className="z-0"
      />
      <div className={heroStyles.shade} />
    </>
  )
}

export function HeroTitle({ language }) {
  const copy = HERO_TITLE[language] || HERO_TITLE.cs
  return (
    <>
      <h1 className={`${heroStyles.title} ${heroStyles.enter}`} data-language={language} data-testid="hero-title">
        <span className={heroStyles.titleLead}>
          <span>{copy.lead[0]}</span> <span>{copy.lead[1]}</span>
        </span>
      </h1>
      <p className={`${heroStyles.titleSupport} ${heroStyles.enter}`} style={{ '--d': '60ms' }} data-testid="hero-support">
        {copy.support.split(/(?<=\.)\s+/).map((part, i) => (
          <span key={i} className={heroStyles.supportLine}>{part} </span>
        ))}
      </p>
    </>
  )
}

export function HeroCta({ language }) {
  const copy = HERO_CTA[language] || HERO_CTA.cs
  return (
    // The wrapper carries the entrance animation, which would otherwise override the CTA's own transitions.
    <div className={`${heroStyles.enter} ${heroStyles.ctaWrap}`} style={{ '--d': '120ms' }}>
      <Link href="/properties" className={heroStyles.cta} data-language={language} data-testid="hero-cta">
        <span className={heroStyles.ctaText}>
          <span className={heroStyles.ctaLabel}>{copy.label}</span>{' '}
          <span className={heroStyles.ctaNote}>{copy.note}</span>
        </span>
        <span className={heroStyles.ctaArrow}><ArrowRight strokeWidth={2} aria-hidden="true" /></span>
      </Link>
      <Link href="/contact" className={heroStyles.ctaSecondary} data-testid="hero-cta-secondary">{copy.second}</Link>
    </div>
  )
}
