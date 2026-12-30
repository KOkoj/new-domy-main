'use client'

import { usePathname } from 'next/navigation'
import PageLoadingSkeleton from '@/components/PageLoadingSkeleton'
import HeroLoaderFallback from '@/components/HeroLoaderFallback'

export default function Loading() {
  const pathname = usePathname()
  if (pathname === '/' || pathname === '/hero' || pathname === '/hero/') {
    return <HeroLoaderFallback />
  }
  return <PageLoadingSkeleton />
}
