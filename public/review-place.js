// Remembers where someone was in a game review, so a reload brings them back to it.
const key = 'bridge.review'

// A table can hold several games in a row, so the final scores tell them apart.
export const reviewId = (data, archive) => archive ?? `${data.code}:${data.history?.length}:${data.scores?.join('-')}`

export function savePlace(id, place, storage = sessionStorage) {
  storage.setItem(key, JSON.stringify({ id, ...place }))
}
export function readPlace(id, moves, storage = sessionStorage) {
  try {
    const place = JSON.parse(storage.getItem(key))
    if (place?.id !== id) return null
    const { overall, index, section, open } = place
    if (!open) return { open: false }
    if (overall) return { open: true, overall: true }
    if (!Number.isInteger(index) || index < 0 || index >= moves || !['all', 'call', 'play'].includes(section)) return null
    return { open: true, overall: false, index, section }
  } catch {
    return null
  }
}
