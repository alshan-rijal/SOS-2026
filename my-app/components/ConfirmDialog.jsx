'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle } from 'lucide-react'
import { useToast } from '@/components/Toast'
import { useLanguage } from '@/components/LanguageContext'

const ConfirmContext = createContext(null)

/** Resolves `true`/`false`; pass `onConfirm` to keep the dialog open, show a
 *  spinner and surface a failure as an error toast. */
export function useConfirm() {
  const value = useContext(ConfirmContext)
  if (!value) throw new Error('useConfirm must be used within <ConfirmProvider>')
  return value
}

function reducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

function ConfirmOverlay({ request, exiting, loading, onConfirm, onCancel, onExited }) {
  const { t } = useLanguage()
  const overlayRef = useRef(null)
  const boxRef = useRef(null)
  const confirmRef = useRef(null)
  const doneRef = useRef(false)
  const [entered, setEntered] = useState(false)
  const phase = exiting ? 'out' : entered ? 'in' : 'init'

  // Pop from the click point. Measure with transform disabled so the origin is
  // relative to the untransformed box.
  useEffect(() => {
    const box = boxRef.current
    const origin = request.origin
    if (!box || !origin || reducedMotion()) return
    const previous = box.style.transform
    box.style.transform = 'none'
    const rect = box.getBoundingClientRect()
    box.style.transform = previous
    const x = Math.min(Math.max(origin.x - rect.left, 0), rect.width)
    const y = Math.min(Math.max(origin.y - rect.top, 0), rect.height)
    box.style.transformOrigin = `${x}px ${y}px`
  }, [request])

  useEffect(() => {
    const id = requestAnimationFrame(() => setEntered(true))
    return () => cancelAnimationFrame(id)
  }, [])

  // Run the exit, then unmount (transitionend, with a timeout fallback).
  useEffect(() => {
    if (!exiting) return
    const box = boxRef.current
    const done = () => {
      if (doneRef.current) return
      doneRef.current = true
      onExited()
    }
    const onEnd = (event) => {
      if (event.target === box) done()
    }
    box?.addEventListener('transitionend', onEnd)
    const timer = setTimeout(done, 250)
    return () => {
      box?.removeEventListener('transitionend', onEnd)
      clearTimeout(timer)
    }
  }, [exiting, onExited])

  // Lock body scroll for as long as the dialog is mounted.
  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [])

  // Focus the confirm button once on open.
  useEffect(() => {
    confirmRef.current?.focus()
  }, [])

  // Trap Tab, Escape cancels (unless an action is running).
  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        if (!loading) onCancel()
        return
      }
      if (event.key !== 'Tab') return
      const items = [
        ...(boxRef.current?.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        ) ?? []),
      ].filter((el) => !el.disabled)
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [loading, onCancel])

  return createPortal(
    <div
      ref={overlayRef}
      className={`confirm-overlay is-${phase}`}
      onClick={(event) => {
        if (event.target === overlayRef.current && !loading) onCancel()
      }}
    >
      <div
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={request.message ? 'confirm-message' : undefined}
        className="confirm-box"
      >
        {request.danger ? (
          <span className="confirm-badge" aria-hidden="true">
            <AlertTriangle className="h-5 w-5" strokeWidth={2.2} />
          </span>
        ) : null}

        <h2 id="confirm-title" className="text-base font-bold text-ink">
          {request.title || t('Please confirm')}
        </h2>
        {request.message ? (
          <p id="confirm-message" className="mt-1.5 text-sm text-muted">
            {request.message}
          </p>
        ) : null}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="btn btn-outline justify-center px-4"
          >
            {request.cancelText || t('Cancel')}
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={onConfirm}
            disabled={loading}
            aria-busy={loading || undefined}
            className={`btn ${request.danger ? 'btn-danger-soft' : 'btn-primary'} justify-center px-4`}
          >
            {loading ? <span className="btn-spinner" aria-hidden="true" /> : null}
            {request.confirmText || t('Confirm')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

export function ConfirmProvider({ children }) {
  const toast = useToast()
  const { t } = useLanguage()
  const [request, setRequest] = useState(null)
  const [exiting, setExiting] = useState(false)
  const [loading, setLoading] = useState(false)
  const resolverRef = useRef(null)
  const resultRef = useRef(false)
  const focusRef = useRef(null)
  const clickRef = useRef({ x: 0, y: 0 })

  // The most recent click point, so the dialog can grow from the button.
  useEffect(() => {
    function onPointerDown(event) {
      clickRef.current = { x: event.clientX, y: event.clientY }
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [])

  const confirm = useCallback(
    (options = {}) =>
      new Promise((resolve) => {
        focusRef.current = typeof document !== 'undefined' ? document.activeElement : null
        resolverRef.current = resolve
        setLoading(false)
        setExiting(false)
        setRequest({ ...options, origin: clickRef.current })
      }),
    []
  )

  const finish = useCallback((result) => {
    resultRef.current = result
    setExiting(true)
  }, [])

  const handleConfirm = useCallback(async () => {
    if (!request || loading) return
    if (typeof request.onConfirm === 'function') {
      setLoading(true)
      try {
        await request.onConfirm()
        setLoading(false)
        finish(true)
      } catch (err) {
        setLoading(false)
        toast.error(request.errorMessage || err?.message || t('Something went wrong. Please try again.'))
      }
      return
    }
    finish(true)
  }, [request, loading, finish, toast, t])

  const handleCancel = useCallback(() => {
    if (loading) return
    finish(false)
  }, [loading, finish])

  const handleExited = useCallback(() => {
    setRequest(null)
    setExiting(false)
    setLoading(false)
    const resolve = resolverRef.current
    resolverRef.current = null
    resolve?.(resultRef.current)
    const node = focusRef.current
    focusRef.current = null
    if (node && typeof document !== 'undefined' && document.contains(node)) {
      try {
        node.focus({ preventScroll: true })
      } catch {
        node.focus?.()
      }
    }
  }, [])

  const value = useMemo(() => confirm, [confirm])

  return (
    <ConfirmContext value={value}>
      {children}
      {request ? (
        <ConfirmOverlay
          request={request}
          exiting={exiting}
          loading={loading}
          onConfirm={handleConfirm}
          onCancel={handleCancel}
          onExited={handleExited}
        />
      ) : null}
    </ConfirmContext>
  )
}
