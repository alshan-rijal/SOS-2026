'use client'

import { LANGUAGES } from '@/lib/i18n'
import { useLanguage } from '@/components/LanguageContext'

/**
 * English / नेपाली switch: one compact text-only segmented control, "EN | ने",
 * 40px high. The selected segment is navy with white text, the other white with
 * navy text. No flag images. `lang` is set per button so a screen reader voices
 * नेपाली in Nepali.
 */
export default function LanguageToggle({ className = '' }) {
  const { lang, setLang, t } = useLanguage()

  return (
    <div
      role="group"
      aria-label={t('Change language')}
      className={`inline-flex h-10 shrink-0 items-center overflow-hidden rounded-lg border border-border bg-white ${className}`}
    >
      {LANGUAGES.map((entry) => {
        const active = lang === entry.code
        return (
          <button
            key={entry.code}
            type="button"
            lang={entry.code}
            aria-pressed={active}
            aria-label={entry.nativeLabel}
            title={entry.nativeLabel}
            onClick={() => setLang(entry.code)}
            className={`chip inline-flex h-full min-w-[44px] items-center justify-center px-3 text-xs font-semibold transition-colors duration-150 ${
              active ? 'bg-ink text-white' : 'text-ink hover:bg-surface'
            }`}
          >
            {entry.short}
          </button>
        )
      })}
    </div>
  )
}
