import { Worker } from 'node:worker_threads'

// `gate` opens when a player needs the scores. Until then the worker takes half the time and
// waits while `hold` is set, so preparing a day never slows a live game.
function simulateHands(hands, { gate, hold, onHand }) {
  return new Promise((resolve, reject) => {
    const analysis = []
    const worker = new Worker(new URL('./daily-authority.js', import.meta.url), {
      workerData: { dailyAnalysis: hands, gate, hold },
    })
    worker.on('message', (entry) => {
      analysis.push(entry)
      onHand(analysis.length)
      if (analysis.length === hands.length) resolve(analysis)
    })
    worker.once('error', reject)
    worker.once('exit', () => reject(Error('Daily analysis stopped.')))
  })
}

export const nextDay = (day) => new Date(Date.parse(day + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10)

// Everyone plays identical deals, so each day is simulated once and shared.
export class DailyAnalysis {
  constructor({ store, simulate = simulateHands, hold }) {
    this.store = store
    this.simulate = simulate
    this.hold = hold
    this.jobs = new Map()
  }

  // `job.done` counts the hands scored so far.
  job(day, hands, urgent) {
    let job = this.jobs.get(day)
    if (!job) {
      job = { done: 0, gate: new Int32Array(new SharedArrayBuffer(4)) }
      job.promise = this.run(job, day, hands)
      this.jobs.set(day, job)
      job.promise.catch(() => this.jobs.delete(day))
      for (const old of this.jobs.keys()) if (old < day && nextDay(old) < day) this.jobs.delete(old)
    }
    if (urgent && !Atomics.load(job.gate, 0)) {
      Atomics.store(job.gate, 0, 1)
      Atomics.notify(job.gate, 0)
    }
    return job
  }

  async run(job, day, hands) {
    const saved = await this.store.loadDailyAnalysis(day)
    const analysis = saved ?? await this.store.saveDailyAnalysis(day, await this.simulate(hands, {
      gate: job.gate, hold: this.hold, onHand: (done) => { job.done = done },
    }))
    job.done = hands.length
    return analysis
  }

  // Score today, then deal and score tomorrow, before anyone is waiting.
  async prepare(day) {
    if (this.prepared === day) return
    this.prepared = day
    try {
      await this.job(day, await this.store.dailyDeals(day)).promise
      const next = nextDay(day)
      await this.job(next, await this.store.dealAhead(next)).promise
    } catch {
      if (this.prepared === day) this.prepared = null
    }
  }
}
