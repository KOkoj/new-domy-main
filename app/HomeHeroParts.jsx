import { Manrope } from 'next/font/google'
import BackgroundImageTransition from '@/components/BackgroundImageTransition'
import heroStyles from './HomeHero.module.css'

// Hero pieces shared by the homepage and the isolated /hero review page.

// Light weight for the hero headline only; the shared site font starts at 400.
export const heroLight = Manrope({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-hero-light',
  weight: ['300'],
})

const HERO_TITLE = {
  cs: { context: 'Dům v Itálii: ', lead: 'Italská', second: 'pohoda pro vás,', bold: 'razítka', rest: ' pro nás.' },
  it: { context: 'Casa in Italia: ', lead: 'Relax', second: 'italiano per voi,', bold: 'burocrazia', rest: ' per noi.' },
  en: { context: 'A home in Italy: ', lead: 'Italian', second: 'ease for you,', bold: 'paperwork', rest: ' for us.' },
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
      <span className="sr-only">{copy.context}</span>
      <span className={heroStyles.titleLead}>{copy.lead}</span>{' '}
      <span className={heroStyles.titleLine}>{copy.second}</span>{' '}
      <span className={heroStyles.titleLine}><strong>{copy.bold}</strong>{copy.rest}</span>
    </h1>
  )
}
