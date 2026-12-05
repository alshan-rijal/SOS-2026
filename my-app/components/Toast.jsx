'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, CircleCheck, X } from 'lucide-react'
import { useLanguage } from '@/components/LanguageContext'

const ToastContext = createContext(null)

/** `toast.success(message)` / `toast.error(message)` / `toast.show(message, variant)`. */
export function useToast() {
  const value = useContext(ToastContext)
  if (!value) {
    // Tests and isolated previews render without the provider; a no-op keeps
    // them from throwing while the real app always has one.
    const noop = () => {}
    return { success: noop, error: noop, show: noop }
  }
  return value
}

function ToastItem({ item, onDismiss }) {
  const { t } = useLanguage()
  const [entered, setEntered] = useState(false)

  useEffect(() => {
    const id = requestAnimationFrame(() => setEntered(true))
    return () => cancelAnimationFrame(id)
  }, [])

  const Icon = item.variant === 'error' ? AlertCircle : CircleCheck

  return (
    <div role="status" className={`toast toast-${item.variant}${entered ? ' is-in' : ''}`}>
      <Icon className="toast-icon h-4 w-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />
      <span className="min-w-0 flex-1 break-words text-sm font-medium text-ink">{item.message}</span>
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label={t('Close')}
        className="shrink-0 text-muted transition-colors hover:text-ink"
      >
        <X className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
      </button>
    </div>
  )
}

export function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const idRef = useRef(0)
  const timers = useRef(new Map())

  const dismiss = useCallback((id) => {
    const timer = timers.current.get(id)
    if (timer) {
      clearTimeout(timer)
      timers.current.delete(id)
    }
    setItems((list) => list.filter((item) => item.id !== id))
  }, [])

  const show = useCallback(
    (message, variant = 'success') => {
      if (!message) return undefined
      const id = ++idRef.current
      setItems((list) => [...list, { id, message, variant }])
      timers.current.set(id, setTimeout(() => dismiss(id), 4000))
      return id
    },
    [dismiss]
  )

  useEffect(
    () => () => {
      for (const timer of timers.current.values()) clearTimeout(timer)
      timers.current.clear()
    },
    []
  )

  const toast = useMemo(
    () => ({
      success: (message) => show(message, 'success'),
      error: (message) => show(message, 'error'),
      show: (message, variant) => show(message, variant),
    }),
    [show]
  )

  return (
    <ToastContext value={toast}>
      {children}
      {items.length && typeof document !== 'undefined'
        ? createPortal(
            <div className="toast-region" aria-live="polite" aria-atomic="false">
              {items.map((item) => (
                <ToastItem key={item.id} item={item} onDismiss={dismiss} />
              ))}
            </div>,
            document.body
          )
        : null}
    </ToastContext>
  )
}
