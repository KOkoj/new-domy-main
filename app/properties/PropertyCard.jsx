'use client';

import PropertyCardV2b from '@/components/property-card/PropertyCardV2b';

export default function PropertyCard(props) {
  const { property } = props
  const slug = property.slug?.current || property.slug || property.sanityId

  return <PropertyCardV2b {...props} href={slug ? `/properties/${slug}` : '#'} />
}
