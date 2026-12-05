import { Suspense } from 'react'
import AdminGate from '@/components/admin/AdminGate'

/**
 * Every admin page renders through this: a Suspense boundary around the
 * server-side role gate, so the route can stream instead of blocking
 * prerender when the gate reads the session.
 */
export default function AdminPage({ children }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-surface">
          <div className="app-container py-6">
            <div className="h-96 w-full animate-pulse rounded-[14px] bg-white" />
          </div>
        </div>
      }
    >
      <AdminGate>{children}</AdminGate>
    </Suspense>
  )
}
