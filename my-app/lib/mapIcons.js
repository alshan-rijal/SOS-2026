// The custom map icons in app/business-images/Map-Icons, one per event type,
// plus a fallback emblem. Next serves each import as a hashed asset URL, so the
// SVG is cached and scaled crisply as an <img>. `url()` tolerates both a plain
// URL string and a static-image object (Next's image loader).
import awarness from '@/app/business-images/Map-Icons/awarness.svg'
import blood from '@/app/business-images/Map-Icons/blood.svg'
import clean from '@/app/business-images/Map-Icons/clean.svg'
import clothes from '@/app/business-images/Map-Icons/clothes.svg'
import flower from '@/app/business-images/Map-Icons/flower.svg'
import food from '@/app/business-images/Map-Icons/food.svg'
import plant from '@/app/business-images/Map-Icons/plant.svg'
import report from '@/app/business-images/Map-Icons/report.svg'
import shelter from '@/app/business-images/Map-Icons/shelter.svg'

const url = (mod) => (typeof mod === 'string' ? mod : mod?.src ?? '')

// Event type -> its emblem. The nine event types match the nine files.
export const EVENT_ICON_URL = {
  awareness: url(awarness),
  blood_donation: url(blood),
  cleanliness: url(clean),
  clothes_donation: url(clothes),
  flower_plantation: url(flower),
  food_donation: url(food),
  tree_plantation: url(plant),
  health_camp: url(shelter),
  other: url(report),
}

// A report has no category emblem; report.svg is the clean fallback for every
// report pin and for any unknown event type.
export const REPORT_ICON_URL = url(report)
export const EVENT_ICON_FALLBACK = url(report)
