// Supabase-backed event store. The tables come from
// supabase/migrations/<timestamp>_08_events.sql; run that first.
//
// Column names here must match the SQL exactly. Every function returns the same
// shape as lib/events/local.js so the UI never knows which backend is in use.
// The event form's private answers and document paths live on the events row
// (jsonb / text[]), so there is no separate applications table to join.

import { createClient } from '@/lib/supabase/client'

export const backendName = 'supabase'

// The scalar columns every reader may see. Kept in one string so a rename only
// happens in one place.
const EVENT_COLUMNS =
  'id,user_id,type,title,title_ne,description,description_ne,event_date,start_time,end_time,' +
  'address,address_ne,ward,latitude,longitude,radius_m,max_participants,what_to_bring,cover_url,' +
  'organization_name,contact_name,contact_phone,contact_email,answers,document_paths,' +
  'status,status_reason,reviewed_by,reviewed_at,submitted_at,created_at,updated_at'

function client() {
  return createClient()
}

// Supabase event ids are uuids. A malformed id can never match a row, so treat
// it as not-found instead of letting PostgREST reject the query with a 400.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function currentUserId() {
  const { data } = await client().auth.getUser()
  return data?.user?.id ?? null
}

function hhmm(value) {
  return typeof value === 'string' ? value.slice(0, 5) : ''
}

function normalize(row, userId, goingCount = 0, joined = false) {
  return {
    id: row.id,
    organizerId: row.user_id,
    organizerName: row.organization_name || '',
    type: row.type,
    title: row.title,
    description: row.description ?? '',
    // The Nepali twins keep the SQL `_ne` suffix so localizeField() reads the
    // same field name from either backend (see lib/i18n.js).
    title_ne: row.title_ne ?? '',
    description_ne: row.description_ne ?? '',
    address_ne: row.address_ne ?? '',
    eventDate: row.event_date,
    startTime: hhmm(row.start_time),
    endTime: hhmm(row.end_time),
    address: row.address ?? '',
    ward: row.ward ?? '',
    latitude: row.latitude,
    longitude: row.longitude,
    radiusM: row.radius_m ?? 150,
    maxParticipants: row.max_participants,
    whatToBring: row.what_to_bring ?? '',
    coverUrl: row.cover_url || null,
    organizationName: row.organization_name ?? '',
    contactName: row.contact_name ?? '',
    contactPhone: row.contact_phone ?? '',
    contactEmail: row.contact_email ?? '',
    status: row.status,
    reviewNotes: null,
    rejectionReason: row.status_reason ?? null,
    reviewedBy: row.reviewed_by ?? null,
    reviewedAt: row.reviewed_at ?? null,
    submittedAt: row.submitted_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    answers: row.answers ?? {},
    documentPaths: Array.isArray(row.document_paths) ? row.document_paths : [],
    history: [],
    goingCount,
    joined,
    isOrganiser: Boolean(userId && String(row.user_id) === String(userId)),
    sample: false,
  }
}

