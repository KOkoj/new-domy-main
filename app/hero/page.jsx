import HomePage from '../page'

// Review page: the same full homepage, including every section below the hero.
export const metadata = {
  title: 'Hero – náhled | Domy v Itálii',
  alternates: { canonical: '/' },
  robots: { index: false, follow: false },
}

export const revalidate = 3600

export default function HeroReviewPage({ searchParams } = {}) {
  return <HomePage searchParams={searchParams} />
}
