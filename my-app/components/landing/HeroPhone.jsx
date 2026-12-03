'use client'

// The hero's live-record phone, the right-hand column of the landing hero.
//
// It is a client component because most of what makes it feel alive is timing:
// the phone rises on hover, the record scrolls inside the screen on its own and
// pauses when you touch it, the numbers count up once, and a row lights up now
// and then as if new activity arrived. The data itself is fetched on the server
// (components/landing/LandingHeroDevice) and handed down as plain values, so
// every number here is a real read of the public record. When the record is
// empty the phone falls back to clearly-labelled sample content, so it never
// reads as broken.
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  CircleCheck,
  Droplet,
  FileText,
  ThumbsUp,
  TrafficCone,
  Trash2,
  Users,
  Waves,
  Zap,
} from 'lucide-react'
import CountUp from '@/components/landing/CountUp'
import StatusBadge from '@/components/StatusBadge'
import EventTypeIcon, { eventTypeMeta } from '@/components/EventTypeIcon'
import { useLanguage } from '@/components/LanguageContext'
import { eventPhase, formatEventDate, listEvents } from '@/lib/events'
import { SEVERITY_CONFIG } from '@/lib/reports'
import { formatNumber, timeAgo } from '@/lib/format'

// Icon, label and status chip per metric card. The chip is a real status word,
// not a made-up trend line.
const METRICS = [
  { key: 'submitted', icon: FileText, label: 'Reports submitted', chip: 'Live' },
  { key: 'fixed', icon: CircleCheck, label: 'Reports fixed', chip: 'Resolved' },
  { key: 'verifications', icon: ThumbsUp, label: 'Neighbour verifications', chip: 'Verified' },
  { key: 'contributors', icon: Users, label: 'Active contributors', chip: 'Active' },
]

const CATEGORY_ICONS = {
  'Road & Potholes': TrafficCone,
  'Water Supply': Droplet,
  Electricity: Zap,
  'Waste Management': Trash2,
  Drainage: Waves,
}

// The five statuses, in order, and the palette tone each segment takes. Coral is
// reserved for the outcome nobody wants, the lightest surface for the one they do.
const STATUS_ORDER = ['reported', 'under_verification', 'in_progress', 'fixed', 'cannot_fix']
const STATUS_TONE = {
  reported: '#0b4a6f',
  under_verification: 'rgba(11, 74, 111, 0.55)',
  in_progress: 'rgba(11, 74, 111, 0.25)',
  fixed: '#eaf4fb',
  cannot_fix: '#ff6b5a',
}
const STATUS_SHORT = {
  reported: 'Reported',
  under_verification: 'Verifying',
  in_progress: 'In progress',
  fixed: 'Fixed',
  cannot_fix: "Can't fix",
}

// Sample content only ever renders behind the "Sample" tag, and disappears the
// moment one real row exists. Numbers are round and obviously illustrative.
const SAMPLE = {
  stats: [
    { key: 'submitted', value: 128 },
    { key: 'fixed', value: 74 },
    { key: 'verifications', value: 312 },
    { key: 'contributors', value: 96 },
  ],
  statusCounts: { reported: 34, under_verification: 12, in_progress: 8, fixed: 74, cannot_fix: 0 },
  recent: [
    { id: 's1', title: 'Deep pothole on the main road', locationName: 'Ward 4, Itahari', category: 'Road & Potholes', status: 'reported', minutesAgo: 4 },
    { id: 's2', title: 'Blocked drain flooding the crossing', locationName: 'Ward 6, Itahari', category: 'Drainage', status: 'in_progress', minutesAgo: 37 },
    { id: 's3', title: 'Streetlight out since last week', locationName: 'Ward 2, Itahari', category: 'Electricity', status: 'under_verification', minutesAgo: 96 },
    { id: 's4', title: 'Overflowing bin near the school gate', locationName: 'Ward 8, Itahari', category: 'Waste Management', status: 'fixed', minutesAgo: 210 },
  ],
  pins: [
    { latitude: 26.6646, longitude: 87.2718, severity: 'high' },
    { latitude: 26.672, longitude: 87.281, severity: 'medium' },
    { latitude: 26.658, longitude: 87.265, severity: 'low' },
    { latitude: 26.669, longitude: 87.276, severity: 'critical' },
  ],
  zone: { center: { lat: 26.6665, lng: 87.2745 }, drawRadius: 420, severityTier: 'high' },
}

