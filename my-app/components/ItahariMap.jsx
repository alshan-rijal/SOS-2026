'use client'

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import L from 'leaflet'
// leaflet.css is imported once in app/layout.js, before globals.css, so its
// defaults sit below the app's Leaflet overrides in the cascade.
import { LeafletContext, createLeafletContext } from '@react-leaflet/core'
import { Circle, Marker, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import { Crosshair, Droplet, Expand, Info, MapPin, Maximize, Radar, TrafficCone, Trash2, Waves, Zap, ZoomIn, ZoomOut } from 'lucide-react'
import {
  ITAHARI_CENTER,
  SEVERITY_CONFIG,
  SEVERITY_ORDER,
  ZONE_MIN_REPORTS,
  ZONE_RADIUS_M,
  ZONE_TIER_COLOR,
  categoryLabel,
  formatZoneRadius,
  hasCoords,
  severityLabel,
  statusLabel,
  timeAgo,
  zoneBounds,
} from '../lib/reports'
import { useLanguage } from './LanguageContext'
import { eventPhase, formatEventDate, formatEventTimeRange } from '../lib/events'
import { eventTypeMeta, EVENT_TYPES } from './EventTypeIcon'
import { SeverityBadge, StatusBadge } from './Badges'

// ---------------------------------------------------------------------------
// Pin + badge markup. Leaflet's divIcon takes an HTML string, and the app's
// supplied pin artwork (public/map-pins/*.svg, copied from
// app/business-images/Map-Icons) is loaded by URL so the browser rasterises it
// crisp at any size. Sizes are fixed pixels — large on big maps, small under
// 400px tall / 600px wide — and the anchor puts the pin's tip on the
// coordinate. Motion lives on the inner .sos-pin / .sos-pin-bob spans, never on
// the Leaflet marker element.
// ---------------------------------------------------------------------------
const REPORT_PIN = '/map-pins/pin-report.svg'

// Only one report pin was supplied, so severity reads from the size steps plus a
// small dot in the pin's head: coral for high/critical, navy for low/medium.
const HIGH_TIER = new Set(['high', 'critical'])

function pinSize(config, compact) {
  return compact ? { w: config.pin.sw, h: config.pin.sh } : { w: config.pin.w, h: config.pin.h }
}

function pinIcon({ w, h, pulse = false, tier = 'moderate' }, index, id = '') {
  const html =
    `<span class="sos-pin is-enter is-${tier}${pulse ? ' is-pulse' : ''}" data-pin-id="${id}" ` +
    `style="--pin-w:${w}px;--pin-h:${h}px;--pin-index:${index}">` +
    `<span class="sos-pin-bob">` +
    `<img class="sos-pin-img" src="${REPORT_PIN}" width="${w}" height="${h}" alt="" draggable="false" />` +
    `<span class="sos-pin-sev" aria-hidden="true"></span>` +
    `</span></span>`
  return L.divIcon({
    className: 'sos-pin-wrap',
    html,
    iconSize: [w, h],
    iconAnchor: [w / 2, h],
    popupAnchor: [0, -h],
  })
}

// The same report pin for the picker spot and the picked point.
function spotPinIcon() {
  return pinIcon({ w: 26, h: 34, pulse: true, tier: 'high' }, 0)
}

// Event category artwork supplied under app/business-images/Map-Icons. Types not
// listed here (health_camp, other) have no supplied icon and fall back to the
// white lucide badge below.
const EVENT_PIN_SRC = {
  blood_donation: '/map-pins/event-blood.svg',
  tree_plantation: '/map-pins/event-tree.svg',
  flower_plantation: '/map-pins/event-flower.svg',
  cleanliness: '/map-pins/event-clean.svg',
  food_donation: '/map-pins/event-food.svg',
  clothes_donation: '/map-pins/event-clothes.svg',
  awareness: '/map-pins/event-awareness.svg',
}

// Serialise a lucide icon node (see EventTypeIcon) into the fallback badge SVG.
function iconNodeToSvg(node, size) {
  const body = node
    .map(([tag, attrs]) => {
      const pairs = Object.entries(attrs)
        .filter(([key]) => key !== 'key')
        .map(([key, value]) => `${key}="${value}"`)
        .join(' ')
      return `<${tag} ${pairs}/>`
    })
    .join('')
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" ` +
    `viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ` +
    `stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
  )
}

const EVENT_BADGE_SVG = Object.fromEntries(
  EVENT_TYPES.map(({ key, node }) => [key, iconNodeToSvg(node, 24)])
)

// Event marker: the supplied category pin, or a white pill with a coral ring
// and the type's lucide icon for the categories without artwork.
function eventPinIcon(type, size, index, id) {
  const src = EVENT_PIN_SRC[type]
  if (src) {
    const w = Math.round(size * 0.86)
    const html =
      `<span class="sos-event-pin" data-event-id="${id}" ` +
      `style="--event-w:${w}px;--event-h:${size}px;--event-index:${index}">` +
      `<img class="sos-event-pin-img" src="${src}" width="${w}" height="${size}" alt="" draggable="false" /></span>`
    return L.divIcon({
      className: 'sos-event-wrap',
      html,
      iconSize: [w, size],
      iconAnchor: [w / 2, size],
      popupAnchor: [0, -size],
    })
  }
  const html =
    `<span class="sos-event-badge" data-event-id="${id}" ` +
    `style="--event-badge:${size}px;--event-badge-index:${index}">` +
    `${EVENT_BADGE_SVG[type] ?? EVENT_BADGE_SVG.other}</span>`
  return L.divIcon({
    className: 'sos-event-wrap',
    html,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  })
}

const CATEGORY_ICONS = {
  'Road & Potholes': TrafficCone,
  'Water Supply': Droplet,
  Electricity: Zap,
  'Waste Management': Trash2,
  Drainage: Waves,
}

const METERS_PER_DEG_LAT = 111320
// Zone pills only clutter the map once you are close enough to read them.
const ZONE_LABEL_MIN_ZOOM = 13

// One shared, empty anchor icon for label markers — the pill is the tooltip.
const ZONE_LABEL_ICON = L.divIcon({
  className: 'sos-zone-label',
  iconSize: [0, 0],
  iconAnchor: [0, 0],
})

// Without a cluster plugin (none is allowed here), events that land on the same
// spot are merged into one badge with a count instead of stacking invisibly.
function groupBySpot(events) {
  const groups = new Map()
  for (const event of events) {
    const key = `${Number(event.latitude).toFixed(4)},${Number(event.longitude).toFixed(4)}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(event)
  }
  return [...groups.values()].map((members) => ({
    lead: members[0],
    count: members.length,
    members,
  }))
}

