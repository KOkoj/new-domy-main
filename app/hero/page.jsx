import heroStyles from '../HomeHero.module.css'
import { HeroPhoto, HeroTitle, heroLight } from '../HomeHeroParts'

// Isolated review page: photo, logo, and headline only.
export const metadata = {
  title: 'Hero – náhled | Domy v Itálii',
  alternates: { canonical: '/hero' },
  robots: { index: false, follow: false },
}

export default function HeroReviewPage() {
  return (
    <main className={`${heroStyles.hero} ${heroStyles.standalone} ${heroLight.variable}`} lang="cs" data-testid="hero-section">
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
          <HeroTitle language="cs" />
        </div>
      </div>
    </main>
  )
}
