'use client'

import { SEVERITY_CONFIG, severityLabel } from '@/lib/reports'
import { eventStatusMeta } from '@/lib/events'
import { useLanguage } from '@/components/LanguageContext'

// StatusBadge moved to its own component (components/StatusBadge.jsx); it is
// re-exported here so existing `@/components/Badges` imports keep working.
export { default as StatusBadge } from '@/components/StatusBadge'

// One pill shape for every badge: same height, radius and font size.
const BADGE = 'chip inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold'

export function SeverityBadge({ severity, className = '' }) {
  const { lang } = useLanguage()
  const cfg = SEVERITY_CONFIG[severity] ?? SEVERITY_CONFIG.medium
  return (
    <span className={`${BADGE} ${cfg.badge} ${className}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} aria-hidden="true" />
      {severityLabel(severity, lang)}
    </span>
  )
}

// Event review status. One outline chip per state; colours come from
// eventStatusMeta (lib/events.js).
export function EventStatusBadge({ status, className = '' }) {
  const { t } = useLanguage()
  const cfg = eventStatusMeta(status)
  return <span className={`${BADGE} ${cfg.badge} ${className}`}>{t(cfg.label)}</span>
}

// "Upcoming" / "Today" / "Ended" — always computed from the date, never stored.
export function EventPhaseBadge({ phase, className = '' }) {
  const { t } = useLanguage()
  const config = {
    upcoming: { label: 'Upcoming', style: 'bg-white text-info border-info/50' },
    today: { label: 'Today', style: 'bg-accent text-on-accent border-accent' },
    ended: { label: 'Ended', style: 'bg-white text-muted border-border' },
  }[phase] ?? { label: 'Upcoming', style: 'bg-white text-info border-info/50' }
  return <span className={`${BADGE} ${config.style} ${className}`}>{t(config.label)}</span>
}

// Marks the six example events seeded in local mode.
export function SampleBadge({ className = '' }) {
  const { t } = useLanguage()
  return (
    <span
      className={`${BADGE} bg-white text-muted border-border ${className}`}
      title={t('Example data')}
    >
      {t('Sample')}
    </span>
  )
}
