// The host sleeps after 15 quiet minutes and takes up to a minute to wake. A request sent
// meanwhile can wait, fail, or get the host's own page. The host also refuses to wake too often,
// with status 429, and then asking rarely is what helps. So ask again until the site itself
// answers, and use whichever answer comes first. Only for reads, which are safe to repeat.
export const askAgainAfter = 8000
export const giveUpAfter = 150000

const fromSite = (response) =>
  ![429, 502, 504].includes(response.status) && !response.headers.get('content-type')?.includes('text/html')

export function wakeFetch(url, { signal, onWaiting, fetcher = fetch, again = askAgainAfter, limit = giveUpAfter, pause = 2000, refusedPause = 10000, ...options } = {}) {
  return new Promise((resolve, reject) => {
    const pending = new Set()
    let timer, done = false
    function settle(finish, value, answered) {
      if (done) return
      done = true
      clearTimeout(timer)
      clearTimeout(end)
      signal?.removeEventListener('abort', cancel)
      // The answered request keeps going, because its body is still to be read.
      for (const attempt of pending) if (attempt !== answered) attempt.abort()
      finish(value)
    }
    const cancel = () => settle(reject, signal.reason)
    const end = setTimeout(() => settle(reject, Error('The site did not answer.')), limit)
    function ask() {
      // Browsers allow few connections to one site, so let the oldest attempt go.
      if (pending.size > 2) {
        const [oldest] = pending
        pending.delete(oldest)
        oldest.abort()
      }
      const attempt = new AbortController()
      pending.add(attempt)
      timer = setTimeout(retry, again)
      const failed = (response) => {
        pending.delete(attempt)
        if (done || pending.size) return
        clearTimeout(timer)
        timer = setTimeout(retry, response?.status === 429 ? refusedPause : pause)
      }
      fetcher(url, { cache: 'no-store', ...options, signal: attempt.signal })
        .then((response) => fromSite(response) ? settle(resolve, response, attempt) : failed(response), failed)
    }
    function retry() {
      onWaiting?.()
      ask()
    }
    if (signal?.aborted) return cancel()
    signal?.addEventListener('abort', cancel, { once: true })
    ask()
  })
}