const DROP =
  'M0 -1 C0.62 -1 1.05 -0.42 1.05 0.16 C1.05 0.9 0 1.75 0 1.75 C0 1.75 -1.05 0.9 -1.05 0.16 C-1.05 -0.42 -0.62 -1 0 -1 Z'
const DROP_SCALE = { critical: 4.6, high: 4, medium: 3.4, low: 2.7 }

/** Static SVG map: severity-sized pins and, when one exists, a coral zone. */
function PhoneMap({ pins, zone }) {
  const view = { w: 100, h: 60, pad: 12 }
  const lats = pins.map((pin) => pin.latitude)
  const lngs = pins.map((pin) => pin.longitude)
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)
  const minLng = Math.min(...lngs)
  const maxLng = Math.max(...lngs)
  const spanLat = Math.max(0.0004, maxLat - minLat)
  const spanLng = Math.max(0.0004, maxLng - minLng)
  const toX = (lng) => view.pad + ((lng - minLng) / spanLng) * (view.w - view.pad * 2)
  const toY = (lat) => view.pad + ((maxLat - lat) / spanLat) * (view.h - view.pad * 2)
  const unitsPerMeter = (view.h - view.pad * 2) / (spanLat * 111320)

  return (
    <svg viewBox={`0 0 ${view.w} ${view.h}`} aria-hidden="true" className="hero-phone-mapsvg">
      <rect width={view.w} height={view.h} fill="#eaf4fb" />
      <path d={`M-4 ${view.h * 0.72} L${view.w + 4} ${view.h * 0.34}`} fill="none" stroke="#ffffff" strokeWidth="6" />
      <path d={`M${view.w * 0.3} -4 L${view.w * 0.42} ${view.h + 4}`} fill="none" stroke="#ffffff" strokeWidth="4" />
      <path d={`M-4 ${view.h * 0.2} L${view.w + 4} ${view.h * 0.86}`} fill="none" stroke="rgba(11,74,111,0.1)" strokeWidth="2" />
      {zone ? (
        <circle
          cx={toX(zone.center.lng)}
          cy={toY(zone.center.lat)}
          r={Math.min(view.h, Math.max(6, zone.drawRadius * unitsPerMeter))}
          fill="rgba(255,107,90,0.24)"
          stroke="#ff6b5a"
          strokeWidth="1"
        />
      ) : null}
      {pins.map((pin, index) => {
        const cfg = SEVERITY_CONFIG[pin.severity] ?? SEVERITY_CONFIG.medium
        const scale = DROP_SCALE[pin.severity] ?? DROP_SCALE.medium
        return (
          <path
            key={`${pin.latitude}-${pin.longitude}-${index}`}
            d={DROP}
            transform={`translate(${toX(pin.longitude)} ${toY(pin.latitude)}) scale(${scale})`}
            fill={cfg.pin.fill}
            stroke={cfg.pin.border}
            strokeWidth="0.28"
            strokeLinejoin="round"
          />
        )
      })}
    </svg>
  )
}