// ---------------------------------------------------------------------------
// Clustering — grid-based, computed from the current zoom, no library. Pins in
// the same grid cell merge into one round badge until the grid is finer than a
// pin. Cells are square in degrees (so slightly wider east–west near Itahari).
// shortcut: switch to distance-based clustering if cluster shapes ever need to
// be round; a square grid is fine for a city-scale map.
// ---------------------------------------------------------------------------
function clusterReports(reports, zoomLevel) {
  const cell = 90 / Math.pow(2, zoomLevel)
  const groups = new Map()
  for (const report of reports) {
    const key = `${Math.floor(report.latitude / cell)}:${Math.floor(report.longitude / cell)}`
    const bucket = groups.get(key)
    if (bucket) bucket.push(report)
    else groups.set(key, [report])
  }
  return [...groups.values()].map((members) => ({
    id: `cluster-${members.map((r) => r.id).sort()[0]}`,
    lat: members.reduce((sum, r) => sum + r.latitude, 0) / members.length,
    lng: members.reduce((sum, r) => sum + r.longitude, 0) / members.length,
    reports: members,
    critical: members.some((r) => r.severity === 'critical'),
  }))
}

function clusterIcon(count, coral) {
  const size = count < 10 ? 32 : count < 100 ? 38 : 44
  const html =
    `<span class="sos-cluster" style="--cluster-size:${size}px;` +
    `--cluster-bg:${coral ? '#C0392B' : '#1C4E8F'}">${count}</span>`
  return L.divIcon({
    className: 'sos-cluster-wrap',
    html,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  })
}

// Density circles for the heat layer: aggregate into coarse cells so 500 reports
// draw a few dozen coral circles, not 500.
function heatCircles(reports) {
  const cell = 90 / Math.pow(2, 12)
  const groups = new Map()
  for (const report of reports) {
    const key = `${Math.floor(report.latitude / cell)}:${Math.floor(report.longitude / cell)}`
    const bucket = groups.get(key)
    if (bucket) bucket.push(report)
    else groups.set(key, [report])
  }
  const meters = cell * METERS_PER_DEG_LAT
  return [...groups.values()].map((members) => ({
    id: `heat-${members[0].id}`,
    lat: members.reduce((sum, r) => sum + r.latitude, 0) / members.length,
    lng: members.reduce((sum, r) => sum + r.longitude, 0) / members.length,
    // Never a blob: the density cell draws at a readable city-block radius.
    radius: Math.min(500, Math.max(180, meters * 0.5)),
    weight: members.length,
  }))
}

// Two base maps, both free tile services. Streets is OpenStreetMap; Light is
// CARTO Positron. Keyed so switching forces a fresh TileLayer.
const BASE_MAPS = {
  streets: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
  },
  light: {
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
  },
}

