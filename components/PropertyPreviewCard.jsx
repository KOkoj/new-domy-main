'use client'

import PropertyCardV2b from '@/components/property-card/PropertyCardV2b'

export function getPropertyHref(property) {
  if (property.slug?.current) return `/properties/${property.slug.current}`
  if (property.slug && typeof property.slug === 'string') return `/properties/${property.slug}`
  if (property._id) return `/properties/${property._id}`
  return '/properties'
}

export default function PropertyPreviewCard({ property, language, currency, swipe = true }) {
  return (
    <PropertyCardV2b
      property={property}
      href={getPropertyHref(property)}
      language={language}
      currency={currency}
      swipe={swipe}
    />
  )
}
