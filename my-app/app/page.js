import AppHeader from '@/components/AppHeader'
import SiteFooter from '@/components/SiteFooter'
import ScrollReveal from '@/components/landing/ScrollReveal'
import LandingBody from '@/components/landing/LandingBody'
import HeroDevice from '@/components/landing/LandingHeroDevice'
import { FAQ_ITEMS } from '@/lib/landing-content'
import './landing.css'

export const metadata = {
  title: 'Report a local problem. Follow it until it is fixed.',
  description:
    'Report potholes, drainage, waste, water and streetlight problems in your neighbourhood, see them on a live map, and track each one until it is resolved. Free, about two minutes, and browsing needs no account.',
  openGraph: {
    title: 'Report a local problem. Follow it until it is fixed.',
    description:
      'Put a local problem on a public map in about two minutes, let neighbours verify it, and follow its status until it is resolved.',
    type: 'website',
    siteName: 'Sajha Pahal',
    locale: 'en_US',
  },
}

// Crawler metadata stays English on purpose: FAQ_ITEMS are the English source
// strings, not the reader's translated copy.
const FAQ_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQ_ITEMS.map((item) => ({
    '@type': 'Question',
    name: item.question,
    acceptedAnswer: { '@type': 'Answer', text: item.answer },
  })),
}

export default function LandingPage() {
  // overflow-x-clip (not hidden) stops a stray wide child without making this
  // wrapper a scroll container, so the sticky header keeps sticking.
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-surface">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSON_LD).replace(/</g, '\\u003c') }}
      />

      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      <AppHeader fluid />

      <main id="main" className="flex-1">
        <LandingBody device={<HeroDevice />} />
      </main>

      <SiteFooter fluid />
      <ScrollReveal />
    </div>
  )
}