// Phones get smaller pins and a collapsed legend. Read once on the client (the
// map is only ever mounted through dynamic ssr:false).
function useIsCompact() {
  const [compact, setCompact] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 600px)').matches
  )
  useEffect(() => {
    const media = window.matchMedia('(max-width: 600px)')
    const update = () => setCompact(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return compact
}

// Small maps (under 400px tall or under 600px wide) get the compact pin scale, on
// top of the phone-width check above. Measured from the live container so the
// dashboard mini map counts even on a wide desktop viewport.
function useSmallMap(map) {
  const [small, setSmall] = useState(false)
  useEffect(() => {
    const el = map?.getContainer()
    if (!el) return
    const check = () => setSmall(el.clientHeight < 400 || el.clientWidth < 600)
    check()
    const observer = new ResizeObserver(check)
    observer.observe(el)
    return () => observer.disconnect()
  }, [map])
  return small
}

function PickCapture({ onPick }) {
  useMapEvents({
    click(e) {
      onPick({ lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6) })
    },
  })
  return null
}

// Fit the viewport to the markers the first time they arrive. Later data
// changes (a category filter, a join, a verification) must not move the map.
function FitToReports({ points, enabled }) {
  const map = useMap()
  const fitted = useRef(false)
  useEffect(() => {
    if (!enabled || fitted.current || points.length === 0) return
    fitted.current = true
    if (points.length === 1) {
      map.setView(points[0], 15)
      return
    }
    map.fitBounds(L.latLngBounds(points), { padding: [24, 24], maxZoom: 16 })
  }, [map, points, enabled])
  return null
}

// Fly smoothly when a parent (list item, zone card or signal alert) asks for a
// specific view. A fresh `focus` object each click re-triggers the flight, and
// reduced motion jumps straight to the target instead of animating.
function FocusController({ focus }) {
  const map = useMap()
  useEffect(() => {
    if (!focus) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (focus.bounds) {
      if (reduce) map.fitBounds(focus.bounds, { padding: [60, 60], maxZoom: 16, animate: false })
      else map.flyToBounds(focus.bounds, { padding: [60, 60], maxZoom: 16, duration: 0.8 })
    } else if (Number.isFinite(focus.lat)) {
      const zoom = focus.zoom ?? 16
      if (reduce) map.setView([focus.lat, focus.lng], zoom, { animate: false })
      else map.flyTo([focus.lat, focus.lng], zoom, { duration: 0.8 })
    }
  }, [map, focus])
  return null
}

// Bounce the selected pin once, without recreating every icon (which would
// replay the drop-in animation on every selection change).
function SelectedStyler({ selectedId }) {
  const map = useMap()
  useEffect(() => {
    const container = map.getContainer()
    // Retire pins that were active so dropping back to the base state cannot
    // replay the drop-in animation.
    container.querySelectorAll('.sos-pin.is-active').forEach((el) => {
      el.classList.remove('is-active')
      el.classList.remove('is-enter')
    })
    if (!selectedId) return
    const pin = container.querySelector(`.sos-pin[data-pin-id="${selectedId}"]`)
    if (!pin) return
    pin.classList.remove('is-enter')
    void pin.offsetWidth
    pin.classList.add('is-active')
  }, [map, selectedId])
  return null
}

// Highlight a pin while its list card is hovered (no icon rebuild).
function HoverStyler({ hoverId }) {
  const map = useMap()
  useEffect(() => {
    const container = map.getContainer()
    container.querySelectorAll('.sos-pin.is-hover').forEach((el) => el.classList.remove('is-hover'))
    if (!hoverId) return
    container.querySelector(`.sos-pin[data-pin-id="${hoverId}"]`)?.classList.add('is-hover')
  }, [map, hoverId])
  return null
}

// Report the current zoom up, so clustering can recompute. Fires on mount and
// on every zoomend only — never on pan.
function ZoomWatcher({ onChange }) {
  const map = useMap()
  const report = useCallback(() => onChange(map.getZoom()), [map, onChange])
  useEffect(() => {
    report()
  }, [report])
  useMapEvents({ zoomend: report })
  return null
}

// Report the current bounds after every move, so the parent list can follow.
function BoundsWatcher({ onChange }) {
  const map = useMap()
  const report = useCallback(() => onChange(map.getBounds()), [map, onChange])
  useMapEvents({ moveend: report })
  return null
}

// A click on empty map (not a pin) drops a "report here" spot.
function ReportSpotCatcher({ enabled, onSpot }) {
  useMapEvents({
    click(e) {
      if (!enabled) return
      onSpot({ lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6) })
    },
  })
  return null
}

function SpotMarker({ spot, children }) {
  const markerRef = useRef(null)
  useEffect(() => {
    markerRef.current?.openPopup()
  }, [spot])
  return (
    <Marker
      ref={markerRef}
      position={[spot.lat, spot.lng]}
      icon={spotPinIcon()}
    >
      <Popup maxWidth={260} minWidth={200}>{children}</Popup>
    </Marker>
  )
}

function ZonePopup({ zone, onViewReports }) {
  const map = useMap()
  const { t, lang } = useLanguage()
  return (
    <div className="w-[15rem] max-w-[78vw]">
      <p className="flex items-start gap-2 text-sm font-bold leading-snug text-ink">
        <Radar className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={2.2} aria-hidden="true" />
        <span className="min-w-0 break-words">{zone.label}</span>
      </p>
      <p className="mt-1 text-xs text-muted">{t('{n} reports in this zone', { n: zone.count })}</p>

      <ul className="mt-2.5 space-y-1">
        {zone.categories.map(({ category, count }) => {
          const Icon = CATEGORY_ICONS[category] ?? MapPin
          return (
            <li key={category} className="flex items-center gap-2 text-xs text-text">
              <Icon className="h-3.5 w-3.5 shrink-0 text-muted" strokeWidth={2.2} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{categoryLabel(category, lang)}</span>
              <span className="font-semibold text-muted">{count}</span>
            </li>
          )
        })}
      </ul>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {SEVERITY_ORDER.filter((key) => zone.severities[key] > 0).map((key) => (
          <span
            key={key}
            className="inline-flex items-center gap-1.5 rounded-full bg-ink/5 px-2 py-0.5 text-[11px] font-semibold text-text"
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: SEVERITY_CONFIG[key].pin.fill }}
              aria-hidden="true"
            />
            {severityLabel(key, lang)} {zone.severities[key]}
          </span>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() =>
            map.flyToBounds(L.latLngBounds(zoneBounds(zone)), {
              padding: [40, 40],
              maxZoom: 16,
              duration: 0.8,
            })
          }
          className="btn btn-cta px-2.5 text-xs"
        >
          {t('Zoom to zone')}
        </button>
        {onViewReports ? (
          <button
            type="button"
            onClick={() => onViewReports(zone)}
            className="btn btn-outline px-2.5 text-xs"
          >
            {t('View reports')}
          </button>
        ) : null}
      </div>
    </div>
  )
}

/**
 * One circle per problem-prone zone, colour-coded by severity tier (coral when
 * the zone holds a high/critical report, navy otherwise) with a pill label
 * lifted above the zone's north edge and clamped inside the map, and a popup.
 * Every zone gets its own single circle, so several show at once; the radius is
 * in metres and never exceeds the zone join radius. The member pins stay on top
 * of the circle, their tips on their own coordinates.
 */
