'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Lock } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLanguage } from '@/components/LanguageContext'
import { useConfirm } from '@/components/ConfirmDialog'

/**
 * Shown instead of a create form when the viewer is an admin. Server pages
 * decide which to render; this is the card. Palette only: surface background,
 * ink text.
 */
export default function AdminBlockedCard({
  message = "Admin accounts can't file reports. Use a personal account to report as a citizen.",
}) {
  const { t } = useLanguage()
  const router = useRouter()
  const confirm = useConfirm()

  async function signOut() {
    await confirm({
      title: t('Sign out'),
      message: t('Are you sure you want to log out?'),
      confirmText: t('Sign out'),
      danger: true,
      onConfirm: async () => {
        await createClient().auth.signOut()
        router.push('/')
        router.refresh()
      },
    })
  }

  return (
    <div className="mx-auto max-w-xl">
      <div className="card bg-surface p-[clamp(16px,2vw,24px)] text-center">
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-ink ring-1 ring-border">
          <Lock className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
        </span>
        <p className="mt-4 text-sm font-medium leading-relaxed text-ink">{t(message)}</p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <Link href="/admin" className="btn btn-primary px-4">
            {t('Go to admin panel')}
          </Link>
          <button type="button" onClick={signOut} className="btn btn-outline px-4">
            {t('Sign out')}
          </button>
        </div>
      </div>
    </div>
  )
}
