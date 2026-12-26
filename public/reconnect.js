// The host puts the server to sleep after 15 quiet minutes, which drops every connection.
// Reconnecting at once would wake it, and the database, all day for a forgotten tab.
// So a page left alone for this long waits until someone uses it again.
export const idleAfter = 5 * 60000

export function createReconnect({ connect, now = Date.now, later = setTimeout }) {
  let used = now(), waiting = false, tries = 0
  const idle = () => now() - used >= idleAfter
  return {
    idle,
    // Someone touched the page, or the table is still in play.
    use() {
      used = now()
      if (!waiting) return
      waiting = false
      connect()
    },
    // The server asked an unused page to stop, so wait even if it was touched lately.
    rest() { waiting = true },
    opened() { tries = 0 },
    // Returns whether it is trying again now. Each failure in a row waits longer, because the
    // host refuses to wake for a page that keeps asking.
    closed() {
      waiting = idle()
      if (!waiting) later(connect, Math.min(10000, 1200 * 2 ** tries++))
      return !waiting
    },
  }
}

// One clock for the page, shared by the table connection and the Daily Bid rankings.
let open = () => {}
export const reconnect = createReconnect({ connect: () => open() })
export function watchPage(connect) {
  open = connect
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'])
    addEventListener(type, reconnect.use, { capture: true, passive: true })
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reconnect.use() })
}