function ZoneLayer({ zones, selectedZoneId, onViewReports }) {
  const map = useMap()
  const { t } = useLanguage()
  const [zoom, setZoom] = useState(() => map.getZoom())

  // Keep every pill inside the map frame by nudging its inner span. A transform
  // (not a margin) is used so Leaflet's own tooltip width measurement — and
  // with it the pill's centring — never changes.
  const clampLabels = useCallback(() => {
    const container = map.getContainer()
    const frame = container.getBoundingClientRect()
    container.querySelectorAll('.sos-zone-pill').forEach((pill) => {
      pill.style.transform = 'none'
      const rect = pill.getBoundingClientRect()
      let shift = 0
      if (rect.left < frame.left + 8) shift = frame.left + 8 - rect.left
      else if (rect.right > frame.right - 8) shift = frame.right - 8 - rect.right
      pill.style.transform = shift ? `translateX(${Math.round(shift)}px)` : ''
    })
  }, [map])

  useMapEvents({
    zoomend: () => setZoom(map.getZoom()),
    moveend: clampLabels,
    resize: clampLabels,
  })

  useEffect(() => {
    clampLabels()
  }, [zones, zoom, clampLabels])

  const topId = zones[0]?.id
  const showLabels = zoom >= ZONE_LABEL_MIN_ZOOM

  return zones.map((zone) => {
    const center = [zone.center.lat, zone.center.lng]
    const tier = zone.severityTier ?? 'moderate'
    const color = ZONE_TIER_COLOR[tier]
    const strong = zone.id === topId || zone.id === selectedZoneId
    return (
      <Fragment key={zone.id}>
        <Circle
          center={center}
          radius={Math.min(zone.drawRadius, ZONE_RADIUS_M)}
          pathOptions={{
            color,
            weight: strong ? 3 : 2,
            fillColor: color,
            fillOpacity: 0.18,
          }}
        >
          <Popup maxWidth={280} minWidth={240}>
            <ZonePopup zone={zone} onViewReports={onViewReports} />
          </Popup>
        </Circle>
        {showLabels ? (
          <Marker
            position={[zone.center.lat + zone.drawRadius / METERS_PER_DEG_LAT, zone.center.lng]}
            interactive={false}
            keyboard={false}
            icon={ZONE_LABEL_ICON}
          >
            <Tooltip
              permanent
              direction="top"
              offset={[0, -8]}
              opacity={1}
              className="sos-zone-label-tip"
            >
              <span className={`sos-zone-pill is-${tier}`}>
                <span className="sos-zone-full">
                  {t(tier === 'high' ? 'High-severity zone' : 'Problem-prone zone')} ·{' '}
                  {t('{n} issues', { n: zone.count })}
                </span>
                <span className="sos-zone-short">{t('Zone · {n}', { n: zone.count })}</span>
              </span>
            </Tooltip>
          </Marker>
        ) : null}
      </Fragment>
    )
  })
}

