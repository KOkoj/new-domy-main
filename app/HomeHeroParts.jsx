import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import BackgroundImageTransition from '@/components/BackgroundImageTransition'
import heroStyles from './HomeHero.module.css'

// Hero pieces shared by the homepage and the isolated /hero review page.

// `lead` is one line, except on phones, where it breaks between its two parts.
const HERO_TITLE = {
  cs: { lead: ['Dům v', 'Itálii?'], second: 'Italská pohoda pro vás,', before: 'italská ', bold: 'razítka', after: ' pro nás.' },
  it: { lead: ['Casa in', 'Italia?'], second: 'Dolce vita per voi,', before: 'la ', bold: 'burocrazia', after: ' per noi.' },
  en: { lead: ['A home', 'in Italy?'], second: 'Italian ease for you,', before: 'Italian ', bold: 'stamps', after: ' for us.' },
}

const HERO_CTA = {
  cs: { label: 'Najdeme vám dům', note: 'První konzultace zdarma' },
  it: { label: 'Troviamo la vostra casa', note: 'Prima consulenza gratuita' },
  en: { label: 'We’ll find your home', note: 'Free first consultation' },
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
    <h1 className={`${heroStyles.title} ${heroStyles.enter}`} data-language={language} data-testid="hero-title">
      <span className={heroStyles.titleLead}>
        <span>{copy.lead[0]}</span> <span>{copy.lead[1]}</span>
      </span>{' '}
      <span className={heroStyles.titleLine}>{copy.second}</span>{' '}
      <span className={heroStyles.titleLine}>{copy.before}<strong>{copy.bold}</strong>{copy.after}</span>
    </h1>
  )
}

export function HeroCta({ language }) {
  const copy = HERO_CTA[language] || HERO_CTA.cs
  return (
    // The wrapper carries the entrance animation, which would otherwise override the CTA's own transitions.
    <div className={`${heroStyles.enter} ${heroStyles.ctaWrap}`} style={{ '--d': '120ms' }}>
      <Link href="/contact" className={heroStyles.cta} data-language={language} data-testid="hero-cta">
        <span className={heroStyles.ctaText}>
          <span className={heroStyles.ctaLabel}>{copy.label}</span>{' '}
          <span className={heroStyles.ctaNote}>{copy.note}</span>
        </span>
        <span className={heroStyles.ctaArrow}><ArrowRight strokeWidth={2} aria-hidden="true" /></span>
      </Link>
    </div>
  )
}
