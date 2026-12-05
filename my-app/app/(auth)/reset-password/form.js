'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertCircle, CircleCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import TextField from '@/components/Field'
import { useLanguage } from '@/components/LanguageContext'

export default function ResetPasswordForm() {
  const { t } = useLanguage()
  const supabase = createClient()

  // 'checking' until we know whether the recovery link produced a session.
  const [sessionState, setSessionState] = useState('checking')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isDone, setIsDone] = useState(false)

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSessionState(data.session ? 'ready' : 'invalid')
    })
    return () => {
      active = false
    }
  }, [supabase])

  async function handleSubmit(event) {
    event.preventDefault()
    setServerError('')

    const nextErrors = {}
    if (!password) nextErrors.password = 'Please enter a new password.'
    else if (password.length < 8) nextErrors.password = 'Password must be at least 8 characters.'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setIsLoading(true)
    const { error } = await supabase.auth.updateUser({ password })
    setIsLoading(false)

    if (error) {
      setServerError(error.message)
      return
    }
    setIsDone(true)
  }

  if (sessionState === 'checking') {
    return <div className="h-64 animate-pulse rounded-xl bg-ink/5" />
  }

  if (sessionState === 'invalid') {
    return (
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">{t('Reset link expired')}</h1>
        <p className="mt-1.5 text-sm text-muted">
          {t('This password reset link is no longer valid. Request a new one to continue.')}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/forgot-password"
            className="btn btn-cta px-4"
          >
            {t('Request a new link')}
          </Link>
          <Link
            href="/login"
            className="btn btn-outline px-4"
          >
            {t('Back to sign in')}
          </Link>
        </div>
      </div>
    )
  }

  if (isDone) {
    return (
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">{t('Password updated')}</h1>
        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-border bg-ink/5 p-3.5 text-sm text-ink">
          <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={2.2} aria-hidden="true" />
          {t('Your password has been changed. You can now use it to sign in.')}
        </div>
        <Link
          href="/dashboard"
          className="btn btn-cta mt-6 px-4"
        >
          {t('Go to dashboard')}
        </Link>
      </div>
    )
  }

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-ink">{t('Set a new password')}</h1>
      <p className="mt-1.5 text-sm text-muted">
        {t("Choose a new password for your account. You'll stay signed in.")}
      </p>

      {serverError ? (
        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-pending/50 bg-pending/10 p-3.5 text-sm text-ink">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={2.2} aria-hidden="true" />
          {t(serverError)}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        <TextField
          id="password"
          label={t('New password')}
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value)
            if (errors.password) setErrors({})
          }}
          placeholder={t('At least 8 characters')}
          error={t(errors.password)}
        />
        {/* Same minimum length as sign-up, enforced above. */}
        <button
          type="submit"
          disabled={isLoading}
          className="btn btn-cta w-full px-4"
        >
          {isLoading ? t('Updating…') : t('Update password')}
        </button>
      </form>

      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="link-underline font-semibold text-ink">
          {t('Back to sign in')}
        </Link>
      </p>
    </div>
  )
}
