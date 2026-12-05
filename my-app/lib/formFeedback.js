// Small helpers shared by every form and file input for the error-feedback
// pass: format a byte size, validate a picked image, and reveal the first
// invalid field (scroll into view, focus, shake). No design tokens here.

/** 2.4 MB for anything >= 1 MB, otherwise KB/B. Matches the copy the toasts use. */
export function formatBytes(bytes) {
  if (!bytes || bytes < 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/**
 * Validate one picked image.
 * Returns null when fine, otherwise `{ type: 'type' }` or
 * `{ type: 'size', size, max }` for the caller to localize.
 */
export function checkImageFile(file, maxBytes, maxLabel) {
  if (!file) return null
  if (!file.type.startsWith('image/')) return { type: 'type' }
  if (file.size > maxBytes) return { type: 'size', size: formatBytes(file.size), max: maxLabel }
  return null
}

/**
 * Scroll the field into view, focus it and flash a 400ms shake.
 * `id` is the element id, which the forms keep equal to their error key.
 */
export function revealFieldError(id) {
  if (typeof document === 'undefined' || !id) return false
  const el = document.getElementById(id)
  if (!el) return false
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  try {
    el.focus({ preventScroll: true })
  } catch {
    el.focus?.()
  }
  el.classList.add('field-shake')
  setTimeout(() => el.classList.remove('field-shake'), 400)
  return true
}

/**
 * Reveal the first field in `errors` that has a message, in the given `order`
 * (error keys not in `order` are tried last). Falls back to any key that maps
 * to a real element.
 */
export function revealFirstError(errors, order) {
  if (!errors) return false
  const keys = [...(order || []), ...Object.keys(errors).filter((key) => !(order || []).includes(key))]
  for (const key of keys) {
    if (errors[key] && revealFieldError(key)) return true
  }
  return false
}