export default function HeroPhone({ data }) {
  const { t, lang, localize } = useLanguage()
  const rootRef = useRef(null)
  const screenRef = useRef(null)
  const pausedRef = useRef(false)

  const [events, setEvents] = useState(null)
  const [activeRow, setActiveRow] = useState(-1)

  // One switch: real data, or clearly-labelled sample when there is none.
  const useSample = !data || data.sample === true
  const stats = useSample ? SAMPLE.stats : (data.stats ?? [])
  const statusCounts = useSample ? SAMPLE.statusCounts : (data.statusCounts ?? {})
  const recent = useSample ? SAMPLE.recent : (data.recent ?? [])
  const pins = useSample ? SAMPLE.pins : (data.pins ?? [])
  const zone = useSample ? SAMPLE.zone : (data.zone ?? null)

  const metricByKey = new Map(stats.map((stat) => [stat.key, stat]))
  const statusTotal = STATUS_ORDER.reduce((sum, key) => sum + (statusCounts[key] ?? 0), 0)

  // --- upcoming events (same driver as the Events page) ----------------------
  useEffect(() => {
    let active = true
    listEvents({ when: 'upcoming' })
      .then((rows) => {
        if (!active) return
        setEvents((rows ?? []).filter((event) => eventPhase(event) !== 'ended').slice(0, 2))
      })
      .catch(() => {
        if (active) setEvents([])
      })
    return () => {
      active = false
    }
  }, [])

  // --- pause the loops when the tab is hidden or the hero is off screen ------
  useEffect(() => {
    const hero = rootRef.current?.closest('.hero')
    let outOfView = false
    let observer
    const update = () => {
      pausedRef.current = document.hidden || outOfView
    }
    if (hero && typeof IntersectionObserver === 'function') {
      observer = new IntersectionObserver(
        ([entry]) => {
          outOfView = !entry.isIntersecting
          update()
        },
        { threshold: 0.05 }
      )
      observer.observe(hero)
    }
    document.addEventListener('visibilitychange', update)
    update()
    return () => {
      observer?.disconnect()
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  // --- the record scrolls itself: down, a pause, back up, a pause ------------
  useEffect(() => {
    const screen = screenRef.current
    if (!screen) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const SPEED = 13 // px per second
    const EDGE_PAUSE = 1400
    let frame = 0
    let last = 0
    let direction = 1
    let edgeUntil = 0
    let hovering = false
    let resumeUntil = 0

    const tick = (now) => {
      frame = requestAnimationFrame(tick)
      const delta = last ? now - last : 0
      last = now
      if (pausedRef.current || hovering || now < resumeUntil) return
      const max = screen.scrollHeight - screen.clientHeight
      if (max <= 4) return
      if (edgeUntil) {
        if (now < edgeUntil) return
        edgeUntil = 0
        direction = -direction
      }
      let next = screen.scrollTop + (direction * SPEED * delta) / 1000
      if (next >= max) {
        next = max
        edgeUntil = now + EDGE_PAUSE
      } else if (next <= 0) {
        next = 0
        edgeUntil = now + EDGE_PAUSE
      }
      screen.scrollTop = next
    }
    frame = requestAnimationFrame(tick)

    const hold = () => {
      hovering = true
    }
    const release = () => {
      hovering = false
      resumeUntil = performance.now() + 3000
    }
    const touched = () => {
      resumeUntil = performance.now() + 3000
    }

    screen.addEventListener('pointerenter', hold)
    screen.addEventListener('pointerleave', release)
    screen.addEventListener('focusin', hold)
    screen.addEventListener('focusout', release)
    screen.addEventListener('touchstart', touched, { passive: true })

    return () => {
      cancelAnimationFrame(frame)
      screen.removeEventListener('pointerenter', hold)
      screen.removeEventListener('pointerleave', release)
      screen.removeEventListener('focusin', hold)
      screen.removeEventListener('focusout', release)
      screen.removeEventListener('touchstart', touched)
    }
  }, [])

  // --- new activity: one row lights up now and then --------------------------
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const count = recent.length
    if (count === 0) return
    let index = 0
    let clear
    const show = () => {
      if (pausedRef.current) return
      setActiveRow(index % count)
      index += 1
      clear = setTimeout(() => setActiveRow(-1), 1300)
    }
    const first = setTimeout(show, 2600)
    const loop = setInterval(show, 4200)
    return () => {
      clearTimeout(first)
      clearTimeout(clear)
      clearInterval(loop)
    }
  }, [recent.length])

  return (
    <div className="hero-device" ref={rootRef}>
      <div className="hero-device-frame">
        <span className="hero-device-notch" aria-hidden="true" />

        <div className="hero-device-scroll" ref={screenRef}>
          {/* a) live label */}
          <div className="hero-phone-block">
            <p className="hero-phone-live-label">
              <span className="hero-phone-live-dot" aria-hidden="true" />
              {t('Live from the record')}
              {useSample ? <span className="hero-phone-sample">{t('Sample')}</span> : null}
            </p>
          </div>

          {/* b) 2x2 metric cards */}
          {stats.length > 0 ? (
            <div className="hero-phone-block">
              <div className="hero-phone-metrics">
                {METRICS.map(({ key, icon: Icon, label, chip }) => {
                  const stat = metricByKey.get(key)
                  if (!stat) return null
                  return (
                    <div key={key} className="hero-phone-metric">
                      <span className="hero-phone-metric-icon" aria-hidden="true">
                        <Icon className="h-3.5 w-3.5" strokeWidth={2.2} />
                      </span>
                      <p className="hero-phone-metric-value">
                        <CountUp value={stat.value} lang={lang} />
                      </p>
                      <p className="hero-phone-metric-label">{t(label)}</p>
                      <span className="hero-phone-chip">{t(chip)}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : null}

          {/* c) status split */}
          {statusTotal > 0 ? (
            <div className="hero-phone-block">
              <p className="hero-phone-heading">{t('Status split')}</p>
              <div className="hero-phone-statusbar" aria-hidden="true">
                {STATUS_ORDER.map((key) => (
                  <span
                    key={key}
                    className="hero-phone-statusseg"
                    style={{
                      width: `${((statusCounts[key] ?? 0) / statusTotal) * 100}%`,
                      background: STATUS_TONE[key],
                    }}
                  />
                ))}
              </div>
              <ul className="hero-phone-legend">
                {STATUS_ORDER.map((key) => (
                  <li key={key} className="hero-phone-legenditem">
                    <span className="hero-phone-dot" style={{ background: STATUS_TONE[key] }} aria-hidden="true" />
                    <span>{t(STATUS_SHORT[key])}</span>
                    <span className="hero-phone-legendcount">{formatNumber(statusCounts[key] ?? 0, lang)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* d) recent reports */}
          {recent.length > 0 ? (
            <div className="hero-phone-block">
              <p className="hero-phone-heading">{t('Recent reports')}</p>
              <ul className="hero-phone-rows">
                {recent.slice(0, 4).map((report, index) => {
                  const Icon = CATEGORY_ICONS[report.category] ?? FileText
                  const ago = report.minutesAgo != null
                    ? t('{n} min ago', { n: formatNumber(report.minutesAgo, lang) })
                    : timeAgo(report.updatedAt, lang)
                  const className = `hero-phone-row${activeRow === index ? ' is-active' : ''}`
                  const body = (
                    <>
                      <span className="hero-phone-row-icon" aria-hidden="true">
                        <Icon className="h-3.5 w-3.5" strokeWidth={2.2} />
                      </span>
                      <span className="hero-phone-row-body">
                        <span className="hero-phone-row-title" title={report.title}>
                          {report.title}
                        </span>
                        <span className="hero-phone-row-meta">
                          {report.locationName || t('No location given')} · {ago}
                        </span>
                        <StatusBadge status={report.status} />
                      </span>
                    </>
                  )
                  return (
                    <li key={report.id} className={className}>
                      {report.id?.startsWith('s') ? (
                        <span className="hero-phone-row-inner">{body}</span>
                      ) : (
                        <Link href={`/reports/${report.id}`} className="hero-phone-row-inner">
                          {body}
                        </Link>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : null}

          {/* e) mini map */}
          {pins.length > 0 ? (
            <div className="hero-phone-block">
              <p className="hero-phone-heading">{t('Latest on the map')}</p>
              <div className="hero-phone-map" role="img" aria-label={t('Latest on the map')}>
                <PhoneMap pins={pins} zone={zone} />
              </div>
            </div>
          ) : null}

          {/* f) upcoming events */}
          {events && events.length > 0 ? (
            <div className="hero-phone-block">
              <p className="hero-phone-heading">{t('Upcoming events')}</p>
              <ul className="hero-phone-events">
                {events.map((event) => (
                  <li key={event.id}>
                    <Link href={`/events/${event.id}`} className="hero-phone-event">
                      <EventTypeIcon type={event.type} className="hero-phone-event-icon" />
                      <span className="hero-phone-row-body">
                        <span className="hero-phone-row-title" title={localize(event, 'title')}>
                          {localize(event, 'title')}
                        </span>
                        <span className="hero-phone-row-meta">
                          {t(eventTypeMeta(event.type).label)} · {formatEventDate(event.eventDate, lang)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* g) footer */}
          <div className="hero-phone-block">
            <div className="hero-phone-footer">
              <Link href="/reports" className="hero-phone-footer-link">
                {t('View all reports')}
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.4} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>

        <span className="hero-device-home" aria-hidden="true" />
      </div>
    </div>
  )
}