function ReportPopup({ report, currentUserId, onVerify, isVerifying, canVerify = true }) {
  const { t, lang, localize } = useLanguage()
  const isOwner = Boolean(currentUserId && report.userId && currentUserId === report.userId)
  return (
    <div className="w-[15rem] max-w-[78vw]">
      {report.imageUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element -- remote Supabase Storage URL */
        <img
          src={report.imageUrl}
          alt=""
          className="mb-2.5 h-28 w-full rounded-lg object-cover"
        />
      ) : (
        <div className="mb-2.5 flex h-16 w-full items-center justify-center rounded-lg bg-ink/5 text-xs font-medium text-muted">
          {t('No photo attached')}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <SeverityBadge severity={report.severity} />
        <StatusBadge status={report.status} />
      </div>

      <p className="mt-2 break-words text-sm font-bold leading-snug text-ink">{report.title}</p>
      <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
        <span className="inline-flex rounded-full bg-ink/5 px-2 py-0.5 text-[11px] font-medium text-ink">
          {categoryLabel(report.category, lang)}
        </span>
        {localize(report, 'locationName') ? (
          <span className="truncate">{localize(report, 'locationName')}</span>
        ) : null}
      </p>
      <p className="mt-1 text-xs text-muted">
        {t(report.verifications === 1 ? '{n} verification' : '{n} verifications', {
          n: report.verifications,
        })}{' '}
        · {timeAgo(report.createdAt, lang)}
      </p>
      <p className="text-xs text-muted">{t('Reported by {name}', { name: report.reporterName })}</p>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        {isOwner ? (
          <span className="text-xs font-semibold text-muted">{t('You reported this')}</span>
        ) : !canVerify ? (
          <button type="button" disabled title={t("Admins can't verify")} className="text-xs font-semibold text-muted" >
            {t("Admins can't verify")}
          </button>
        ) : onVerify ? (
          <button
            type="button"
            onClick={() => onVerify(report)}
            disabled={isVerifying || report.verifiedByMe}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-70 ${
              report.verifiedByMe ? 'bg-surface text-ink' : 'bg-ink text-white hover:bg-ink/90'
            }`}
          >
            {isVerifying ? t('Saving…') : report.verifiedByMe ? t('Verified') : t('Verify')}
          </button>
        ) : (
          <Link href="/login" className="link-underline text-xs font-semibold text-ink">
            {t('Sign in to verify')}
          </Link>
        )}

        <Link href={`/reports/${report.id}`} className="link-underline text-xs font-semibold text-ink">
          {t('View details')}
        </Link>
      </div>
    </div>
  )
}

function EventPopup({ group, currentUserId, joining, onJoin, onLeave, canJoin = true }) {
  const { t, lang, localize } = useLanguage()
  const event = group.lead
  const meta = eventTypeMeta(event.type)
  const phase = eventPhase(event)
  const full = Boolean(event.maxParticipants) && event.goingCount >= event.maxParticipants

  return (
    <div className="w-[15rem] max-w-[78vw]">
      <div className="flex items-center gap-2">
        <meta.Icon className="h-6 w-6 shrink-0" />
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
          {t(meta.label)}
        </span>
      </div>

      <p className="mt-1.5 break-words text-sm font-bold leading-snug text-ink">
        {localize(event, 'title')}
      </p>
      <p className="mt-1 text-xs text-muted">
        {formatEventDate(event.eventDate, lang)} · {formatEventTimeRange(event)}
      </p>
      <p className="mt-0.5 break-words text-xs text-muted">
        {localize(event, 'address') || t('Location on the map')}
        {event.ward ? ` · ${event.ward}` : ''}
      </p>
      <p className="mt-1 text-xs font-semibold text-text">
        {t('{n} people going', { n: event.goingCount })}
      </p>
      {group.count > 1 ? (
        <p className="mt-0.5 text-xs text-muted">{t('{n} events at this spot', { n: group.count })}</p>
      ) : null}

      <div className="mt-2.5 flex items-center justify-between gap-2">
        {event.isOrganiser ? (
          <span className="text-xs font-semibold text-muted">{t('You are organising')}</span>
        ) : !canJoin ? (
          <button type="button" disabled title={t("Admins can't join")} className="text-xs font-semibold text-muted">
            {t("Admins can't join")}
          </button>
        ) : phase === 'ended' ? (
          <span className="text-xs font-semibold text-muted">{t('Ended')}</span>
        ) : !currentUserId ? (
          <Link href="/login" className="link-underline text-xs font-semibold text-ink">
            {t('Sign in to join')}
          </Link>
        ) : full && !event.joined ? (
          <span className="text-xs font-semibold text-muted">{t('Event full')}</span>
        ) : (
          <button
            type="button"
            onClick={() => (event.joined ? onLeave(event) : onJoin(event))}
            disabled={joining}
            className={`btn px-2.5 text-xs ${event.joined ? 'btn-outline' : 'btn-cta'}`}
          >
            {joining ? t('Saving…') : event.joined ? t('Leave') : t('Join')}
          </button>
        )}

        <Link href={`/events/${event.id}`} className="link-underline text-xs font-semibold text-ink">
          {t('View details')}
        </Link>
      </div>
    </div>
  )
}

/**
 * Event pins and their areas. Approved upcoming and today events each get one
 * dashed navy circle at the event's own radius (50–500 m). Past events keep
 * their pin but lose the circle.
 *
 * `autoOpenEventId` opens that event's popup as if it had been clicked — used
 * when the category filter picks out a matching event.
 */
function EventLayer({
  events,
  compact,
  onSelectEvent,
  onJoin,
  onLeave,
  joiningId,
  currentUserId,
  canJoin = true,
  autoOpenEventId = null,
}) {
  const map = useMap()
  const markers = useRef(new Map())
  const located = useMemo(() => events.filter(hasCoords), [events])
  const groups = useMemo(() => groupBySpot(located), [located])
  const active = located.filter((event) => eventPhase(event) !== 'ended')

  const icons = useMemo(() => {
    const size = compact ? 34 : 40
    const byId = new Map()
    groups.forEach((group, index) => {
      byId.set(group.lead.id, eventPinIcon(group.lead.type, size, index, group.lead.id))
    })
    return byId
  }, [groups, compact])

  // Open the chosen popup once the fly-to settles, so the popup's own auto-pan
  // never fights the flight. Nothing focused means whatever is open closes.
  useEffect(() => {
    if (!autoOpenEventId) {
      map.closePopup()
      return
    }
    const group = groups.find((entry) =>
      entry.members.some((member) => member.id === autoOpenEventId)
    )
    const marker = group ? markers.current.get(group.lead.id) : null
    if (!marker) return
    const open = () => marker.openPopup()
    map.once('moveend', open)
    return () => map.off('moveend', open)
  }, [map, groups, autoOpenEventId])

  return (
    <>
      {active.map((event) => {
        const center = [event.latitude, event.longitude]
        // Event areas stay within 50–500 m so a bad radiusM can never draw a blob.
        const radius = Math.min(500, Math.max(50, event.radiusM || 150))
        return (
          <Circle
            key={`zone-${event.id}`}
            center={center}
            radius={radius}
            pathOptions={{
              color: '#1C4E8F',
              weight: 2,
              dashArray: '6 6',
              fillColor: '#1C4E8F',
              fillOpacity: 0.08,
            }}
          />
        )
      })}

      {groups.map((group) => (
        <Marker
          key={group.lead.id}
          ref={(instance) => {
            if (instance) markers.current.set(group.lead.id, instance)
            else markers.current.delete(group.lead.id)
          }}
          position={[group.lead.latitude, group.lead.longitude]}
          icon={icons.get(group.lead.id)}
          zIndexOffset={500}
          eventHandlers={onSelectEvent ? { click: () => onSelectEvent(group.lead.id) } : undefined}
        >
          <Popup maxWidth={280} minWidth={240}>
            <EventPopup
              group={group}
              currentUserId={currentUserId}
              joining={joiningId === group.lead.id}
              onJoin={onJoin}
              onLeave={onLeave}
              canJoin={canJoin}
            />
          </Popup>
        </Marker>
      ))}
    </>
  )
}

// Why not react-leaflet's <MapContainer>? It builds the Leaflet map in a ref callback but removes
// it in an effect cleanup, keeping the instance alive. Next's route cache (plus Strict Mode / Fast
// Refresh) runs cleanups and re-runs effects without destroying the component — so the map is
// revived after map.remove() and <TileLayer> crashes with "appendChild of undefined".
// Creating the map inside the effect instead makes every (re)activation build a fresh, live map.
function SafeMap({ className, zoom, children, onReady }) {
  const hostRef = useRef(null)
  const [context, setContext] = useState(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const map = new L.Map(host, {
      scrollWheelZoom: false,
      // The app draws its own control column (zoom, locate, fit, fullscreen,
      // attribution) so Leaflet adds none.
      zoomControl: false,
      attributionControl: false,
    })
    map.setView([ITAHARI_CENTER.lat, ITAHARI_CENTER.lng], zoom)
    setContext(createLeafletContext(map))
    onReady?.(map)

    // Leaflet caches its pixel size; tell it on mount, when the container
    // changes and on an orientation change (the container resizes with it).
    const refresh = () => map.invalidateSize()
    const raf = requestAnimationFrame(refresh)
    const observer = new ResizeObserver(refresh)
    observer.observe(host)
    window.addEventListener('orientationchange', refresh)
    window.addEventListener('resize', refresh)

    return () => {
      // Drop children first so they never re-attach to the removed map on reactivation.
      cancelAnimationFrame(raf)
      observer.disconnect()
      window.removeEventListener('orientationchange', refresh)
      window.removeEventListener('resize', refresh)
      setContext(null)
      map.remove()
      onReady?.(null)
    }
  }, [zoom, onReady])

  return (
    <div ref={hostRef} className={className}>
      {context && <LeafletContext value={context}>{children}</LeafletContext>}
    </div>
  )
}

/**
 * Shared Leaflet map. Only rendered through next/dynamic({ ssr: false }) because
 * Leaflet touches window on import.
 *
 * `reports` are normalised report objects; entries without valid coordinates are
 * skipped. Clicking a marker selects it (and opens its popup); in picker mode
 * (`onPick`) clicking the map returns the clicked coordinates instead.
 *
 * `zones` come from findProblemZones (see lib/reports.js) and are drawn as one
 * coral circle each. `focus` is a fresh { lat, lng, zoom } or { bounds } object
 * that flies the map to a location when it changes.
 *
 * Pins are clustered client-side from the current zoom (see clusterReports):
 * nearby pins merge into a count badge until the grid is finer than a pin.
 */
export default function ItahariMap({
  reports = [],
  zones = [],
  selectedId = null,
  selectedZoneId = null,
  onSelect,
  onPick = null,
  picked = null,
  height = '100%',
  className = '',
  zoom = 13,
  showLegend = false,
  showPopups = true,
  showZones = true,
  zoneRadius = ZONE_RADIUS_M,
  fitToReports = true,
  onVerify = null,
  verifyingId = null,
  currentUserId = null,
  canVerify = true,
  canJoin = true,
  onViewReports = null,
  focus = null,
  events = [],
  onSelectEvent = null,
  onJoinEvent = null,
  onLeaveEvent = null,
  joiningEventId = null,
  autoOpenEventId = null,
  layers = { pins: true, zones: true, heat: false, events: true },
  baseMap = 'streets',
  myReportsOnly = false,
  canReport = false,
  hoverId = null,
  onHoverReport = null,
  onBoundsChange = null,
  embedded = false,
}) {
  const phone = useIsCompact()
  const { t, lang } = useLanguage()
  const [mapInstance, setMapInstance] = useState(null)
  const [zoomLevel, setZoomLevel] = useState(zoom)
  const [reportSpot, setReportSpot] = useState(null)
  const [locateNote, setLocateNote] = useState('')
  const [attributionOpen, setAttributionOpen] = useState(false)
  const accuracyRef = useRef(null)
  const handleReady = useCallback((map) => setMapInstance(map), [])
  const handleZoom = useCallback((z) => setZoomLevel(z), [])
  // A phone-width viewport, or a map box narrower than 600px / shorter than
  // 400px, gets the compact pin and badge scale.
  const smallMap = useSmallMap(mapInstance)
  const compact = phone || smallMap

  const located = useMemo(() => {
    const withCoords = reports.filter(hasCoords)
    // "My reports": only the signed-in user's own pins.
    return myReportsOnly && currentUserId
      ? withCoords.filter((report) => report.userId === currentUserId)
      : withCoords
  }, [reports, myReportsOnly, currentUserId])

  // Clusters recompute only when the report set or the zoom changes — never on a
  // pan (the parent does not re-render on move).
  const clusters = useMemo(() => clusterReports(located, zoomLevel), [located, zoomLevel])
  const heat = useMemo(() => (layers.heat ? heatCircles(located) : []), [located, layers.heat])

  const points = useMemo(
    () => [
      ...located.map((report) => [report.latitude, report.longitude]),
      ...events.filter(hasCoords).map((event) => [event.latitude, event.longitude]),
    ],
    [located, events]
  )

  // Controls. The map instance arrives after mount (SafeMap.onReady).
  const fitAll = useCallback(() => {
    if (!mapInstance || points.length === 0) return
    if (points.length === 1) mapInstance.setView(points[0], 15)
    else mapInstance.fitBounds(L.latLngBounds(points), { padding: [24, 24], maxZoom: 16 })
  }, [mapInstance, points])

  const locate = useCallback(() => {
    if (!mapInstance) return
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocateNote(t('Location is not available on this device.'))
      return
    }
    setLocateNote(t('Finding your location…'))
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords
        setLocateNote('')
        mapInstance.setView([latitude, longitude], Math.max(mapInstance.getZoom(), 15))
        accuracyRef.current?.remove()
        accuracyRef.current = L.circle([latitude, longitude], {
          radius: accuracy,
          color: '#1C4E8F',
          weight: 1,
          fillColor: '#1C4E8F',
          fillOpacity: 0.1,
        }).addTo(mapInstance)
      },
      () =>
        setLocateNote(
          t('We could not get your location. Check the browser permission and try again.')
        ),
      { enableHighAccuracy: true, timeout: 8000 }
    )
  }, [mapInstance, t])

  const toggleFullscreen = useCallback(() => {
    const el = mapInstance?.getContainer()?.parentElement
    if (!el) return
    if (document.fullscreenElement) document.exitFullscreen?.()
    else el.requestFullscreen?.()
  }, [mapInstance])

  const zoomToCluster = useCallback(
    (cluster) => {
      if (!mapInstance) return
      const next = Math.min(mapInstance.getZoom() + 2, 18)
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (reduce) mapInstance.setView([cluster.lat, cluster.lng], next, { animate: false })
      else mapInstance.flyTo([cluster.lat, cluster.lng], next, { duration: 0.5 })
      setReportSpot(null)
    },
    [mapInstance]
  )

  // A metre scale bar, bottom-left, added to the live map instance.
  useEffect(() => {
    if (!mapInstance) return
    const scale = L.control.scale({ imperial: false, position: 'bottomleft' })
    scale.addTo(mapInstance)
    return () => scale.remove()
  }, [mapInstance])

  // Stable icons: identity changes only when the report set (or pin scale)
  // changes, so selecting a pin never replays the drop-in animation.
  const icons = useMemo(() => {
    const map = new Map()
    located.forEach((report, index) => {
      const config = SEVERITY_CONFIG[report.severity] ?? SEVERITY_CONFIG.medium
      const { w, h } = pinSize(config, compact)
      map.set(
        report.id,
        pinIcon(
          {
            w,
            h,
            pulse: config.pin.pulse,
            tier: HIGH_TIER.has(report.severity) ? 'high' : 'moderate',
          },
          index,
          report.id
        )
      )
    })
    return map
  }, [located, compact])

  const legend = (
    <>
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
        {t('Severity')}
      </p>
      <ul className="space-y-1">
        {Object.entries(SEVERITY_CONFIG).map(([key, config]) => (
          <li key={key} className="flex items-center gap-2 text-xs text-text">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: HIGH_TIER.has(key) ? '#C0392B' : '#1C4E8F' }}
              aria-hidden="true"
            />
            {severityLabel(key, lang)}
          </li>
        ))}
      </ul>
      <p className="mb-1.5 mt-2 border-t border-border pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
        {t('Zones')}
      </p>
      <ul className="space-y-1">
        <li className="flex items-center gap-2 text-xs text-text">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
          {t('High-severity zone ({n}+ reports within {r}, a high or critical one among them)', {
            n: ZONE_MIN_REPORTS,
            r: formatZoneRadius(zoneRadius),
          })}
        </li>
        <li className="flex items-center gap-2 text-xs text-text">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-ink" aria-hidden="true" />
          {t('Other zone ({n}+ reports within {r})', {
            n: ZONE_MIN_REPORTS,
            r: formatZoneRadius(zoneRadius),
          })}
        </li>
        <li className="flex items-center gap-2 text-xs text-text">
          {/* eslint-disable-next-line @next/next/no-img-element -- local pin artwork */}
          <img src={REPORT_PIN} width="11" height="15" alt="" className="shrink-0" />
          {t('Single report')}
        </li>
      </ul>

      {events.length > 0 ? (
        <>
          <p className="mb-1.5 mt-2 border-t border-border pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
            {t('Events')}
          </p>
          <ul className="space-y-1">
            {EVENT_TYPES.map(({ key, label, Icon }) => (
              <li key={key} className="flex items-center gap-2 text-xs text-text">
                {EVENT_PIN_SRC[key] ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element -- local pin artwork */}
                    <img src={EVENT_PIN_SRC[key]} width="14" height="16" alt="" className="shrink-0" />
                  </>
                ) : (
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                {t(label)}
              </li>
            ))}
            <li className="flex items-center gap-2 text-xs text-text">
              <span
                className="h-3 w-4 shrink-0 rounded-full border-2 border-dashed border-ink"
                aria-hidden="true"
              />
              {t('Event area (its radius)')}
            </li>
          </ul>
        </>
      ) : null}
    </>
  )

  return (
    <div
      className={`relative z-0 w-full overflow-hidden rounded-[14px] ring-1 ring-border ${className}`}
      style={{ height }}
    >
      <SafeMap className="h-full w-full" zoom={zoom} onReady={handleReady}>
        <TileLayer
          key={baseMap}
          attribution={(BASE_MAPS[baseMap] ?? BASE_MAPS.streets).attribution}
          url={(BASE_MAPS[baseMap] ?? BASE_MAPS.streets).url}
        />

        {/* Heat first, so pins and zones sit above the coral density circles. */}
        {heat.map((cell) => (
          <Circle
            key={cell.id}
            center={[cell.lat, cell.lng]}
            radius={cell.radius}
            interactive={false}
            pathOptions={{
              color: '#1C4E8F',
              weight: 0,
              fillColor: '#1C4E8F',
              fillOpacity: Math.min(0.5, 0.12 + cell.weight * 0.06),
            }}
          />
        ))}

        {layers.zones ? (
          <ZoneLayer
            zones={showZones ? zones : []}
            selectedZoneId={selectedZoneId}
            onViewReports={onViewReports}
          />
        ) : null}

        {layers.events && events.length > 0 ? (
          <EventLayer
            events={events}
            compact={compact}
            onSelectEvent={onSelectEvent}
            onJoin={onJoinEvent}
            onLeave={onLeaveEvent}
            joiningId={joiningEventId}
            currentUserId={currentUserId}
            canJoin={canJoin}
            autoOpenEventId={autoOpenEventId}
          />
        ) : null}

        {/* Pins, or a cluster badge when several share a grid cell at this zoom. */}
        {layers.pins
          ? clusters.map((cluster) => {
              if (cluster.reports.length > 1) {
                return (
                  <Marker
                    key={cluster.id}
                    position={[cluster.lat, cluster.lng]}
                    icon={clusterIcon(cluster.reports.length, cluster.critical)}
                    eventHandlers={{ click: () => zoomToCluster(cluster) }}
                  />
                )
              }
              const report = cluster.reports[0]
              return (
                <Marker
                  key={report.id}
                  position={[report.latitude, report.longitude]}
                  icon={icons.get(report.id)}
                  eventHandlers={{
                    click: onSelect ? () => onSelect(report.id) : undefined,
                    mouseover: onHoverReport ? () => onHoverReport(report.id) : undefined,
                    mouseout: onHoverReport ? () => onHoverReport(null) : undefined,
                  }}
                >
                  {showPopups ? (
                    <Popup maxWidth={280} minWidth={240}>
                      <ReportPopup
                        report={report}
                        currentUserId={currentUserId}
                        onVerify={onVerify}
                        isVerifying={verifyingId === report.id}
                        canVerify={canVerify}
                      />
                    </Popup>
                  ) : null}
                </Marker>
              )
            })
          : null}

        {picked ? (
          <Marker
            position={[picked.lat, picked.lng]}
            icon={spotPinIcon()}
          />
        ) : null}

        {reportSpot && canReport ? (
          <SpotMarker spot={reportSpot}>
            <div>
              <p className="text-sm font-semibold text-ink">{t('Report a problem here?')}</p>
              <p className="mt-1 text-xs text-muted">
                {t('The new report will start on the point you clicked.')}
              </p>
              <Link
                href={`/reports/new?lat=${reportSpot.lat}&lng=${reportSpot.lng}`}
                className="btn btn-cta mt-2.5 px-3 text-xs"
              >
                {t('Report an issue here')}
              </Link>
            </div>
          </SpotMarker>
        ) : null}

        <FitToReports points={points} enabled={fitToReports} />
        <FocusController focus={focus} />
        <SelectedStyler selectedId={selectedId} />
        <HoverStyler hoverId={hoverId} />
        <ZoomWatcher onChange={handleZoom} />
        {onBoundsChange ? <BoundsWatcher onChange={onBoundsChange} /> : null}
        {onPick ? <PickCapture onPick={onPick} /> : null}
        {canReport && !onPick ? <ReportSpotCatcher enabled onSpot={setReportSpot} /> : null}
      </SafeMap>

      {/* One palette control column: zoom, locate, fit, fullscreen. On a short
          map the buttons and gaps shrink so the column never overflows. */}
      {mapInstance ? (
        <div className={`absolute right-3 top-3 z-[402] flex flex-col ${compact ? 'gap-1' : 'gap-2'}`}>
          <button type="button" onClick={() => mapInstance.zoomIn()} title={t('Zoom in')} aria-label={t('Zoom in')} className={`sos-map-btn${compact ? ' sos-map-btn-sm' : ''}`}>
            <ZoomIn className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => mapInstance.zoomOut()} title={t('Zoom out')} aria-label={t('Zoom out')} className={`sos-map-btn${compact ? ' sos-map-btn-sm' : ''}`}>
            <ZoomOut className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
          </button>
          <button type="button" onClick={locate} title={t('Locate me')} aria-label={t('Locate me')} className={`sos-map-btn${compact ? ' sos-map-btn-sm' : ''}`}>
            <Crosshair className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
          </button>
          <button type="button" onClick={fitAll} title={t('Fit all')} aria-label={t('Fit all')} className={`sos-map-btn${compact ? ' sos-map-btn-sm' : ''}`}>
            <Maximize className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
          </button>
          <button type="button" onClick={toggleFullscreen} title={t('Fullscreen')} aria-label={t('Fullscreen')} className={`sos-map-btn${compact ? ' sos-map-btn-sm' : ''}`}>
            <Expand className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Attribution collapsed to one small info button, bottom-right. */}
      {mapInstance ? (
        <button
          type="button"
          onClick={() => setAttributionOpen((open) => !open)}
          aria-pressed={attributionOpen}
          title={t('Map data')}
          aria-label={t('Map data')}
          className={`sos-map-btn absolute bottom-3 right-3 z-[402]${compact ? ' sos-map-btn-sm' : ''}`}
        >
          <Info className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
        </button>
      ) : null}

      {attributionOpen ? (
        <p
          className="absolute bottom-14 right-3 z-[401] max-w-[min(22rem,calc(100%-1.5rem))] rounded-lg bg-white/95 px-3 py-2 text-[10px] leading-snug text-text shadow ring-1 ring-border"
          dangerouslySetInnerHTML={{
            __html: (BASE_MAPS[baseMap] ?? BASE_MAPS.streets).attribution,
          }}
        />
      ) : null}

      {locateNote ? (
        <p className="absolute left-3 top-3 z-[402] max-w-[calc(100%-1.5rem)] rounded-lg bg-white/95 px-3 py-1.5 text-xs font-medium text-ink shadow ring-1 ring-border">
          {locateNote}
        </p>
      ) : null}

      {embedded && compact ? (
        <p className="pointer-events-none absolute left-1/2 top-2 z-[402] -translate-x-1/2 whitespace-nowrap rounded-full bg-white/90 px-3 py-1 text-[11px] font-medium text-text shadow ring-1 ring-border">
          {t('Use two fingers to move the map')}
        </p>
      ) : null}

      {/* Empty state only when there is genuinely nothing to show (and never over
          a picker map, where an empty report list is expected). */}
      {!onPick && located.length === 0 && !events.some(hasCoords) ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-white/70">
          <p className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-text shadow-sm ring-1 ring-border">
            {t('No reports with a map location yet.')}
          </p>
        </div>
      ) : null}

      {showLegend ? (
        /* One collapsible legend at every size. Leaflet's map pane sits at the
           same z-index as an open panel, so an always-open legend would paint
           over every popup; capped so it can never leave the map either. */
        <details className="absolute bottom-10 left-3 z-[400] max-w-[min(20rem,calc(100%-1.5rem))] rounded-xl bg-white/95 px-3 py-2 shadow-md ring-1 ring-border">
          <summary className="cursor-pointer list-none text-[11px] font-semibold uppercase tracking-wide text-muted">
            {t('Legend')}
          </summary>
          <div className="mt-1.5 max-h-[min(18rem,50dvh)] overflow-y-auto">{legend}</div>
        </details>
      ) : null}
    </div>
  )
}