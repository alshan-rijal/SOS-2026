'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { AlertCircle, ChevronLeft, ChevronRight, Plus, Search, SearchX } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import {
  ADMIN_BLOCKED_MESSAGE,
  CATEGORIES,
  PAGE_SIZE,
  SEVERITY_ORDER,
  SORT_OPTIONS,
  STATUS_CONFIG,
  categoryLabel,
  fetchMyVerifiedIds,
  fetchReports,
  normalizeReport,
  reportErrorMessage,
  setVerification,
  severityLabel,
  statusLabel,
} from '@/lib/reports'
import { usePermissions } from '@/lib/permissions'
import ReportCard, { ReportCardSkeleton } from '@/components/ReportCard'
import EmptyState from '@/components/EmptyState'
import Breadcrumbs from '@/components/Breadcrumbs'
import { useLanguage } from '@/components/LanguageContext'

const ItahariMap = dynamic(() => import('@/components/ItahariMap'), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse rounded-2xl bg-ink/8" />,
})

function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

const selectClass =
  'h-11 rounded-xl border border-border bg-white px-3 text-sm text-ink transition-colors hover:border-ink/25 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30'

export default function ReportsBrowser() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const supabase = createClient()
  const { t, lang } = useLanguage()
  const { isAdmin } = usePermissions()

  // Filters live in component state but are mirrored to the URL so a filtered
  // view can be linked and bookmarked. Initial values come from the URL.
  const [search, setSearch] = useState(searchParams.get('q') ?? '')
  const [category, setCategory] = useState(searchParams.get('category') ?? 'All')
  const [status, setStatus] = useState(searchParams.get('status') ?? 'all')
  const [severity, setSeverity] = useState(searchParams.get('severity') ?? 'all')
  const [sort, setSort] = useState(searchParams.get('sort') ?? 'newest')
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1)

  const [reports, setReports] = useState([])
  const [total, setTotal] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [verifyingId, setVerifyingId] = useState(null)

  const debouncedSearch = useDebounced(search)
  const requestRef = useRef(0)

  // Mirror the current filters into the URL.
  useEffect(() => {
    const params = new URLSearchParams()
    if (debouncedSearch) params.set('q', debouncedSearch)
    if (category !== 'All') params.set('category', category)
    if (status !== 'all') params.set('status', status)
    if (severity !== 'all') params.set('severity', severity)
    if (sort !== 'newest') params.set('sort', sort)
    if (page > 1) params.set('page', String(page))
    const query = params.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }, [debouncedSearch, category, status, severity, sort, page, pathname, router])

  useEffect(() => {
    const requestId = requestRef.current + 1
    requestRef.current = requestId

    async function load() {
      try {
        const { rows, count } = await fetchReports(supabase, {
          search: debouncedSearch,
          category,
          status,
          severity,
          sort,
          page,
        })
        if (requestRef.current !== requestId) return
        const verifiedIds = await fetchMyVerifiedIds(supabase)
        if (requestRef.current !== requestId) return
        setReports(rows.map((row) => normalizeReport(row, verifiedIds)))
        setTotal(count)
        setError('')
      } catch (err) {
        if (requestRef.current !== requestId) return
        setReports([])
        setTotal(0)
        setError(reportErrorMessage(err, 'reports list'))
      } finally {
        if (requestRef.current === requestId) setIsLoading(false)
      }
    }

    load()
  }, [supabase, debouncedSearch, category, status, severity, sort, page])

  const hasFilters =
    Boolean(search) || category !== 'All' || status !== 'all' || severity !== 'all'

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const rangeEnd = Math.min(page * PAGE_SIZE, total)

  function clearFilters() {
    setIsLoading(true)
    setSearch('')
    setCategory('All')
    setStatus('all')
    setSeverity('all')
    setSort('newest')
    setPage(1)
  }

  function changeFilter(setter, value) {
    setIsLoading(true)
    setter(value)
    setPage(1)
  }

  function goToPage(nextPage) {
    setIsLoading(true)
    setPage(nextPage)
  }

  async function handleVerify(report) {
    if (isAdmin) {
      setError(t(ADMIN_BLOCKED_MESSAGE))
      return
    }
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      router.push('/login')
      return
    }

    const verified = !report.verifiedByMe
    setVerifyingId(report.id)
    setReports((previous) =>
      previous.map((item) =>
        item.id === report.id
          ? {
              ...item,
              verifiedByMe: verified,
              verifications: item.verifications + (verified ? 1 : -1),
            }
          : item
      )
    )

    try {
      await setVerification(supabase, report.id, user.id, verified)
    } catch (err) {
      setReports((previous) =>
        previous.map((item) =>
          item.id === report.id
            ? {
                ...item,
                verifiedByMe: !verified,
                verifications: item.verifications + (verified ? -1 : 1),
              }
            : item
        )
      )
      setError(reportErrorMessage(err, 'reports list'))
    } finally {
      setVerifyingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Breadcrumbs items={[{ label: t('Dashboard'), href: '/dashboard' }, { label: t('Reports') }]} />

        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">{t('Reports')}</h1>
            <p className="mt-2 text-sm text-muted">
              {t('Browse and filter every reported problem. Reports are public.')}
            </p>
          </div>
          {!isAdmin ? (
            <Link
              href="/reports/new"
              className="btn btn-cta shrink-0 px-4"
            >
              <Plus className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />
              {t('Report an issue')}
            </Link>
          ) : null}
        </div>
      </div>

      <div className="card p-[clamp(16px,2vw,24px)]">
        <div className="grid gap-3 sm:grid-cols-2 min-[1100px]:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))]">
          <div className="relative sm:col-span-2 min-[1100px]:col-span-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              strokeWidth={2}
              aria-hidden="true"
            />
            <label className="sr-only" htmlFor="report-search">
              {t('Search reports')}
            </label>
            <input
              id="report-search"
              type="search"
              value={search}
              onChange={(event) => changeFilter(setSearch, event.target.value)}
              placeholder={t('Search title, description or location')}
              className={`${selectClass} w-full pl-9`}
            />
          </div>

          <div>
            <label className="sr-only" htmlFor="filter-category">
              {t('Category')}
            </label>
            <select
              id="filter-category"
              value={category}
              onChange={(event) => changeFilter(setCategory, event.target.value)}
              className={`${selectClass} w-full`}
            >
              <option value="All">{t('All categories')}</option>
              {CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {categoryLabel(item, lang)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="sr-only" htmlFor="filter-status">
              {t('Status')}
            </label>
            <select
              id="filter-status"
              value={status}
              onChange={(event) => changeFilter(setStatus, event.target.value)}
              className={`${selectClass} w-full`}
            >
              <option value="all">{t('All statuses')}</option>
              {Object.keys(STATUS_CONFIG).map((key) => (
                <option key={key} value={key}>
                  {statusLabel(key, lang)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="sr-only" htmlFor="filter-severity">
              {t('Severity')}
            </label>
            <select
              id="filter-severity"
              value={severity}
              onChange={(event) => changeFilter(setSeverity, event.target.value)}
              className={`${selectClass} w-full`}
            >
              <option value="all">{t('All severities')}</option>
              {SEVERITY_ORDER.map((key) => (
                <option key={key} value={key}>
                  {severityLabel(key, lang)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="sr-only" htmlFor="filter-sort">
              {t('Sort')}
            </label>
            <select
              id="filter-sort"
              value={sort}
              onChange={(event) => changeFilter(setSort, event.target.value)}
              className={`${selectClass} w-full`}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.label)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasFilters ? (
          <button
            type="button"
            onClick={clearFilters}
            className="mt-3 text-xs font-semibold text-ink transition-colors hover:underline"
          >
            {t('Clear all filters')}
          </button>
        ) : null}
      </div>

      {error ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-pending/50 bg-pending/10 p-4 text-sm text-ink">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={2.2} aria-hidden="true" />
          {t(error)}
        </div>
      ) : null}

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <ReportCardSkeleton key={index} />
          ))}
        </div>
      ) : reports.length === 0 && !error ? (
        <EmptyState
          icon={hasFilters ? SearchX : Search}
          title={hasFilters ? t('No reports match these filters') : t('No reports yet')}
          description={
            hasFilters
              ? t('Try a different search term or clear the filters to see everything.')
              : t('Nothing has been reported yet. Be the first to flag a problem.')
          }
          action={
            hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="btn btn-outline px-4"
              >
                {t('Clear filters')}
              </button>
            ) : isAdmin ? null : (
              <Link
                href="/reports/new"
                className="btn btn-cta px-4"
              >
                <Plus className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />
                {t('Report an issue')}
              </Link>
            )
          }
        />
      ) : (
        <div className="grid items-start gap-6 min-[1100px]:grid-cols-12">
          <div className="space-y-4 min-[1100px]:col-span-7">
            <p className="text-xs text-muted">
              {t(
                total === 1
                  ? 'Showing {from}–{to} of {n} report'
                  : 'Showing {from}–{to} of {n} reports',
                { from: rangeStart, to: rangeEnd, n: total }
              )}
            </p>

            <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr))]">
              {reports.map((report) => (
                <ReportCard
                  key={report.id}
                  report={report}
                  onVerify={handleVerify}
                  isVerifying={verifyingId === report.id}
                  verifyDisabledReason={isAdmin ? t("Admins can't verify") : null}
                />
              ))}
            </div>

            {totalPages > 1 ? (
              <nav className="flex items-center justify-center gap-2 pt-2" aria-label={t('Pagination')}>
                <button
                  type="button"
                  onClick={() => goToPage(Math.max(1, page - 1))}
                  disabled={page <= 1}
                  className="btn btn-outline gap-1.5 px-3"
                >
                  <ChevronLeft className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                  {t('Previous')}
                </button>

                <span className="px-2 text-sm text-muted">
                  {t('Page {page} of {total}', { page, total: totalPages })}
                </span>

                <button
                  type="button"
                  onClick={() => goToPage(Math.min(totalPages, page + 1))}
                  disabled={page >= totalPages}
                  className="btn btn-outline gap-1.5 px-3"
                >
                  {t('Next')}
                  <ChevronRight className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                </button>
              </nav>
            ) : null}
          </div>

          {/* The filtered reports on a sticky mini map (40%), so a short list
              never leaves a large empty area. */}
          <div className="min-[1100px]:col-span-5">
            <div className="card min-[1100px]:sticky min-[1100px]:top-20 p-[clamp(16px,2vw,24px)]">
              <div className="map-frame-mini">
                <ItahariMap
                  reports={reports}
                  zones={[]}
                  showZones={false}
                  zoom={13}
                  fitToReports
                  className="h-full"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
