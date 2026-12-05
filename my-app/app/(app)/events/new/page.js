import { Suspense } from 'react'
import { connection } from 'next/server'
import EventForm from '@/components/EventForm'
import AdminBlockedCard from '@/components/AdminBlockedCard'
import { createClient } from '@/lib/supabase/server'

export const metadata = { title: 'Organise an event' }

// An admin account may not organise an event. Decided on the server, inside the
// Suspense boundary.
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

async function GatedEventForm() {
  // The form reads the current date (a min date on the date input) and builds a
  // Supabase client during render, both of which are clock-dependent. Opt this
  // subtree into request-time rendering so nothing time-based runs at prerender.
  // The <Suspense> fallback still streams in the static shell.
  await connection()
  if (await viewerIsAdmin()) {
    return (
      <AdminBlockedCard message="Admin accounts can't organise events. Use a personal account to organise as a citizen." />
    )
  }
  return <EventForm />
}

function FormFallback() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="h-5 w-52 animate-pulse rounded bg-ink/10" />
      <div className="h-8 w-72 animate-pulse rounded bg-ink/10" />
      <div className="card h-[32rem] w-full animate-pulse" />
    </div>
  )
}

export default function NewEventPage() {
  return (
    <Suspense fallback={<FormFallback />}>
      <GatedEventForm />
    </Suspense>
  )
}
