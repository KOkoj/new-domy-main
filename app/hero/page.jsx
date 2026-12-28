import heroStyles from '../HomeHero.module.css'
import { HeroPhoto } from '../HomeHeroParts'
import HeroReviewContent from '../HeroReviewContent'
import HeroHeader from '../HeroHeader'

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
        <HeroHeader />
        <HeroReviewContent />
      </div>
    </main>
  )
}
