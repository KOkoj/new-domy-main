import { Manrope, Sora } from 'next/font/google'
import './globals.css'
import { ItalyLand } from '@/components/property-card/ItalyMap'
import ScrollToTop from '@/components/ScrollToTop'
import NavigationProgress from '@/components/NavigationProgress'
import { PUBLIC_SITE_STANDBY } from '@/lib/featureFlags'
import { cookies } from 'next/headers'
import { SITE_NAME, SITE_URL } from '@/lib/siteConfig'
import { readLanguageFromCookies } from '@/lib/userPreferences'
import { Analytics } from '@vercel/analytics/next'
import ConversionTracking from '@/components/ConversionTracking'
import AffiliateClickAnalytics from '@/components/AffiliateClickAnalytics'
import MetaTracking from '@/components/MetaTracking'
import AdsTracking from '@/components/AdsTracking'
import { SOCIAL_PROFILES } from '@/lib/socialProfiles'

const manrope = Manrope({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-manrope',
  fallback: ['system-ui', 'arial'],
  preload: true,
  weight: ['300', '400', '500', '600', '700', '800'],
})

const sora = Sora({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sora',
  fallback: ['system-ui', 'arial'],
  preload: false,
  weight: ['600', '700', '800'],
})

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Domy v Itálii - Průvodce koupí domů v Itálii pro Čechy',
  description: 'Pomáháme Čechům s koupí nemovitostí v Itálii. Luxusní vily, byty a statky v nejkrásnějších italských regionech.',
  alternates: {
    canonical: '/'
  },
  robots: PUBLIC_SITE_STANDBY
    ? {
        index: false,
        follow: false
      }
    : {
        index: true,
        follow: true
      },
  openGraph: {
    title: 'Domy v Itálii - Průvodce koupí domů v Itálii',
    description: 'Pomáháme Čechům s koupí nemovitostí v Itálii. Jasně, prakticky a bez stresu.',
    url: SITE_URL,
    siteName: SITE_NAME,
    locale: 'cs_CZ',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Domy v Itálii - Průvodce koupí domů v Itálii',
    description: 'Pomáháme Čechům s koupí nemovitostí v Itálii. Jasně, prakticky a bez stresu.'
  },
}

export default async function RootLayout({ children }) {
  const language = readLanguageFromCookies(await cookies())
  const organizationSchema = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: SITE_URL,
    email: 'info@domyvitalii.cz',
    sameAs: SOCIAL_PROFILES.map(({ url }) => url)
  }

  const websiteSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: SITE_URL
  }

  return (
    <html lang={language} className={`${manrope.variable} ${sora.variable} font-sans overflow-x-hidden`}>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
        />
      </head>
      <body className="antialiased overflow-x-hidden">
        <ItalyLand />
        <NavigationProgress />
        {children}
        <ScrollToTop />
        <ConversionTracking />
        <AffiliateClickAnalytics />
        <AdsTracking />
        <MetaTracking />
        {/* Vercel Analytics */}
        <Analytics />
      </body>
    </html>
  )
}
