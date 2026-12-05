'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertCircle, CircleCheck, Eye, EyeOff } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import TextField from '@/components/Field'
import OAuthButtons from '@/components/OAuthButtons'
import { useLanguage } from '@/components/LanguageContext'
import { useToast } from '@/components/Toast'
import { revealFirstError } from '@/lib/formFeedback'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function RegisterForm() {
  const { t } = useLanguage()
  const router = useRouter()
  const supabase = createClient()
  const toast = useToast()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  function validate() {
    const nextErrors = {}
    if (!fullName.trim()) nextErrors.fullName = 'Please enter your full name.'
    else if (fullName.trim().length < 2) nextErrors.fullName = 'Name must be at least 2 characters.'

    if (!email.trim()) nextErrors.email = 'Please enter your email address.'
    else if (!emailPattern.test(email.trim())) nextErrors.email = 'Please enter a valid email address.'

    if (!password) nextErrors.password = 'Please create a password.'
    else if (password.length < 8) nextErrors.password = 'Password must be at least 8 characters.'
    else if (!/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
      nextErrors.password = 'Include at least one number and one symbol.'
    }

    setErrors(nextErrors)
    return nextErrors
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setServerError('')
    setSuccessMessage('')
    const nextErrors = validate()
    if (Object.keys(nextErrors).length > 0) {
      revealFirstError(nextErrors, ['fullName', 'email', 'password'])
      const first = Object.values(nextErrors).find(Boolean)
      if (first) toast.error(t(first))
      return
    }

    setIsLoading(true)
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: fullName.trim() } },
    })
    setIsLoading(false)

    if (error) {
      setServerError(error.message)
      toast.error(t(error.message))
      return
    }

    // When email confirmation is enabled, signUp returns a user but no session.
    if (data?.user && !data?.session) {
      setSuccessMessage('Account created. Check your email to confirm your address, then sign in.')
      return
    }

    router.push('/dashboard')
    router.refresh()
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">{t('Create your account')}</h1>
        <p className="mt-1 text-sm text-muted">
          {t('An account lets you report problems and verify reports near you.')}
        </p>
      </div>

      {serverError ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-pending/50 bg-pending/10 p-3.5 text-sm text-ink">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={2.2} aria-hidden="true" />
          {t(serverError)}
        </div>
      ) : null}

      {successMessage ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-border bg-ink/5 p-3.5 text-sm text-ink">
          <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={2.2} aria-hidden="true" />
          {t(successMessage)}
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
          id="fullName"
          label={t('Full name')}
          autoComplete="name"
          value={fullName}
          onChange={(event) => {
            setFullName(event.target.value)
            if (errors.fullName) setErrors((previous) => ({ ...previous, fullName: '' }))
          }}
          placeholder={t('Your name')}
          error={t(errors.fullName)}
        />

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
          <label htmlFor="password" className="mb-1.5 block text-sm font-semibold text-ink">
            {t('Password')}
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value)
                if (errors.password) setErrors((previous) => ({ ...previous, password: '' }))
              }}
              placeholder={t('At least 8 characters')}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'password-error' : 'password-hint'}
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
            <p id="password-error" className="mt-1.5 flex items-center gap-1.5 text-xs text-ink">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
              {t(errors.password)}
            </p>
          ) : (
            <p id="password-hint" className="mt-1.5 text-xs text-muted">
              {t('At least 8 characters, with a number and a symbol.')}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="btn btn-cta w-full px-4"
        >
          {isLoading ? <span className="btn-spinner" aria-hidden="true" /> : null}
          {isLoading ? t('Creating account…') : t('Create account')}
        </button>
      </form>

      <p className="text-center text-sm text-muted">
        {t('Already have an account?')}{' '}
        <Link href="/login" className="link-underline font-semibold text-ink">
          {t('Sign in')}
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
