'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AlertCircle, Eye, EyeOff } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import TextField from '@/components/Field'
import OAuthButtons from '@/components/OAuthButtons'
import { useLanguage } from '@/components/LanguageContext'
import { useToast } from '@/components/Toast'
import { revealFirstError } from '@/lib/formFeedback'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function LoginForm() {
  const { t } = useLanguage()
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createClient()
  const toast = useToast()

  const callbackError = searchParams.get('error')
    ? 'Authentication failed or the link expired. Please try again.'
    : ''
  const nextPath = searchParams.get('next') || '/dashboard'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState(callbackError)
  const [isLoading, setIsLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  function validate() {
    const nextErrors = {}
    if (!email.trim()) nextErrors.email = 'Please enter your email address.'
    else if (!emailPattern.test(email.trim())) nextErrors.email = 'Please enter a valid email address.'
    if (!password) nextErrors.password = 'Please enter your password.'
    setErrors(nextErrors)
    return nextErrors
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setServerError('')
    const nextErrors = validate()
    if (Object.keys(nextErrors).length > 0) {
      revealFirstError(nextErrors, ['email', 'password'])
      const first = Object.values(nextErrors).find(Boolean)
      if (first) toast.error(t(first))
      return
    }

    setIsLoading(true)
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    setIsLoading(false)

    if (error || !data?.user) {
      const message =
        error?.message === 'Invalid login credentials'
          ? 'Email or password is incorrect.'
          : error?.message || 'Sign in failed. Please try again.'
      setServerError(message)
      toast.error(t(message))
      return
    }

    // Admins land in the admin panel after a normal login; everyone else keeps
    // their original destination. An admin next path must stay inside /admin.
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', data.user.id)
      .maybeSingle()
    const destination =
      profile?.role === 'admin'
        ? nextPath.startsWith('/admin')
          ? nextPath
          : '/admin'
        : nextPath

    router.push(destination)
    router.refresh()
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">{t('Welcome back')}</h1>
        <p className="mt-1 text-sm text-muted">
          {t('Use your account to report problems and verify reports near you.')}
        </p>
      </div>

      {serverError ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-pending/50 bg-pending/10 p-3.5 text-sm text-ink">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={2.2} aria-hidden="true" />
          {t(serverError)}
        </div>
      ) : null}

      <OAuthButtons onError={setServerError} />

      <div className="flex items-center gap-3">
        <span className="h-px flex-1 bg-ink/10" />
        <span className="shrink-0 text-xs text-muted">{t('or continue with email')}</span>
        <span className="h-px flex-1 bg-ink/10" />
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <TextField
          id="email"
          label={t('Email address')}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value)
            if (errors.email) setErrors((previous) => ({ ...previous, email: '' }))
          }}
          placeholder="you@example.com"
          error={t(errors.email)}
        />

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="password" className="block text-sm font-semibold text-ink">
              {t('Password')}
            </label>
            <Link
              href="/forgot-password"
              className="link-underline text-xs font-semibold text-ink"
            >
              {t('Forgot password?')}
            </Link>
          </div>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value)
                if (errors.password) setErrors((previous) => ({ ...previous, password: '' }))
              }}
              placeholder={t('Your password')}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'password-error' : undefined}
              className={`field w-full rounded-lg border bg-white px-3.5 py-2.5 pr-11 text-sm text-ink transition-colors placeholder:text-muted focus:outline-none focus:ring-2 ${
                errors.password
                  ? 'border-danger focus:border-danger focus:ring-danger/30'
                  : 'border-border focus:border-accent focus:ring-accent/30'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? t('Hide password') : t('Show password')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted transition-colors hover:bg-ink/5 hover:text-ink"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              )}
            </button>
          </div>
          {errors.password ? (
            <p
              id="password-error"
              className="mt-1.5 flex items-center gap-1.5 text-xs text-ink"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
              {t(errors.password)}
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="btn btn-cta w-full px-4"
        >
          {isLoading ? <span className="btn-spinner" aria-hidden="true" /> : null}
          {isLoading ? t('Signing in…') : t('Sign in')}
        </button>
      </form>

      <p className="text-center text-sm text-muted">
        {t("Don't have an account?")}{' '}
        <Link href="/register" className="link-underline font-semibold text-ink">
          {t('Create one')}
        </Link>
      </p>

      <p className="text-center text-xs">
        <Link href="/" className="text-muted transition-colors hover:text-ink">
          {t('Back to home')}
        </Link>
      </p>
    </div>
  )
}
