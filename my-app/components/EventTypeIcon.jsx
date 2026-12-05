'use client'

// Event type icons are lucide-react only, so every surface — map badge, card,
// chip, form, profile — uses one consistent stroke and the app palette
// (currentColor). The raw `node` beside each component is the same lucide
// geometry, serialised into an inline SVG for the Leaflet divIcon (see
// ItahariMap), where React cannot be rendered directly.
import Droplet, { __iconData as dropletData } from 'lucide-react/icons/droplet'
import TreePine, { __iconData as treePineData } from 'lucide-react/icons/tree-pine'
import Flower, { __iconData as flowerData } from 'lucide-react/icons/flower'
import Sparkles, { __iconData as sparklesData } from 'lucide-react/icons/sparkles'
import Utensils, { __iconData as utensilsData } from 'lucide-react/icons/utensils'
import Shirt, { __iconData as shirtData } from 'lucide-react/icons/shirt'
import HeartPulse, { __iconData as heartPulseData } from 'lucide-react/icons/heart-pulse'
import Megaphone, { __iconData as megaphoneData } from 'lucide-react/icons/megaphone'
import CircleDot, { __iconData as circleDotData } from 'lucide-react/icons/circle-dot'

// shortcut: reads lucide's exported `__iconData`; if a future lucide drops that
// export, fall back to react-dom/server renderToStaticMarkup for the badge SVG.
export const EVENT_TYPES = [
  { key: 'blood_donation', label: 'Blood donation', shortLabel: 'Blood', Icon: Droplet, node: dropletData.node },
  { key: 'tree_plantation', label: 'Tree plantation', shortLabel: 'Tree', Icon: TreePine, node: treePineData.node },
  { key: 'flower_plantation', label: 'Flower plantation', shortLabel: 'Flower', Icon: Flower, node: flowerData.node },
  { key: 'cleanliness', label: 'Cleanliness drive', shortLabel: 'Clean-up', Icon: Sparkles, node: sparklesData.node },
  { key: 'food_donation', label: 'Food donation', shortLabel: 'Food', Icon: Utensils, node: utensilsData.node },
  { key: 'clothes_donation', label: 'Clothes donation', shortLabel: 'Clothes', Icon: Shirt, node: shirtData.node },
  { key: 'health_camp', label: 'Health camp', shortLabel: 'Health', Icon: HeartPulse, node: heartPulseData.node },
  { key: 'awareness', label: 'Awareness campaign', shortLabel: 'Awareness', Icon: Megaphone, node: megaphoneData.node },
  { key: 'other', label: 'Other', shortLabel: 'Other', Icon: CircleDot, node: circleDotData.node },
]

const BY_KEY = Object.fromEntries(EVENT_TYPES.map((type) => [type.key, type]))

/** Metadata for a type key, falling back to "Other" for unknown values. */
export function eventTypeMeta(key) {
  return BY_KEY[key] ?? BY_KEY.other
}

/** The icon for a type key, drawn from a consistent lucide stroke. */
export default function EventTypeIcon({ type, className = '' }) {
  const Icon = eventTypeMeta(type).Icon
  return <Icon className={className} aria-hidden="true" />
}
