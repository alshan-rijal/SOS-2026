'use client'

import Image from 'next/image'
import { CircleCheck, History, MapPinned } from 'lucide-react'
import { useLanguage } from '@/components/LanguageContext'
import BannerImage from '@/app/business-images/Hero-Image/Community Tech Announcement Map.png'

const POINTS = [
  { icon: CircleCheck, text: 'File a report with a photo, category and map pin.' },
  { icon: MapPinned, text: 'See every open problem on one live map.' },
  { icon: History, text: 'Follow each report from reported to fixed.' },
]

// The auth shell's left panel: the product promise, its three points and the
// real illustration, the "image panel" of the reference in our own assets.
// A client child so its copy follows the language toggle.
export default function AuthAside() {
  const { t } = useLanguage()
  return (
    <aside className="order-2 relative flex items-center justify-center overflow-hidden border-t border-ink/10 bg-white p-8 sm:p-10 lg:order-1 lg:flex-1 lg:border-l lg:border-t-0 lg:p-14">
      <div className="relative w-full max-w-md">
        <h2 className="break-words text-2xl font-bold leading-snug text-ink">
          {t('Local problems, on the record.')}
        </h2>
        <p className="mt-3 break-words text-sm leading-relaxed text-ink/65">
          {t(
            'Sajha Pahal keeps a shared list of neighbourhood infrastructure issues so nothing is lost between the report and the repair.'
          )}
        </p>

        <ul className="mt-8 space-y-4">
          {POINTS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-start gap-3 break-words text-sm text-ink/75">
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={2.2} aria-hidden="true" />
              {t(text)}
            </li>
          ))}
        </ul>

        <div className="relative mt-10 aspect-[16/9] overflow-hidden rounded-3xl border border-ink/10 shadow-[0_30px_70px_-40px_rgba(11,74,111,0.5)]">
          <Image
            src={BannerImage}
            alt={t('Neighbours reporting potholes, water and waste problems on a shared community map')}
            sizes="(min-width: 1024px) 28rem, 100vw"
            className="h-full w-full object-cover"
          />
        </div>
      </div>
    </aside>
  )
}
