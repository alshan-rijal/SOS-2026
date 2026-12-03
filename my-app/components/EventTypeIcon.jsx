'use client'

import { EVENT_ICON_FALLBACK, EVENT_ICON_URL } from '@/lib/mapIcons'

// The event emblems are the custom SVGs in app/business-images/Map-Icons (see
// lib/mapIcons.js). They render as an <img> so every surface — map pin, card,
// chip, form, profile — uses the same artwork, on a transparent background.
function EventIcon({ type, className = '' }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- local static SVG
    <img
      src={EVENT_ICON_URL[type] ?? EVENT_ICON_FALLBACK}
      alt=""
      aria-hidden="true"
      loading="lazy"
      className={className}
    />
  )
}

export const EVENT_TYPES = [
  { key: 'blood_donation', label: 'Blood donation', shortLabel: 'Blood' },
  { key: 'tree_plantation', label: 'Tree plantation', shortLabel: 'Tree' },
  { key: 'flower_plantation', label: 'Flower plantation', shortLabel: 'Flower' },
  { key: 'cleanliness', label: 'Cleanliness drive', shortLabel: 'Clean-up' },
  { key: 'food_donation', label: 'Food donation', shortLabel: 'Food' },
  { key: 'clothes_donation', label: 'Clothes donation', shortLabel: 'Clothes' },
  { key: 'health_camp', label: 'Health camp', shortLabel: 'Health' },
  { key: 'awareness', label: 'Awareness campaign', shortLabel: 'Awareness' },
  { key: 'other', label: 'Other', shortLabel: 'Other' },
].map((type) => ({ ...type, Icon: (props) => <EventIcon type={type.key} {...props} /> }))

const BY_KEY = Object.fromEntries(EVENT_TYPES.map((type) => [type.key, type]))

/** Metadata for a type key, falling back to "Other" for unknown values. */
export function eventTypeMeta(key) {
  return BY_KEY[key] ?? BY_KEY.other
}

/** The emblem for a type key. Convenience for cards, chips and popups. */
export default function EventTypeIcon({ type, className = '' }) {
  return <EventIcon type={type} className={className} />
}
