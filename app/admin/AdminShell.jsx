'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  FileText,
  Users,
  MessageSquare,
  BarChart3,
  Settings,
  Home,
  LogOut,
  Menu,
  X,
  Shield,
  Video,
  Mail,
  Send,
  Search,
  Radar
} from 'lucide-react'
import { t } from '@/lib/translations'
import { getProfileDisplayName } from '@/lib/profileName'

export default function AdminShell({ children, user, profile }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [language, setLanguage] = useState('cs')
  const [newInquiries, setNewInquiries] = useState(null)
  const pathname = usePathname()

  useEffect(() => {
    const savedLanguage = localStorage.getItem('language') || 'cs'
    setLanguage(savedLanguage)

    const handleLanguageChange = (e) => {
      if (e.detail) setLanguage(e.detail)
      else if (e.newValue) setLanguage(e.newValue)
    }

    window.addEventListener('languageChange', handleLanguageChange)
    window.addEventListener('storage', handleLanguageChange)

    return () => {
      window.removeEventListener('languageChange', handleLanguageChange)
      window.removeEventListener('storage', handleLanguageChange)
    }
  }, [])

  // Number of new inquiries for the menu badge. Refreshed on navigation.
  useEffect(() => {
    let cancelled = false
    fetch('/api/admin/overview')
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        if (!cancelled && payload) setNewInquiries(payload.newInquiries ?? null)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [pathname])

  const isActive = (href) => (href === '/admin' ? pathname === '/admin' : pathname?.startsWith(href))

  // Daily work first (Czech only), then the rest as before.
  const adminMenuItems = [
    {
      title: 'Přehled',
      desc: 'Co je potřeba udělat',
      href: '/admin',
      icon: BarChart3
    },
    {
      title: 'Dotazy',
      desc: 'Dotazy z webu a odpovědi',
      href: '/admin/inquiries',
      icon: MessageSquare,
      count: newInquiries
    },
    {
      title: 'Domy',
      desc: 'Seznam a hromadné stavy',
      href: '/admin/domy',
      icon: Home
    },
    {
      title: 'Kontrola dostupnosti',
      desc: 'Zmizelé inzeráty z Immobiliare',
      href: '/admin/kontrola',
      icon: Radar
    },
    {
      titleKey: 'admin.menu.userManagement',
      descKey: 'admin.menu.userManagementDesc',
      href: '/admin/users',
      icon: Users
    },
    {
      // Internal page for Lucie and Luca; Czech only.
      title: 'Zprávy klientům',
      desc: 'Vlákno v klientské zóně',
      href: '/admin/zpravy',
      icon: Send
    },
    {
      titleKey: 'admin.menu.leads',
      descKey: 'admin.menu.leadsDesc',
      href: '/admin/leads',
      icon: Mail
    },
    {
      titleKey: 'admin.menu.intakeForms',
      descKey: 'admin.menu.intakeFormsDesc',
      href: '/admin/intake-forms',
      icon: FileText
    },
    {
      titleKey: 'admin.menu.documents',
      descKey: 'admin.menu.documentsDesc',
      href: '/admin/documents',
      icon: FileText
    },
    {
      titleKey: 'admin.menu.content',
      descKey: 'admin.menu.contentDesc',
      href: '/admin/content',
      icon: Settings
    },
    {
      title: 'DOMY · Ricerca immobili',
      desc: 'Candidati in attesa di verifica',
      href: '/admin/domy-listings',
      icon: Search
    },
    {
      titleKey: 'admin.menu.clubContent',
      descKey: 'admin.menu.clubContentDesc',
      href: '/admin/club-content',
      icon: Video
    }
    // /admin/email-test is intentionally not in the nav; it stays reachable by URL.
  ]

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
    } catch (error) {
      console.error('Logout failed:', error)
    } finally {
      window.location.assign('/')
    }
  }

  const switchLanguage = (lang) => {
    setLanguage(lang)
    localStorage.setItem('language', lang)
    window.dispatchEvent(new CustomEvent('languageChange', { detail: lang }))
    document.documentElement.lang = lang
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <div className={`fixed inset-y-0 left-0 z-50 w-64 bg-white shadow-lg transform transition-transform duration-300 ease-in-out lg:translate-x-0 ${
        sidebarOpen ? 'translate-x-0' : '-translate-x-full'
      }`}>
        <div className="flex flex-col h-full overflow-hidden">
          <div className="flex-shrink-0 flex items-center justify-between h-16 px-6 border-b">
            <Link href="/" className="flex items-center space-x-2">
              <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
                <Home className="h-4 w-4 text-white" />
              </div>
              <span className="font-bold text-gray-900">{t('admin.layout.adminPanel', language)}</span>
            </Link>
            <button className="lg:hidden" onClick={() => setSidebarOpen(false)}>
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-shrink-0 p-2 mx-4 mb-2 bg-green-50 border border-green-200 rounded">
            <div className="flex items-center space-x-1">
              <Shield className="h-4 w-4 text-green-700" />
              <span className="text-sm font-medium text-green-800">Přístup jen pro admina</span>
            </div>
          </div>

          <div className="flex-shrink-0 px-4 py-2">
            <div className="flex items-center space-x-2 bg-gray-100 rounded-lg p-1">
              <button
                onClick={() => switchLanguage('cs')}
                className={`flex-1 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  language === 'cs' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                CS
              </button>
              <button
                onClick={() => switchLanguage('en')}
                className={`flex-1 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  language === 'en' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                EN
              </button>
            </div>
          </div>

          <nav className="flex-1 min-h-0 overflow-y-auto sidebar-scroll px-4 py-4 space-y-2">
            {adminMenuItems.map((item) => {
              const Icon = item.icon
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive(item.href) ? 'page' : undefined}
                  className={`flex items-center space-x-3 px-3 py-2 rounded-lg transition-colors ${
                    isActive(item.href)
                      ? 'bg-gray-100 text-gray-900'
                      : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
                  }`}
                  onClick={() => setSidebarOpen(false)}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{item.title || t(item.titleKey, language)}</div>
                    <div className="text-sm text-gray-500">{item.desc || t(item.descKey, language)}</div>
                  </div>
                  {item.count > 0 && (
                    <span className="ml-auto rounded-full bg-[#C7895B] px-2 py-0.5 text-sm font-semibold text-white" aria-label={`${item.count} nových`}>
                      {item.count}
                    </span>
                  )}
                </Link>
              )
            })}
          </nav>

          <div className="flex-shrink-0 p-4 border-t">
            <div className="flex items-center space-x-3 mb-3">
              <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                <Users className="h-4 w-4 text-blue-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 truncate">
                  {getProfileDisplayName(profile, user?.user_metadata?.name || user?.email)}
                </p>
                <Badge variant="secondary" className="text-sm">
                  {t('admin.layout.admin', language)}
                </Badge>
              </div>
            </div>
            <div className="space-y-2">
              <Link href="/" className="w-full">
                <Button variant="outline" size="sm" className="w-full justify-start">
                  <Home className="h-4 w-4 mr-2" />
                  {t('admin.layout.viewSite', language)}
                </Button>
              </Link>
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={handleLogout}
              >
                <LogOut className="h-4 w-4 mr-2" />
                {t('admin.layout.logout', language)}
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="lg:pl-64">
        <div className="lg:hidden flex items-center justify-between h-16 px-6 bg-white border-b">
          <button onClick={() => setSidebarOpen(true)}>
            <Menu className="h-6 w-6" />
          </button>
          <h1 className="font-semibold text-gray-900">{t('admin.layout.adminPanel', language)}</h1>
          <div className="w-6" />
        </div>

        <main className="min-h-screen lg:min-h-0 p-6">
          {children}
        </main>
      </div>
    </div>
  )
}
