// Which chapters someone has read and which they opened last. Kept in this browser only.
const key = 'bridge.learned'
export function learned(storage = localStorage) {
  try {
    const { read, last } = JSON.parse(storage.getItem(key)) ?? {}
    return { read: Array.isArray(read) ? read : [], last: typeof last === 'string' ? last : undefined }
  } catch {
    return { read: [], last: undefined }
  }
}
export function remember(change, storage = localStorage) {
  const before = learned(storage)
  const next = { read: change.read && !before.read.includes(change.read) ? [...before.read, change.read] : before.read, last: change.last ?? before.last }
  try { storage.setItem(key, JSON.stringify(next)) } catch {}
  return next
}
