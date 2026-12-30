// Daily totals of how Hard's searches went. No players, cards or tables are recorded.
const columns = ['searches', 'limited', 'within2', 'within4', 'trials', 'target', 'ms', 'waited']

// How many times faster the server would need to be to finish this search in the same time.
export const speedup = ({ trials, target }) => (trials ? target / trials : 1)

export class SearchStats {
  constructor(pool, limit, bidLimit = limit) {
    this.pool = pool
    this.limit = limit
    this.bidLimit = bidLimit
    this.rows = new Map()
  }

  async initialize(pool = this.pool) {
    await pool?.query(`CREATE TABLE IF NOT EXISTS bridge_hard_searches (
      day date NOT NULL, phase text NOT NULL, size integer NOT NULL, players integer NOT NULL, limit_ms integer NOT NULL,
      ${columns.map((name) => name + ' double precision NOT NULL DEFAULT 0').join(', ')},
      PRIMARY KEY (day, phase, size, players, limit_ms)
    )`)
  }

  add(view, search, now = new Date()) {
    // A single legal card needs no search.
    if (!search?.target) return
    const limit = search.limit ?? (view.phase === 'call' ? this.bidLimit : this.limit)
    const key = [now.toISOString().slice(0, 10), view.phase, view.size, view.active.length, limit]
    const id = key.join()
    if (!this.rows.has(id)) this.rows.set(id, { key, ...Object.fromEntries(columns.map((name) => [name, 0])) })
    const row = this.rows.get(id)
    const need = speedup(search)
    row.searches++
    row.limited += Number(need > 1)
    row.within2 += Number(need > 1 && need <= 2)
    row.within4 += Number(need > 1 && need <= 4)
    for (const name of ['trials', 'target', 'ms', 'waited']) row[name] += search[name]
  }

  // Totals go out in batches, so a move never waits for the database.
  async flush() {
    if (!this.pool) return
    for (const [id, row] of [...this.rows]) {
      this.rows.delete(id)
      try {
        await this.pool.query(`INSERT INTO bridge_hard_searches AS s
          (day, phase, size, players, limit_ms, ${columns.join(', ')})
          VALUES (${Array.from({ length: 5 + columns.length }, (_, i) => '$' + (i + 1)).join(', ')})
          ON CONFLICT (day, phase, size, players, limit_ms) DO UPDATE SET
          ${columns.map((name) => `${name} = s.${name} + EXCLUDED.${name}`).join(', ')}`,
        [...row.key, ...columns.map((name) => row[name])])
      } catch (error) {
        const newer = this.rows.get(id)
        if (newer) for (const name of columns) newer[name] += row[name]
        else this.rows.set(id, row)
        throw error
      }
    }
  }

  async summary() {
    await this.flush()
    const rows = this.pool
      ? (await this.pool.query(`SELECT day::text, phase, size, players, limit_ms, ${columns.join(', ')}
          FROM bridge_hard_searches ORDER BY day DESC, phase, size DESC, players`)).rows
      : [...this.rows.values()].map(({ key: [day, phase, size, players, limit_ms], ...totals }) =>
        ({ day, phase, size, players, limit_ms, ...totals }))
    const total = Object.fromEntries(columns.map((name) => [name, rows.reduce((sum, row) => sum + Number(row[name]), 0)]))
    return { limit: this.limit, bidLimit: this.bidLimit, total, rows }
  }
}
