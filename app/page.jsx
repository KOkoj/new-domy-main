import { getListableProperties } from '@/lib/propertyApi'
import { absoluteUrl, SITE_NAME, SITE_URL } from '@/lib/siteConfig'
import JsonLd from '@/components/seo/JsonLd'
import HomePageClient from './HomePageClient'
import HeroLoader from '@/components/HeroLoader'
import { preparePropertySliderPreview } from '@/lib/propertySliderData'

export const revalidate = 3600

async function fetchPropertiesSafely() {
  try {
    return await getListableProperties(new URLSearchParams())
  } catch (error) {
    console.error('Homepage server fetch failed:', error)
    return []
  }
}

function buildWebsiteWithSearchJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: SITE_URL,
    inLanguage: 'cs-CZ',
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: absoluteUrl('/properties?search={search_term_string}')
      },
      'query-input': 'required name=search_term_string'
    }
  }
}

// The far layer and the house layer of the hero parallax: together they carry the first impression.
const HERO_PRELOAD_LAYERS = [0, 2].map((n) => ({
  href: `/hero-parallax/layer-${n}-1920.avif`,
  srcSet: [1280, 1920, 2560].map((w) => `/hero-parallax/layer-${n}-${w}.avif ${w}w`).join(', '),
}))

export default async function HomePage({ searchParams } = {}) {
  const params = searchParams ? await searchParams : null
  // Comparison variant for preview deployments and local testing only.
  const previewAllowed = process.env.VERCEL_ENV
    ? process.env.VERCEL_ENV === 'preview' || process.env.VERCEL_ENV === 'development'
    : true
  const noVideoPreview = previewAllowed && params?.varianta === 'bez-videa'

  const properties = await fetchPropertiesSafely()

  return (
    <>
      {HERO_PRELOAD_LAYERS.map((layer) => (
        <link
          key={layer.href}
          rel="preload"
          as="image"
          type="image/avif"
          href={layer.href}
          imageSrcSet={layer.srcSet}
          imageSizes="150vw"
          fetchPriority="high"
        />
      ))}
      <JsonLd data={buildWebsiteWithSearchJsonLd()} />
      <HeroLoader />
      <HomePageClient sliderProperties={preparePropertySliderPreview(properties)} noVideoPreview={noVideoPreview} />
    </>
  )
}
