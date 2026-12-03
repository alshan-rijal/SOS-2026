import { Suspense } from 'react'
import ReportForm from '@/components/ReportForm'
import AdminBlockedCard from '@/components/AdminBlockedCard'
import { createClient } from '@/lib/supabase/server'

export const metadata = { title: 'Report an issue' }

// An admin account may not file a report. Decided on the server, inside the
// Suspense boundary, so the form is never sent to the browser for an admin.
async function viewerIsAdmin() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return false
    const { data } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
    return data?.role === 'admin'
  } catch {
    return false
  }
}

async function GatedReportForm() {
  if (await viewerIsAdmin()) {
    return (
      <AdminBlockedCard message="Admin accounts can't file reports. Use a personal account to report as a citizen." />
    )
  }
  return <ReportForm />
}

function ReportFallback() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="h-5 w-52 animate-pulse rounded bg-ink/10" />
      <div className="h-8 w-72 animate-pulse rounded bg-ink/10" />
      <div className="card h-[32rem] w-full animate-pulse" />
    </div>
  )
}

export default function NewReportPage() {
  return (
    <Suspense fallback={<ReportFallback />}>
      <GatedReportForm />
    </Suspense>
  )
}
