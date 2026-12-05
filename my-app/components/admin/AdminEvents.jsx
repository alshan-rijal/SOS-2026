'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CalendarDays, Check, LoaderCircle, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { EVENTS_BACKEND, formatEventDate, reviewEvent } from '@/lib/events'
import { logAdminAction } from '@/lib/admin'
import { describeError } from '@/lib/reports'
import { formatDateTime } from '@/lib/format'
import { eventTypeMeta } from '@/components/EventTypeIcon'
import Breadcrumbs from '@/components/Breadcrumbs'
import EmptyState from '@/components/EmptyState'
import ErrorCard from '@/components/admin/ErrorCard'
import Modal from '@/components/admin/Modal'
import { useLanguage } from '@/components/LanguageContext'
import { useConfirm } from '@/components/ConfirmDialog'

/**
 * Events waiting for review. The review state lives on the `events` row itself
 * (status + submitted_at). Approve flips it to 'approved' and reject records a
 * reason as status_reason; both stamp reviewed_by/reviewed_at and write an
 * admin_audit_log entry. With the local backend (or before the events migration)
 * there is nothing server-side to review, so the page says so.
 */
export default function AdminEvents() {
  const { t, lang } = useLanguage()
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])
  const confirm = useConfirm()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [actionError, setActionError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [rejecting, setRejecting] = useState(null)
  const [reason, setReason] = useState('')

  const load = useCallback(async (guard) => {
    setLoading(true)
    setError(null)
    if (EVENTS_BACKEND !== 'supabase') {
      if (!guard?.cancelled) {
        setRows([])
        setLoading(false)
      }
      return
    }
    const { data, error: queryError } = await supabase
      .from('events')
      .select('id,type,title,organization_name,contact_name,event_date,submitted_at')
      .eq('status', 'pending')
      .order('submitted_at', { ascending: true })
      .limit(100)
    if (guard?.cancelled) return
    if (queryError) setError(describeError(queryError, 'admin events review'))
    else setRows(data ?? [])
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    const guard = { cancelled: false }
    Promise.resolve().then(() => load(guard))
    return () => {
      guard.cancelled = true
    }
  }, [load])

  async function decide(row, decision, note) {
    setBusyId(row.id)
    setActionError('')
    try {
      await reviewEvent(row.id, decision, note)
      // The row carries its own review stamps; the audit log records who decided.
      await logAdminAction(supabase, {
        action: decision === 'approve' ? 'event.approve' : 'event.reject',
        entity: 'event',
        entityId: row.id,
        details: { title: row.title, reason: note || null },
      })
      setRejecting(null)
      setReason('')
      await load()
      // Refresh any server-rendered lists so a page that shows events re-reads.
      // shortcut: public lists refetch on navigation; a server action with
      // revalidatePath('/events') would be needed for an already-open tab.
      router.refresh()
    } catch (err) {
      setActionError(describeError(err, `admin event ${decision}`).message)
      throw err
    } finally {
      setBusyId(null)
    }
  }

  async function confirmApprove(row) {
    await confirm({
      title: t('Approve this event?'),
      message: row.title,
      confirmText: t('Approve'),
      onConfirm: () => decide(row, 'approve'),
    })
  }

  function submitReject() {
    if (!rejecting) return
    if (reason.trim().length < 10) {
      setActionError(t('At least 10 characters.'))
      return
    }
    // The reason modal stays open on failure; the error is shown inline.
    decide(rejecting, 'reject', reason).catch(() => {})
  }

  return (
    <div className="space-y-5">
      <Breadcrumbs items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Admin', href: '/admin' }, { label: 'Events Approval Queue' }]} />

      {error ? <ErrorCard message={error.message} detail={error.detail} onRetry={load} /> : null}
      {actionError ? (
        <p className="rounded-xl border border-pending/50 bg-pending/10 p-3 text-sm font-medium text-ink">{actionError}</p>
      ) : null}

      {loading ? (
        <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-20 rounded-[14px]" />)}</div>
      ) : error ? null : rows.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title={EVENTS_BACKEND === 'supabase' ? t('No events waiting for review') : t('Events are not set up yet.')}
          description={t('Applications waiting for review appear here.')}
        />
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => {
            const meta = eventTypeMeta(row.type)
            const busy = busyId === row.id
            return (
              <li key={row.id} className="card card-hover row-hover flex flex-wrap items-center gap-3 p-[clamp(16px,2vw,24px)]">
                <meta.Icon className="h-8 w-8 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <Link href={`/events/${row.id}`} className="link-underline font-semibold text-ink">
                    {row.title || row.id}
                  </Link>
                  <p className="mt-0.5 text-xs text-muted">
                    {t(meta.label)} · {row.organization_name || row.contact_name || '—'}
                    {row.event_date ? ` · ${formatEventDate(row.event_date, lang)}` : ''}
                    {row.submitted_at ? ` · ${formatDateTime(row.submitted_at, lang)}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Link href={`/events/${row.id}`} className="btn btn-outline px-3.5">
                    {t('Review')}
                  </Link>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => confirmApprove(row)}
                    className="btn btn-primary px-3.5 disabled:opacity-50"
                  >
                    {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />}
                    {t('Approve')}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => { setActionError(''); setRejecting(row); setReason('') }}
                    className="btn btn-cta px-3.5 disabled:opacity-50"
                  >
                    <X className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />
                    {t('Reject')}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <Modal
        open={Boolean(rejecting)}
        title={rejecting ? `${t('Reject event')}: ${rejecting.title}` : ''}
        onClose={() => { setRejecting(null); setReason(''); setActionError('') }}
        footer={
          <>
            <button type="button" onClick={() => { setRejecting(null); setReason('') }} className="btn btn-outline px-4">
              {t('Cancel')}
            </button>
            <button type="button" onClick={submitReject} disabled={busyId === rejecting?.id} className="btn btn-cta px-4 disabled:opacity-50">
              {busyId === rejecting?.id ? <span className="btn-spinner" aria-hidden="true" /> : null}
              {t('Reject event')}
            </button>
          </>
        }
      >
        <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
          {t('Reason for rejection')}
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            aria-describedby="reject-hint"
            className="rounded-xl border border-border bg-white px-3 py-2 text-sm font-normal text-ink focus:border-accent focus:outline-none"
          />
          <span id="reject-hint" className="text-xs font-normal text-muted">{t('At least 10 characters.')}</span>
        </label>
      </Modal>
    </div>
  )
}
