'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CircleCheck,
  Clock,
  Download,
  FileText,
  Lock,
  ScrollText,
  ShieldCheck,
  ShieldX,
  StickyNote,
  Trash2,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { categoryLabel, describeError, statusLabel } from '@/lib/reports'
import { RANGE_PRESETS, fetchAdminAnalytics, listAuditLog, resolveRange } from '@/lib/admin'
import { EVENTS_BACKEND } from '@/lib/events'
import { formatDate, formatDuration, formatNumber, formatPercent, timeAgo } from '@/lib/format'
import Breadcrumbs from '@/components/Breadcrumbs'
import StatusBadge from '@/components/StatusBadge'
import DbNotice from '@/components/admin/DbNotice'
import ErrorCard from '@/components/admin/ErrorCard'
import AdminStatusDonut from '@/components/admin/AdminStatusDonut'
import { useLanguage } from '@/components/LanguageContext'

// Palette-only donut tones. The legend carries the number and the percentage, so
// the chart is never read by colour alone.
const DONUT_TONES = ['#ff6b5a', '#0b4a6f', 'rgba(11,74,111,0.55)', 'rgba(11,74,111,0.25)', '#eaf4fb']
const DONUT_STATUSES = ['reported', 'under_verification', 'in_progress', 'fixed', 'cannot_fix']

const AUDIT_ICONS = {
  'report.export': Download,
  'report.note': StickyNote,
  'report.confidential_change': Lock,
  'report.delete': Trash2,
}

/** Count of events still waiting for review, or null when events are local. */
async function fetchPendingEvents(supabase) {
  if (EVENTS_BACKEND !== 'supabase') return null
  const { count, error } = await supabase
    .from('events')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending_review')
  return error ? null : count ?? 0
}

