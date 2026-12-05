'use client'

import Link from 'next/link'
import Logo from '@/components/Logo'
import LanguageToggle from '@/components/LanguageToggle'
import { useLanguage } from '@/components/LanguageContext'
import { usePermissions } from '@/lib/permissions'

const LINK_GROUPS = [
  {
    title: 'Explore',
    links: [
      { href: '/dashboard', label: 'Dashboard' },
      { href: '/reports', label: 'Reports' },
      { href: '/events', label: 'Events' },
      { href: '/map', label: 'Map' },
      { href: '/reports/new', label: 'Report an issue' },
    ],
  },
  {
    title: 'Help',
    links: [
      { href: '/#faq', label: 'FAQ' },
      { href: '/#how-it-works', label: 'How it works' },
    ],
  },
]

// `fluid` switches the app container for the landing page's fluid one; both share
// the same box (see globals.css), so the footer edge always matches the header.
export default function SiteFooter({ fluid = false }) {
  const { t } = useLanguage()
  const { isAdmin } = usePermissions()
  const container = fluid ? 'landing-container' : 'app-container'

  return (
    <footer className="safe-bottom border-t border-border bg-white">
      <div
        className={`${container} grid grid-cols-1 gap-8 py-10 min-[600px]:grid-cols-3`}
      >
        <div>
          <Logo />
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
            {t(
              'A shared public record of local infrastructure problems, verified by neighbours and tracked from reported to fixed.'
            )}
          </p>
        </div>

        {LINK_GROUPS.map((group) => (
          <nav key={group.title} aria-label={t(group.title)}>
            <h2 className="text-xs font-bold uppercase tracking-wide text-muted">
              {t(group.title)}
            </h2>
            <ul className="mt-3 space-y-2">
              {/* Admins file nothing; drop the report link. */}
              {(isAdmin ? group.links.filter((link) => link.href !== '/reports/new') : group.links).map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="link-nudge inline-flex text-sm text-muted transition-colors duration-150 hover:text-ink"
                  >
                    {t(link.label)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className={`${container} flex flex-col gap-3 border-t border-border py-5 min-[600px]:flex-row min-[600px]:items-center min-[600px]:justify-between`}>
        {/* shortcut: year is hardcoded — reading the clock at render time would
            make every route dynamic under Cache Components. */}
        <p className="text-xs text-muted">{t('© 2026 Sajha Pahal. All rights reserved.')}</p>
        <LanguageToggle />
      </div>
    </footer>
  )
}
