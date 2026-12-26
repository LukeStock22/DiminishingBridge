import { Worker } from 'node:worker_threads'

// One worker at a time keeps post-game analysis off the game server's event loop.
export class AccountAnalysis {
  constructor(store) {
    this.store = store
    this.pending = new Set()
    this.queue = []
    this.running = false
  }

  async initialize(pool = this.store.pool) {
    await pool.query(`CREATE TABLE IF NOT EXISTS bridge_game_analysis (
      game_id uuid NOT NULL, player_id text NOT NULL, version integer NOT NULL,
      result jsonb NOT NULL, PRIMARY KEY (game_id, player_id, version)
    )`)
  }

  async summary(userId) {
    const games = await this.store.pool.query(`SELECT p.game_id, p.seat, a.result
      FROM bridge_game_players p LEFT JOIN bridge_game_analysis a
        ON a.game_id = p.game_id AND a.player_id = p.player_id AND a.version = 1
      WHERE p.player_id = $1`, [userId])
    const totals = { call: 0, play: 0, callGames: 0, playGames: 0 }
    let complete = 0
    for (const row of games.rows) {
      if (!row.result) {
        this.schedule(row.game_id, userId, row.seat)
        continue
      }
      complete++
      for (const key of ['call', 'play']) {
        if (!row.result[key]?.count) continue
        totals[key] += Math.max(0, 100 - row.result[key].loss * 100)
        totals[key + 'Games']++
      }
    }
    return { games: games.rowCount, analyzed: complete,
      bidding: totals.callGames ? totals.call / totals.callGames : null,
      cardPlay: totals.playGames ? totals.play / totals.playGames : null }
  }

  schedule(gameId, userId, seat) {
    const key = `${gameId}:${userId}`
    if (this.pending.has(key)) return
    this.pending.add(key)
    this.queue.push({ gameId, userId, seat, key })
    void this.drain()
  }

  async drain() {
    if (this.running) return
    this.running = true
    while (this.queue.length) {
      const job = this.queue.shift()
      try {
        const existing = await this.store.pool.query(`SELECT 1 FROM bridge_game_analysis
          WHERE game_id = $1 AND player_id = $2 AND version = 1`, [job.gameId, job.userId])
        if (existing.rowCount) continue
        const saved = await this.store.loadArchive(job.gameId, job.userId)
        if (!saved || saved.seat !== job.seat) continue
        const result = await new Promise((resolve, reject) => {
          const worker = new Worker(new URL('./account-analysis-worker.js', import.meta.url), {
            workerData: { history: saved.room.game.history.slice(0, saved.room.gameOwnerCutoffs?.[job.seat] ?? undefined), seat: job.seat },
          })
          worker.once('message', resolve)
          worker.once('error', reject)
          worker.once('exit', () => reject(Error('Analysis stopped.')))
        })
        await this.store.pool.query(`INSERT INTO bridge_game_analysis (game_id, player_id, version, result)
          VALUES ($1, $2, 1, $3) ON CONFLICT (game_id, player_id, version) DO NOTHING`,
        [job.gameId, job.userId, result])
      } catch {
        console.error('Saved game analysis could not be completed.')
      } finally {
        this.pending.delete(job.key)
      }
    }
    this.running = false
  }
}