export default function AdminOverview() {
  const { t, lang } = useLanguage()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const supabase = useMemo(() => createClient(), [])

  const preset = searchParams.get('range') || '7d'
  const customFrom = searchParams.get('from') || ''
  const customTo = searchParams.get('to') || ''

  const [data, setData] = useState(null)
  const [confidential, setConfidential] = useState(null)
  const [eventsPending, setEventsPending] = useState(null)
  const [auditRows, setAuditRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const range = useMemo(() => resolveRange(preset, customFrom, customTo), [preset, customFrom, customTo])

  const setRange = useCallback(
    (patch) => {
      const params = new URLSearchParams(searchParams.toString())
      for (const [key, value] of Object.entries(patch)) {
        if (value) params.set(key, value)
        else params.delete(key)
      }
      const query = params.toString()
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
    },
    [router, pathname, searchParams]
  )

  const load = useCallback(async (guard) => {
    setLoading(true)
    setError(null)
    try {
      // Every read is independent; a missing audit table or events backend only
      // blanks its own panel and never fails the whole dashboard.
      const [analytics, conf, events, audit] = await Promise.all([
        fetchAdminAnalytics(supabase, range),
        supabase.from('reports').select('id', { count: 'exact', head: true }).eq('is_confidential', true),
        fetchPendingEvents(supabase),
        listAuditLog(supabase, 6).catch(() => ({ rows: [] })),
      ])
      if (guard?.cancelled) return
      setData(analytics)
      setConfidential(conf.error ? null : conf.count ?? 0)
      setEventsPending(events)
      setAuditRows(audit.rows ?? [])
    } catch (err) {
      if (!guard?.cancelled) setError(describeError(err, 'admin overview'))
    } finally {
      if (!guard?.cancelled) setLoading(false)
    }
  }, [supabase, range])

  useEffect(() => {
    const guard = { cancelled: false }
    Promise.resolve().then(() => load(guard))
    return () => {
      guard.cancelled = true
    }
  }, [load])

  const kpis = useMemo(() => {
    const byStatus = data?.byStatus ?? {}
    return [
      { key: 'total', label: 'Total reports', value: data?.total ?? 0, icon: FileText },
      { key: 'pending', label: 'Pending verification', value: byStatus.reported ?? 0, icon: Clock },
      { key: 'fixed', label: 'Resolved / fixed issues', value: byStatus.fixed ?? 0, icon: CircleCheck },
      { key: 'events', label: 'Pending event approvals', value: eventsPending, icon: CalendarDays },
      { key: 'confidential', label: 'Confidential reports', value: confidential, icon: Lock },
      { key: 'cannot', label: 'Cannot be fixed', value: byStatus.cannot_fix ?? 0, icon: ShieldX },
    ]
  }, [data, eventsPending, confidential])

  const quickActions = [
    { href: '/admin/queue', label: 'Moderation Queue', icon: ShieldCheck },
    { href: '/admin/reports', label: 'Reports Management', icon: FileText },
    { href: '/admin/events', label: 'Events Approval Queue', icon: CalendarDays },
    { href: '/admin/activity', label: 'Audit Log', icon: ScrollText },
  ]

  const categoryData = useMemo(
    () =>
      (data?.byCategory ?? []).map((row) => ({
        name: categoryLabel(row.category, lang),
        count: row.count,
      })),
    [data, lang]
  )
  const maxCategory = Math.max(1, ...categoryData.map((row) => row.count))

  const volumeData = useMemo(
    () => (data?.byDay ?? []).map((row) => ({ date: row.day.slice(5), count: row.count })),
    [data]
  )

  const donutData = useMemo(() => {
    const byStatus = data?.byStatus ?? {}
    const total = data?.total || 0
    return DONUT_STATUSES.map((status, index) => ({
      status,
      name: statusLabel(status, lang),
      value: byStatus[status] ?? 0,
      tone: DONUT_TONES[index],
      percent: total ? Math.round(((byStatus[status] ?? 0) / total) * 100) : 0,
    })).filter((row) => row.value > 0)
  }, [data, lang])

  return (
    <div className="space-y-5">
      <Breadcrumbs items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Admin', href: '/admin' }, { label: 'Overview' }]} />

      {/* Page header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">{t('Civic Moderation Dashboard')}</h1>
          <p className="mt-1 text-sm text-ink/60">
            {t('Sajha Pahal — Community Problem Reporting')} · {formatDate(new Date(), lang)}
          </p>
        </div>
        <Link href="/admin/exports" className="btn btn-outline shrink-0 self-start px-3.5 sm:self-auto">
          <Download className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
          {t('Export')}
        </Link>
      </div>

      {data?.dbStale ? <DbNotice /> : null}
      {error ? <ErrorCard message={error.message} detail={error.detail} onRetry={load} /> : null}

      {/* KPI summary cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
        {kpis.map(({ key, label, value, icon: Icon }) => (
          <div key={key} className="card card-hover flex flex-col gap-3 p-[clamp(16px,2vw,24px)]">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface text-ink">
              <Icon className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
            </span>
            <div>
              <p className="text-2xl font-bold tracking-tight text-ink">
                {loading ? <span className="skeleton inline-block h-6 w-10 rounded" /> : formatNumber(value, lang)}
              </p>
              <p className="mt-0.5 text-xs font-medium text-ink/60">{t(label)}</p>
            </div>
            {key === 'total' && data ? (
              <p className={`text-[11px] font-semibold ${data.trend.delta >= 0 ? 'text-ink/60' : 'text-accent'}`}>
                {data.trend.delta >= 0 ? '+' : ''}
                {formatNumber(data.trend.delta, lang)} {t('vs previous 7 days')}
              </p>
            ) : null}
          </div>
        ))}
      </div>

      {/* Range selector */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-ink/50">{t('Date range')}</span>
        {RANGE_PRESETS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setRange({ range: option.value })}
            aria-pressed={preset === option.value}
            className={`chip inline-flex h-9 items-center rounded-full border px-3 text-xs font-semibold ${
              preset === option.value ? 'border-ink bg-ink text-white' : 'border-ink/15 bg-white text-ink/70'
            }`}
          >
            {t(option.label)}
          </button>
        ))}
        {preset === 'custom' ? (
          <span className="flex items-center gap-2">
            <input type="date" value={customFrom} onChange={(e) => setRange({ from: e.target.value })}
              className="h-9 rounded-lg border border-ink/15 bg-white px-2 text-sm text-ink focus:border-accent focus:outline-none" aria-label={t('From')} />
            <input type="date" value={customTo} onChange={(e) => setRange({ to: e.target.value })}
              className="h-9 rounded-lg border border-ink/15 bg-white px-2 text-sm text-ink focus:border-accent focus:outline-none" aria-label={t('To')} />
          </span>
        ) : null}
      </div>

      {/* Quick actions */}
      <section>
        <h2 className="text-sm font-bold uppercase tracking-wider text-ink/60">{t('Quick actions')}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {quickActions.map((action) => {
            const Icon = action.icon
            return (
              <Link
                key={action.href}
                href={action.href}
                className="card card-hover row-hover group flex items-center gap-3 p-4"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface text-ink">
                  <Icon className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 text-sm font-semibold text-ink">{t(action.label)}</span>
                <ArrowRight className="h-5 w-5 shrink-0 text-ink/40 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={2} aria-hidden="true" />
              </Link>
            )
          })}
        </div>
      </section>

      {/* Volume + status overview */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="card p-[clamp(16px,2vw,24px)] lg:col-span-8">
          <h2 className="text-base font-bold text-ink">{t('Report volume')}</h2>
          <div className="mt-4 h-64">
            {loading ? (
              <div className="h-full w-full skeleton rounded" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={volumeData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="adminVolume" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ff6b5a" stopOpacity={0.15} />
                      <stop offset="100%" stopColor="#ff6b5a" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(11,74,111,0.12)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#0b4a6f' }} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#0b4a6f' }} axisLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Area type="monotone" dataKey="count" name={t('Reports')} stroke="#ff6b5a" strokeWidth={2.2} fill="url(#adminVolume)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="card flex flex-col p-[clamp(16px,2vw,24px)] lg:col-span-4">
          <h2 className="text-base font-bold text-ink">{t('Status overview')}</h2>
          {loading ? (
            <div className="mt-4 h-44 w-44 self-center skeleton rounded-full" />
          ) : donutData.length === 0 ? (
            <p className="mt-4 text-sm text-ink/55">{t('No data in this range.')}</p>
          ) : (
            <>
              <div className="mt-2 self-center">
                <AdminStatusDonut data={donutData} total={data?.total ?? 0} label={t('Total reports')} />
              </div>
              <ul className="mt-3 space-y-1.5">
                {donutData.map((entry) => (
                  <li key={entry.status} className="flex items-center gap-2 text-xs text-ink/75">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-ink/20" style={{ backgroundColor: entry.tone }} aria-hidden="true" />
                    <span className="truncate">{entry.name}</span>
                    <span className="ml-auto font-semibold text-ink">{formatNumber(entry.value, lang)} · {formatPercent(entry.percent, lang)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      {/* Category breakdown */}
      <section className="card p-[clamp(16px,2vw,24px)]">
        <h2 className="text-base font-bold text-ink">{t('Issues by category')}</h2>
        <div className="mt-4 h-64">
          {loading ? (
            <div className="h-full w-full skeleton rounded" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(11,74,111,0.12)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#0b4a6f' }} axisLine={false} interval={0} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#0b4a6f' }} axisLine={false} />
                <Tooltip cursor={{ fill: 'rgba(234,244,251,0.5)' }} contentStyle={tooltipStyle} />
                <Bar dataKey="count" name={t('Reports')} radius={[6, 6, 0, 0]}>
                  {categoryData.map((row) => (
                    <Cell key={row.name} fill={row.count === maxCategory ? '#ff6b5a' : '#0b4a6f'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
        <p className="sr-only">{t('Issues by category')}: {categoryData.map((row) => `${row.name} ${row.count}`).join(', ')}</p>
      </section>

      {/* Throughput */}
      <div className="grid gap-5 sm:grid-cols-3">
        <Metric label={t('Average time to verify')} value={data ? formatDuration(data.avgVerifyHours, lang) : '—'} />
        <Metric label={t('Average time to resolve')} value={data ? formatDuration(data.avgResolveHours, lang) : '—'} />
        <Metric label={t('Fixed rate')} value={data ? formatPercent(data.fixedRate, lang) : '—'} />
      </div>

      {/* Recent admin activity + needs attention */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="card p-[clamp(16px,2vw,24px)] lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-ink">{t('Recent admin activity')}</h2>
            <Link href="/admin/activity" className="inline-flex items-center gap-1 text-xs font-semibold text-ink/70 hover:text-ink">
              {t('View all')} <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
            </Link>
          </div>
          {loading ? (
            <div className="mt-4 space-y-3">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-11 rounded" />)}</div>
          ) : auditRows.length === 0 ? (
            <p className="mt-4 text-sm text-ink/55">{t('No activity yet.')}</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {auditRows.map((row) => {
                const Icon = AUDIT_ICONS[row.action] ?? ScrollText
                return (
                  <li key={row.id} className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface text-ink">
                      <Icon className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{auditLabel(row.action, t)}</p>
                      <p className="truncate text-xs text-ink/55">
                        {row.entity_id ? `${row.entity} · ${String(row.entity_id).slice(0, 8)}` : row.entity}
                      </p>
                    </div>
                    <time className="shrink-0 text-xs font-medium text-ink/55" dateTime={row.created_at}>{timeAgo(row.created_at, lang)}</time>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="card p-[clamp(16px,2vw,24px)] lg:col-span-7">
          <h2 className="text-base font-bold text-ink">{t('Needs attention')}</h2>
          <div className="mt-4 grid gap-5 sm:grid-cols-3">
            <AttentionList title={t('Oldest still reported')} rows={data?.needsAttention.oldest ?? []} lang={lang} t={t} overdue={false} />
            <AttentionList title={t('Open more than 7 days')} rows={data?.needsAttention.overdue ?? []} lang={lang} t={t} overdue />
            <AttentionList title={t('Most verifications')} rows={data?.needsAttention.mostVerified ?? []} lang={lang} t={t} overdue={false} showVerifications />
          </div>
          {data?.cannotFixReasons?.length ? (
            <div className="mt-5 border-t border-ink/10 pt-4">
              <h3 className="text-sm font-bold text-ink">{t('Top cannot-fix reasons')}</h3>
              <ul className="mt-2 space-y-1 text-sm text-ink/75">
                {data.cannotFixReasons.slice(0, 5).map((row) => (
                  <li key={row.reason} className="flex items-center justify-between gap-3">
                    <span className="truncate">{row.reason}</span>
                    <span className="font-semibold text-ink">{formatNumber(row.count, lang)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  )
}

const tooltipStyle = {
  borderRadius: '10px',
  borderColor: 'rgba(11,74,111,0.12)',
  fontSize: '12px',
  boxShadow: '0 8px 24px rgba(11,74,111,0.12)',
}

/** Friendly copy for an audit action code; unknown codes pass through. */
function auditLabel(action, t) {
  switch (action) {
    case 'report.export':
      return t('Report export')
    case 'report.note':
      return t('Internal note added')
    case 'report.confidential_change':
      return t('Confidential flag changed')
    case 'report.delete':
      return t('Report deleted')
    default:
      return action
  }
}

function Metric({ label, value }) {
  return (
    <div className="card card-hover p-[clamp(16px,2vw,24px)]">
      <p className="text-xs font-semibold uppercase tracking-wider text-ink/55">{label}</p>
      <p className="mt-2 text-2xl font-bold tracking-tight text-ink">{value}</p>
    </div>
  )
}

function AttentionList({ title, rows, lang, t, overdue = false, showVerifications = false }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-bold text-ink">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-ink/50">{t('No data in this range.')}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li key={row.id}>
              <Link href={`/admin/reports/${row.id}`} className="block rounded-lg border border-ink/10 bg-white p-2.5 hover:bg-surface/50">
                <span className="line-clamp-1 text-sm font-semibold text-ink">{row.title}</span>
                <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink/55">
                  <StatusBadge status={row.status} />
                  {overdue ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 font-semibold text-accent">
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" /> {t('Overdue')}
                    </span>
                  ) : null}
                  <span>{formatDate(row.createdAt, lang)}</span>
                  {showVerifications ? <span>· {formatNumber(row.verifications, lang)}</span> : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
