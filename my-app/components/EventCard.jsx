'use client'

import Link from 'next/link'
import { CalendarDays, MapPin, Users } from 'lucide-react'
import { EventPhaseBadge, SampleBadge } from '@/components/Badges'
import EventTypeIcon, { eventTypeMeta } from '@/components/EventTypeIcon'
import { eventPhase, formatEventDate, formatEventTimeRange } from '@/lib/events'
import { useLanguage } from '@/components/LanguageContext'

export function EventCardSkeleton() {
  return (
    <div className="card skeleton h-48 w-full" aria-hidden="true" />
  )
}

/** Public event card: icon, title, date, place and "N going". */
export default function EventCard({ event, onJoin, onLeave, joining = false, joinDisabledReason = null }) {
  const { t, lang, localize } = useLanguage()
  const meta = eventTypeMeta(event.type)
  const phase = eventPhase(event)
  const full = Boolean(event.maxParticipants) && event.goingCount >= event.maxParticipants
  const title = localize(event, 'title')

  return (
    <article className="card card-hover flex min-w-0 flex-col gap-3 p-[clamp(16px,2vw,24px)]">
      <div className="flex items-start gap-3">
        <EventTypeIcon type={event.type} className="h-10 w-10 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <EventPhaseBadge phase={phase} />
            {event.sample ? <SampleBadge /> : null}
          </div>
          <Link
            href={`/events/${event.id}`}
            className="mt-1.5 block truncate text-sm font-semibold text-ink hover:underline"
            title={title}
          >
            {title}
          </Link>
          <p className="mt-0.5 truncate text-xs text-muted">{t(meta.label)}</p>
        </div>
      </div>

      <dl className="space-y-1.5 text-xs text-muted">
        <div className="flex items-start gap-2">
          <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" strokeWidth={2.2} aria-hidden="true" />
          <span className="min-w-0">{formatEventDate(event.eventDate, lang)} · {formatEventTimeRange(event)}</span>
        </div>
        <div className="flex items-start gap-2">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" strokeWidth={2.2} aria-hidden="true" />
          <span className="min-w-0 truncate" title={localize(event, 'address')}>
            {localize(event, 'address') || t('Location on the map')}
            {event.ward ? ` · ${event.ward}` : ''}
          </span>
        </div>
        <div className="flex items-start gap-2">
          <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" strokeWidth={2.2} aria-hidden="true" />
          <span className="min-w-0">
            {t('{n} going', { n: event.goingCount })}
            {event.maxParticipants ? ` · ${event.maxParticipants} max` : ''}
          </span>
        </div>
      </dl>

      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
        <Link href={`/events/${event.id}`} className="link-underline text-xs font-semibold text-ink">
          {t('View details')}
        </Link>

        {event.isOrganiser ? (
          <span className="text-xs font-semibold text-muted">{t('You are organising')}</span>
        ) : joinDisabledReason ? (
          // Admins (or signed-out) cannot join: neutral label, tooltip, no handler.
          <button type="button" disabled title={joinDisabledReason} className="btn btn-ghost px-3 text-xs text-muted">
            {joinDisabledReason}
          </button>
        ) : phase === 'ended' ? (
          <span className="text-xs font-semibold text-muted">{t('Ended')}</span>
        ) : onJoin ? (
          <button
            type="button"
            disabled={joining || (full && !event.joined)}
            aria-busy={joining}
            onClick={() => (event.joined ? onLeave(event) : onJoin(event))}
            className={`btn px-3 text-xs ${event.joined ? 'btn-outline' : 'btn-cta'}`}
          >
            {joining ? <span className="btn-spinner" aria-hidden="true" /> : null}
            {joining ? t('Saving…') : event.joined ? t('Leave') : full ? t('Event full') : t('Join')}
          </button>
        ) : null}
      </div>
    </article>
  )
}
