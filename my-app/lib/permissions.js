'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { createClient } from '@/lib/supabase/client'

// ---------------------------------------------------------------------------
// Pure rules. The database treats an admin account as staff, not a citizen, so
// an admin may never file, verify, join or organise. A signed-out visitor may
// not either (sign-in is required for all four).
// `user` is { id, role } — the shape usePermissions() returns.
// ---------------------------------------------------------------------------
export function isAdmin(user) {
  return user?.role === 'admin'
}

export function canFileReport(user) {
  return Boolean(user?.id) && !isAdmin(user)
}

export function canVerify(user) {
  return Boolean(user?.id) && !isAdmin(user)
}

export function canJoinEvent(user) {
  return Boolean(user?.id) && !isAdmin(user)
}

export function canOrganiseEvent(user) {
  return Boolean(user?.id) && !isAdmin(user)
}

// ---------------------------------------------------------------------------
// The role is read from profiles once per session and cached here, so the many
// buttons that ask "am I an admin?" cause one request, not one each.
// ---------------------------------------------------------------------------
let snapshotState = { status: 'loading', id: null, role: null }
let inflight = null
const listeners = new Set()

function emit() {
  for (const listener of listeners) listener()
}
function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
function getSnapshot() {
  return snapshotState
}

export function loadPermissions() {
  if (inflight) return inflight
  inflight = (async () => {
    try {
      const supabase = createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        snapshotState = { status: 'ready', id: null, role: null }
        emit()
        return
      }
      const { data } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
      snapshotState = { status: 'ready', id: user.id, role: data?.role ?? null }
      emit()
    } catch {
      snapshotState = { status: 'ready', id: null, role: null }
      emit()
    } finally {
      inflight = null
    }
  })()
  return inflight
}

/** `{ status, isAdmin, canReport, canVerify, canJoin, canOrganise }`. */
export function usePermissions() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  useEffect(() => {
    if (state.status === 'loading') loadPermissions()
  }, [state.status])

  const user = state.status === 'ready' && state.id ? { id: state.id, role: state.role } : null
  return {
    status: state.status,
    isAdmin: isAdmin(user),
    canReport: canFileReport(user),
    canVerify: canVerify(user),
    canJoin: canJoinEvent(user),
    canOrganise: canOrganiseEvent(user),
  }
}
