import Link from 'next/link'
import { ArrowRight, Lock, MapPin, ThumbsUp } from 'lucide-react'
import { SeverityBadge, StatusBadge } from '@/components/Badges'
import { categoryLabel, timeAgo } from '@/lib/reports'
import { useLanguage } from '@/components/LanguageContext'

export default function ReportCard({ report, onVerify, isVerifying = false, verifyDisabledReason = null }) {
  const { t, lang, localize } = useLanguage()
  return (
    <article className="card card-hover flex min-w-0 flex-col p-[clamp(16px,2vw,24px)]">
      <div className="mb-2.5 flex flex-wrap items-center gap-2">
        <SeverityBadge severity={report.severity} />
        <StatusBadge status={report.status} />
        {report.isConfidential ? (
          <span className="chip inline-flex h-6 items-center gap-1.5 rounded-full border border-ink bg-surface px-2.5 text-xs font-semibold text-ink">
            <Lock className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
            {t('Confidential')}
          </span>
        ) : null}
        <span className="ml-auto text-xs text-muted">{timeAgo(report.createdAt, lang)}</span>
      </div>

      <h3 className="break-words text-base font-semibold leading-snug text-ink">
        <Link href={`/reports/${report.id}`} className="transition-colors duration-150 hover:text-primary">
          {report.title}
        </Link>
      </h3>

      <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-muted">
        <MapPin className="h-4 w-4 shrink-0 text-primary" strokeWidth={2.2} aria-hidden="true" />
        <span className="truncate">
          {categoryLabel(report.category, lang)}
          {localize(report, 'locationName') ? ` · ${localize(report, 'locationName')}` : ''}
        </span>
      </p>

      {report.description ? (
        <p className="mt-3 line-clamp-2 break-words text-sm leading-relaxed text-text">
          {report.description}
        </p>
      ) : null}

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-3">
        <span className="min-w-0 truncate text-xs text-muted">
          {t('Reported by {name}', { name: '' })}
          <span className="font-semibold text-text">{report.reporterName}</span>
        </span>

        <div className="flex shrink-0 items-center gap-2">
          {verifyDisabledReason ? (
            // Admins (or signed-out) cannot verify: neutral label, tooltip, no handler.
            <button
              type="button"
              disabled
              title={verifyDisabledReason}
              className="btn btn-ghost px-2.5 text-xs text-muted"
            >
              <ThumbsUp className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
              {verifyDisabledReason}
            </button>
          ) : onVerify ? (
            <button
              type="button"
              onClick={() => onVerify(report)}
              disabled={isVerifying}
              aria-pressed={report.verifiedByMe}
              aria-label={`${report.verifiedByMe ? t('Verified') : t('Verify')} — ${t(
                report.verifications === 1 ? '{n} verification' : '{n} verifications',
                { n: report.verifications }
              )}`}
              className={`btn px-2.5 text-xs ${
                report.verifiedByMe ? 'btn-primary' : 'btn-outline'
              }`}
            >
              <ThumbsUp className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
              {report.verifications}
            </button>
          ) : (
            <span className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-ink/5 px-2.5 text-xs font-semibold text-text">
              <ThumbsUp className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
              {report.verifications}
            </span>
          )}

          <Link
            href={`/reports/${report.id}`}
            className="btn btn-ghost px-2 text-xs"
          >
            {t('Details')}
            <ArrowRight className="btn-arrow h-3.5 w-3.5" strokeWidth={2.4} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  )
}

export function ReportCardSkeleton() {
  return (
    <div className="card skeleton p-[clamp(16px,2vw,24px)]">
      <div className="mb-3 flex gap-2">
        <div className="h-6 w-20 rounded-full bg-white/60" />
        <div className="h-6 w-24 rounded-full bg-white/60" />
      </div>
      <div className="h-4 w-3/4 rounded bg-white/60" />
      <div className="mt-2 h-3 w-1/2 rounded bg-white/60" />
      <div className="mt-3 h-3 w-full rounded bg-white/60" />
      <div className="mt-2 h-3 w-5/6 rounded bg-white/60" />
    </div>
  )
}