/** Going counts + whether the current user joined, for a set of event ids. */
async function participationFor(ids, userId) {
  const counts = new Map()
  const joined = new Set()
  if (ids.length === 0) return { counts, joined }

  const { data, error } = await client()
    .from('event_participants')
    .select('event_id,user_id')
    .in('event_id', ids)
  // A missing table or a policy gap should not blank the list; counts fall to 0.
  if (error) return { counts, joined }

  for (const row of data ?? []) {
    counts.set(row.event_id, (counts.get(row.event_id) ?? 0) + 1)
    if (userId && row.user_id === userId) joined.add(row.event_id)
  }
  return { counts, joined }
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export async function listEvents(filters = {}) {
  const { type, when = 'all', search = '' } = filters
  const userId = await currentUserId()
  const supabase = client()

  let query = supabase.from('events').select(EVENT_COLUMNS).eq('status', 'approved')
  if (type) query = query.eq('type', type)
  if (when === 'upcoming') query = query.gte('event_date', new Date().toISOString().slice(0, 10))
  if (when === 'today') query = query.eq('event_date', new Date().toISOString().slice(0, 10))
  if (when === 'past') query = query.lt('event_date', new Date().toISOString().slice(0, 10))
  if (search.trim()) {
    const term = search.replace(/[,()%\\]/g, ' ').trim()
    query = query.or(
      `title.ilike.%${term}%,address.ilike.%${term}%,ward.ilike.%${term}%,` +
        `title_ne.ilike.%${term}%,address_ne.ilike.%${term}%`
    )
  }
  query = query.order('event_date', { ascending: true }).order('start_time', { ascending: true })

  const { data, error } = await query
  if (error) throw error

  const rows = data ?? []
  const { counts, joined } = await participationFor(
    rows.map((row) => row.id),
    userId
  )
  return rows.map((row) => normalize(row, userId, counts.get(row.id) ?? 0, joined.has(row.id)))
}

/** True when the signed-in user's profile role is 'admin'. */
async function isAdminUser(userId) {
  if (!userId) return false
  const { data } = await client().from('profiles').select('role').eq('id', userId).maybeSingle()
  return data?.role === 'admin'
}

/**
 * The one visibility rule, evaluated against RLS-visible rows: approved is
 * public, the organiser sees their own in any status, admins see everything.
 * Returns `{ event, error, notFound }` — `error` is a real failure, `notFound`
 * is a genuine miss or a row this viewer may not see. Ids compare as strings.
 */
export async function getEvent(id) {
  try {
    const userId = await currentUserId()
    if (!UUID_RE.test(id)) return { event: null, error: null, notFound: true, viewerId: userId }
    const { data, error } = await client()
      .from('events')
      .select(EVENT_COLUMNS)
      .eq('id', id)
      .maybeSingle()
    if (error) return { event: null, error, notFound: false, viewerId: userId }
    if (!data) return { event: null, error: null, notFound: true, viewerId: userId }

    const isOrganiser = Boolean(userId && String(data.user_id) === String(userId))
    const reviewMode = !isOrganiser && data.status !== 'approved'
    const isAdmin = reviewMode ? await isAdminUser(userId) : false
    if (reviewMode && !isAdmin) return { event: null, error: null, notFound: true, viewerId: userId }

    const { counts, joined } = await participationFor([id], userId)
    const event = normalize(data, userId, counts.get(id) ?? 0, joined.has(id))
    return { event: { ...event, isAdmin }, error: null, notFound: false, viewerId: userId }
  } catch (err) {
    return { event: null, error: err, notFound: false, viewerId: null }
  }
}

export async function listMyEvents() {
  const userId = await currentUserId()
  if (!userId) return []
  const { data, error } = await client()
    .from('events')
    .select(EVENT_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw error

  const rows = data ?? []
  const { counts, joined } = await participationFor(
    rows.map((row) => row.id),
    userId
  )
  return rows.map((row) => normalize(row, userId, counts.get(row.id) ?? 0, joined.has(row.id)))
}

export async function listParticipants(id) {
  const { data, error } = await client()
    .from('event_participants')
    .select('user_id,created_at,profiles(full_name,avatar_url)')
    .eq('event_id', id)
    .order('created_at', { ascending: true })
  // A missing table or a policy gap should show an empty list, never break the page.
  if (error) return []
  return (data ?? []).map((row) => ({
    userId: row.user_id,
    name: row.profiles?.full_name || 'A neighbour',
    avatarUrl: row.profiles?.avatar_url ?? null,
  }))
}

export async function listNotifications() {
  const userId = await currentUserId()
  if (!userId) return []
  const { data, error } = await client()
    .from('notifications')
    .select('id,type,title,body,link,read_at,created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(30)
  if (error) throw error
  return (data ?? []).map((row) => ({
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body ?? '',
    link: row.link,
    readAt: row.read_at,
    createdAt: row.created_at,
  }))
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

function toRow(data) {
  const row = {}
  if ('type' in data) row.type = data.type
  if ('title' in data) row.title = data.title
  if ('title_ne' in data) row.title_ne = data.title_ne || null
  if ('description' in data) row.description = data.description ?? ''
  if ('description_ne' in data) row.description_ne = data.description_ne || null
  if ('eventDate' in data) row.event_date = data.eventDate
  if ('startTime' in data) row.start_time = data.startTime
  if ('endTime' in data) row.end_time = data.endTime
  if ('address' in data) row.address = data.address ?? ''
  if ('address_ne' in data) row.address_ne = data.address_ne || null
  if ('ward' in data) row.ward = data.ward ?? ''
  if ('latitude' in data) row.latitude = data.latitude
  if ('longitude' in data) row.longitude = data.longitude
  if ('radiusM' in data) row.radius_m = data.radiusM
  if ('maxParticipants' in data) row.max_participants = data.maxParticipants
  if ('whatToBring' in data) row.what_to_bring = data.whatToBring ?? ''
  if ('coverUrl' in data) row.cover_url = data.coverUrl ?? null
  if ('organizationName' in data) row.organization_name = data.organizationName ?? ''
  if ('contactName' in data) row.contact_name = data.contactName ?? ''
  if ('contactPhone' in data) row.contact_phone = data.contactPhone ?? ''
  if ('contactEmail' in data) row.contact_email = data.contactEmail ?? ''
  if ('answers' in data) row.answers = data.answers ?? {}
  if ('documentPaths' in data) row.document_paths = data.documentPaths ?? []
  return row
}

export async function createApplication(data) {
  const supabase = client()
  const userId = await currentUserId()
  if (!userId) throw new Error('Sign in to submit an event.')

  // shortcut: the form's answers and document paths are stored on the events row
  // (jsonb / text[]), so there is no separate applications table. Upgrade path:
  // reintroduce an event_applications table if documents ever need their own RLS.
  const id = crypto.randomUUID()
  const row = {
    id,
    user_id: userId,
    status: 'pending',
    submitted_at: new Date().toISOString(),
    ...toRow(data),
  }
  // .select().single() so a write the database refused (RLS / trigger) is an
  // error here, never a silent success.
  const { data: created, error } = await supabase.from('events').insert(row).select('id').single()
  if (error) throw error
  if (!created) throw new Error('The event could not be saved.')

  return { id }
}

export async function updateApplication(id, data) {
  // .select().single() so an update that changed nothing (RLS) is an error.
  const { data: updated, error } = await client()
    .from('events')
    .update(toRow(data))
    .eq('id', id)
    .select('id')
    .single()
  if (error) throw error
  if (!updated) throw new Error('The event could not be updated.')
  return { id }
}

export async function withdraw(id) {
  const { error } = await client().from('events').update({ status: 'cancelled' }).eq('id', id)
  if (error) throw error
  return { id }
}

export async function cancel(id) {
  const { error } = await client().from('events').update({ status: 'cancelled' }).eq('id', id)
  if (error) throw error
  return { id }
}

/**
 * Approve or reject an event. Admins only (enforced by RLS); the reviewed_by and
 * reviewed_at stamps are written here so the row carries its own audit trail.
 * `decision` is 'approve' or 'reject'; `note` becomes status_reason.
 */
export async function reviewEvent(id, decision, note) {
  const userId = await currentUserId()
  const status = decision === 'approve' ? 'approved' : 'rejected'
  const { data, error } = await client()
    .from('events')
    .update({
      status,
      status_reason: note && note.trim() ? note.trim() : null,
      reviewed_by: userId,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('id,status')
    .single()
  if (error) throw error
  if (!data) throw new Error('The event could not be updated.')
  return { id, status }
}

export async function joinEvent(id) {
  const userId = await currentUserId()
  if (!userId) throw new Error('Sign in to join an event.')
  const { error } = await client().from('event_participants').insert({ event_id: id, user_id: userId })
  if (error) throw error
  return { id }
}

export async function leaveEvent(id) {
  const userId = await currentUserId()
  if (!userId) throw new Error('Sign in to leave an event.')
  const { error } = await client()
    .from('event_participants')
    .delete()
    .eq('event_id', id)
    .eq('user_id', userId)
  if (error) throw error
  return { id }
}

export async function markRead(id) {
  const { error } = await client()
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
  return { id }
}

export async function markAllRead() {
  const userId = await currentUserId()
  if (!userId) return { count: 0 }
  const { error } = await client()
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('read_at', null)
  if (error) throw error
  return { count: 0 }
}
