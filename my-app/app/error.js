'use client'

import Link from 'next/link'
import { AlertCircle, RefreshCw } from 'lucide-react'
import Logo from '@/components/Logo'
import { useLanguage } from '@/components/LanguageContext'

export default function GlobalError({ error, reset }) {
  const { t } = useLanguage()
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-surface px-4 py-16 text-center">
      <Logo />
      <span className="mt-10 flex h-12 w-12 items-center justify-center rounded-xl bg-accent/10 text-accent">
        <AlertCircle className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <h1 className="mt-5 text-2xl font-bold tracking-tight text-ink">{t('Something went wrong')}</h1>
      <p className="mt-2 max-w-md text-sm text-ink/60">
        {t('This page could not be loaded. Try again, and if it keeps failing, go back home.')}
      </p>
      {error?.message ? (
        <p className="mt-3 max-w-md break-words rounded-lg bg-ink/5 px-3 py-2 text-xs text-ink/60">
          {error.message}
        </p>
      ) : null}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="btn btn-cta px-4"
        >
          <RefreshCw className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
          {t('Try again')}
        </button>
        <Link
          href="/"
          className="btn btn-outline px-4"
        >
          {t('Back to home')}
        </Link>
      </div>
    </div>
  )
}
