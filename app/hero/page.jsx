import heroStyles from '../HomeHero.module.css'
import { HeroCta, HeroPhoto, HeroTitle } from '../HomeHeroParts'

// Isolated review page: photo, logo, headline, and main CTA only.
export const metadata = {
  title: 'Hero – náhled | Domy v Itálii',
  alternates: { canonical: '/hero' },
  robots: { index: false, follow: false },
}

export default function HeroReviewPage() {
  return (
    <main className={`${heroStyles.hero} ${heroStyles.standalone}`} lang="cs" data-testid="hero-section">
      <div className={heroStyles.card}>
        <div className={heroStyles.photo} data-testid="hero-background">
          <HeroPhoto />
        </div>
        <div className={heroStyles.header}>
          <span className={heroStyles.logo} role="img" aria-label="Domy v Itálii">
            <span className={heroStyles.logoMark} data-testid="hero-logo" />
          </span>
        </div>
        <div className={heroStyles.copy} data-testid="hero-copy">
          <div>
            <HeroTitle language="cs" />
            <HeroCta language="cs" />
          </div>
        </div>
      </div>
    </main>
  )
}
