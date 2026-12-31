import { gzipSync, gunzipSync, gunzip } from 'node:zlib'
import { promisify } from 'node:util'
import { Pool } from 'pg'
import { Game } from './game.js'
import { dailyHands } from './public/daily.js'
import { dailyStreak } from './public/daily-history.js'
import { beginDailyHand, submitDailyBid, rankedHands } from './daily-authority.js'

const unzip = promisify(gunzip)

// Sockets, workers, timers and pending searches are rebuilt after a restart.
export function roomSnapshot(room) {
  return {
    format: 1,
    code: room.code,
    players: room.players.map(({ name, level, avatar, analysis, allHands, coach, token, strategy, userId }) =>
      ({ name, level, avatar, analysis, allHands, coach, token, strategy, userId })),
    host: room.players.indexOf(room.host),
    version: room.version,
    updated: room.updated,
    gameId: room.gameId ?? null,
    gameOwners: room.gameOwners ?? null,
    gameOwnerCutoffs: room.gameOwnerCutoffs ?? null,
    game: room.game ? JSON.parse(JSON.stringify(room.game)) : null,
    bidReveal: room.bidReveal ?? null,
    extra: Boolean(room.extra),
    hiddenTrump: Boolean(room.hiddenTrump),
    team: Boolean(room.team),
    order: room.order ?? 'down',
    deck: room.deck ?? null,
  }
}

export function restoreRoom(snapshot) {
  if (snapshot?.format !== 1 || !/^[A-Z2-9]{6}$/.test(snapshot.code) ||
      !Array.isArray(snapshot.players) || snapshot.players.length > 10 ||
      !Number.isInteger(snapshot.host) || snapshot.host < -1 || snapshot.host >= snapshot.players.length)
    throw Error('Invalid saved table.')
  // Tables saved before All Hands was limited to the creator have no value here, so it is off.
  const players = snapshot.players.map((player) => ({
    ...player, ws: null,
    allHands: Boolean(player.allHands),
  }))
  return {
    code: snapshot.code, players, host: players[snapshot.host],
    version: snapshot.version, updated: snapshot.updated, gameId: snapshot.gameId, gameOwners: snapshot.gameOwners,
    gameOwnerCutoffs: snapshot.gameOwnerCutoffs,
    game: snapshot.game ? Game.restore(snapshot.game) : null,
    bidReveal: snapshot.bidReveal && snapshot.bidReveal.endsAt > Date.now() ? snapshot.bidReveal : null,
    extra: Boolean(snapshot.extra),
    // Tables saved while the two modes could still be combined stay collaborative.
    hiddenTrump: Boolean(snapshot.hiddenTrump && !snapshot.team),
    team: Boolean(snapshot.team),
    order: snapshot.order ?? 'down',
    deck: snapshot.deck ?? null,
  }
}

// The free database sleeps when nobody needs it. Checking its tables on the first real
// query, not when the server starts, lets a visit that saves nothing leave it asleep.
export function preparedPool(pool, prepare) {
  let ready
  const prepared = () => (ready ??= prepare(pool).catch((error) => {
    ready = undefined
    throw error
  }))
  return {
    async query(...args) {
      await prepared()
      return pool.query(...args)
    },
    async connect() {
      await prepared()
      return pool.connect()
    },
  }
}

export class GameStore {
  constructor(options, pool) {
    this.pool = pool ?? new Pool(options)
    // The database may close a connection at any time. Without a listener that stops the whole
    // server. The pool replaces the connection, and a query that was using it still fails.
    if (!pool) {
      this.pool.on('error', () => console.warn('A database connection was closed.'))
      this.pool.on('connect', (client) => client.on('error', () => {}))
    }
    this.finals = new Map()
    this.profiles = new Map()
  }

  async initialize(pool = this.pool) {
    await pool.query(`CREATE TABLE IF NOT EXISTS bridge_rooms (
      code text PRIMARY KEY, revision bigint NOT NULL, snapshot bytea NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    )`)
    await pool.query(`CREATE TABLE IF NOT EXISTS bridge_game_archives (
      game_id uuid PRIMARY KEY, room_code text NOT NULL, snapshot bytea NOT NULL,
      finished_at timestamptz NOT NULL DEFAULT now()
    )`)
    await pool.query(`CREATE TABLE IF NOT EXISTS bridge_game_players (
      game_id uuid NOT NULL REFERENCES bridge_game_archives(game_id), player_id text NOT NULL,
      seat integer NOT NULL, PRIMARY KEY (game_id, player_id)
    )`)
    await pool.query(`CREATE TABLE IF NOT EXISTS bridge_room_players (
      room_code text NOT NULL REFERENCES bridge_rooms(code) ON DELETE CASCADE,
      player_id text NOT NULL, PRIMARY KEY (room_code, player_id)
    )`)
    await pool.query(`CREATE TABLE IF NOT EXISTS bridge_daily_attempts (
      player_id text NOT NULL, day text NOT NULL, display_name text NOT NULL,
      state jsonb NOT NULL, result jsonb, score double precision,
      completed_at timestamptz, PRIMARY KEY (player_id, day)
    )`)
    await pool.query(`CREATE TABLE IF NOT EXISTS bridge_daily_deals (
      day text PRIMARY KEY, hands jsonb NOT NULL
    )`)
    await pool.query(`CREATE TABLE IF NOT EXISTS bridge_daily_analysis (
      day text PRIMARY KEY, analysis bytea NOT NULL
    )`)
    await pool.query(`CREATE TABLE IF NOT EXISTS bridge_deck_images (
      name text PRIMARY KEY, image bytea NOT NULL
    )`)
    await pool.query(`CREATE TABLE IF NOT EXISTS bridge_player_names (
      player_id text PRIMARY KEY, name text NOT NULL
    )`)
    await pool.query(`CREATE TABLE IF NOT EXISTS bridge_player_profiles (
      player_id text PRIMARY KEY, username text, icon integer
    )`)
    await pool.query('CREATE UNIQUE INDEX IF NOT EXISTS bridge_usernames ON bridge_player_profiles (lower(username))')
  }

  // The leaderboard name and icon someone chose. Each is null until then. Kept in memory, so
  // asking again does not wake the database.
  async profile(player) {
    let profile = this.profiles.get(player)
    if (!profile) {
      const { rows } = await this.pool.query('SELECT username, icon FROM bridge_player_profiles WHERE player_id = $1', [player])
      profile = this.keepProfile(player, rows[0] ?? { username: null, icon: null })
    }
    return profile
  }

  keepProfile(player, profile) {
    this.profiles.set(player, profile)
    if (this.profiles.size > 5000) this.profiles.delete(this.profiles.keys().next().value)
    return profile
  }

  async saveIcon(player, icon) {
    const { rows } = await this.pool.query(`INSERT INTO bridge_player_profiles (player_id, icon) VALUES ($1, $2)
      ON CONFLICT (player_id) DO UPDATE SET icon = EXCLUDED.icon RETURNING username, icon`, [player, icon])
    return this.keepProfile(player, rows[0])
  }

  // Null goes back to the name from the email. Returns null when someone else goes by this name,
  // whether they chose it or it comes from their email.
  async saveUsername(player, username) {
    if (username) {
      const taken = await this.pool.query('SELECT 1 FROM bridge_player_names WHERE player_id <> $1 AND lower(name) = lower($2)', [player, username])
      if (taken.rows.length) return null
    }
    try {
      const { rows } = await this.pool.query(`INSERT INTO bridge_player_profiles (player_id, username) VALUES ($1, $2)
        ON CONFLICT (player_id) DO UPDATE SET username = EXCLUDED.username RETURNING username, icon`, [player, username])
      return this.keepProfile(player, rows[0])
    } catch (error) {
      if (error.code === '23505') return null
      throw error
    }
  }

  async deckImages() {
    const result = await this.pool.query('SELECT name, image FROM bridge_deck_images')
    return new Map(result.rows.map(({ name, image }) => [name, image]))
  }

  async dailyDeals(day) {
    if (this.deals?.day === day) return this.deals.hands
    const saved = await this.pool.query('SELECT hands FROM bridge_daily_deals WHERE day = $1', [day])
    let hands = saved.rows[0]?.hands
    if (!hands) {
      // Preserve an in-progress challenge from a deployment using date-seeded deals.
      const legacy = await this.pool.query(`SELECT EXISTS (
        SELECT 1 FROM bridge_daily_analysis WHERE day = $1
        UNION ALL SELECT 1 FROM bridge_daily_attempts WHERE day = $1
          AND (state->>'deadline' <> '0' OR jsonb_array_length(state->'bids') > 0)
      ) AS started`, [day])
      const candidate = legacy.rows[0].started ? dailyHands(day) : rankedHands()
      const winner = await this.pool.query(`INSERT INTO bridge_daily_deals (day, hands) VALUES ($1, $2)
        ON CONFLICT (day) DO UPDATE SET hands = bridge_daily_deals.hands RETURNING hands`,
      [day, JSON.stringify(candidate)])
      hands = winner.rows[0].hands
    }
    // Runs played without an account are only kept while they can still be claimed.
    await this.pool.query("DELETE FROM bridge_daily_attempts WHERE player_id LIKE 'guest:%' AND day < $1", [day])
    this.deals = { day, hands }
    return hands
  }

  // Deals a coming day early so it can be scored before anyone plays it.
  async dealAhead(day) {
    const result = await this.pool.query(`INSERT INTO bridge_daily_deals (day, hands) VALUES ($1, $2)
      ON CONFLICT (day) DO UPDATE SET hands = bridge_daily_deals.hands RETURNING hands`,
    [day, JSON.stringify(rankedHands())])
    return result.rows[0].hands
  }

  async loadDailyAnalysis(day) {
    const result = await this.pool.query('SELECT analysis FROM bridge_daily_analysis WHERE day = $1', [day])
    return result.rowCount ? JSON.parse(gunzipSync(result.rows[0].analysis)) : null
  }

  async saveDailyAnalysis(day, analysis) {
    const result = await this.pool.query(`INSERT INTO bridge_daily_analysis (day, analysis) VALUES ($1, $2)
      ON CONFLICT (day) DO UPDATE SET analysis = bridge_daily_analysis.analysis RETURNING analysis`,
    [day, gzipSync(JSON.stringify(analysis))])
    return JSON.parse(gunzipSync(result.rows[0].analysis))
  }

  async exists(code) {
    const result = await this.pool.query('SELECT 1 FROM bridge_rooms WHERE code = $1', [code])
    return result.rowCount > 0
  }

  async load(code) {
    const result = await this.pool.query('SELECT snapshot, revision FROM bridge_rooms WHERE code = $1', [code])
    if (!result.rowCount) return null
    const room = restoreRoom(JSON.parse(gunzipSync(result.rows[0].snapshot)))
    room.persistenceRevision = Number(result.rows[0].revision)
    return room
  }

  async activeRooms(player) {
    const result = await this.pool.query(`SELECT r.code, r.snapshot FROM bridge_rooms r
      JOIN bridge_room_players p ON p.room_code = r.code
      WHERE p.player_id = $1 ORDER BY r.updated_at DESC LIMIT 20`, [player])
    return result.rows.flatMap(({ code, snapshot }) => {
      const saved = JSON.parse(gunzipSync(snapshot))
      const game = saved.game
      if (game?.phase === 'over') return []
      const round = game ? game.results.length + (game.phase === 'round' ? 0 : 1) : null
      return [{ code, players: saved.players.length, round, rounds: game?.rounds ?? null, sizes: game?.sizes, phase: game?.phase ?? 'lobby' }]
    })
  }

  // Every attempt writes the same bytes under the same revision, so trying again is always safe.
  // `waits` are the pauses before each further attempt, in milliseconds.
  async save(room, waits = []) {
    const bytes = gzipSync(JSON.stringify(roomSnapshot(room)))
    const revision = (room.persistenceRevision ?? 0) + 1
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.write(room, bytes, revision, attempt > 0)
      } catch (error) {
        // Someone else saved a newer version of this table. Waiting cannot fix that.
        if (error.stale || attempt >= waits.length) throw error
        console.warn('Could not save a table. Trying again.')
        await new Promise((resolve) => setTimeout(resolve, waits[attempt]))
      }
    }
  }

  async write(room, bytes, revision, again) {
    const client = await this.pool.connect()
    let broken
    try {
      await client.query('BEGIN')
      const written = await client.query(`INSERT INTO bridge_rooms (code, revision, snapshot)
        VALUES ($1, $2, $3) ON CONFLICT (code) DO UPDATE SET
        revision = EXCLUDED.revision, snapshot = EXCLUDED.snapshot, updated_at = now()
        WHERE bridge_rooms.revision < EXCLUDED.revision`, [room.code, revision, bytes])
      if (!written.rowCount) {
        // The connection can drop after the database has saved but before it says so.
        const [row] = again ? (await client.query('SELECT revision, snapshot FROM bridge_rooms WHERE code = $1', [room.code])).rows : []
        if (!row || Number(row.revision) !== revision || !bytes.equals(row.snapshot)) throw Object.assign(Error('Stale table revision.'), { stale: true })
        await client.query('ROLLBACK')
        room.persistenceRevision = revision
        return
      }
      await client.query('DELETE FROM bridge_room_players WHERE room_code = $1', [room.code])
      for (const player of room.players) {
        if (player.userId && !player.level)
          await client.query(`INSERT INTO bridge_room_players (room_code, player_id) VALUES ($1, $2)
            ON CONFLICT (room_code, player_id) DO NOTHING`, [room.code, player.userId])
      }
      if (room.game?.phase === 'over' && room.gameId) {
        await client.query(`INSERT INTO bridge_game_archives (game_id, room_code, snapshot)
          VALUES ($1, $2, $3) ON CONFLICT (game_id) DO NOTHING`, [room.gameId, room.code, bytes])
        for (const [seat, userId] of (room.gameOwners ?? room.players.map((p) => p.userId)).entries()) {
          if (userId)
            await client.query(`INSERT INTO bridge_game_players (game_id, player_id, seat)
              VALUES ($1, $2, $3) ON CONFLICT (game_id, player_id) DO NOTHING`, [room.gameId, userId, seat])
        }
      }
      await client.query('COMMIT')
      room.persistenceRevision = revision
    } catch (error) {
      // A fresh connection for the next attempt.
      if (!error.stale) broken = true
      await client.query('ROLLBACK').catch(() => {})
      throw error
    } finally {
      client.release(broken)
    }
  }

  async dailyAttempt(player, day, name) {
    const state = { day, bids: [], deadline: 0 }
    await this.pool.query(`INSERT INTO bridge_daily_attempts (player_id, day, display_name, state)
      VALUES ($1, $2, $3, $4) ON CONFLICT (player_id, day) DO UPDATE
      SET display_name = EXCLUDED.display_name`, [player, day, name, state])
    const result = await this.pool.query('SELECT state, result FROM bridge_daily_attempts WHERE player_id = $1 AND day = $2', [player, day])
    return result.rows[0]
  }

  // Gives a run played before signing in to the account, unless that account has already begun its own.
  async claimDaily(guest, player, day, name) {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')
      const own = await client.query('SELECT state FROM bridge_daily_attempts WHERE player_id = $1 AND day = $2 FOR UPDATE', [player, day])
      const started = own.rowCount && (own.rows[0].state.deadline || own.rows[0].state.bids.length)
      let claimed = false
      if (!started) {
        const run = await client.query('SELECT 1 FROM bridge_daily_attempts WHERE player_id = $1 AND day = $2 FOR UPDATE', [guest, day])
        if (run.rowCount) {
          // Only an empty row, made by opening Daily Bid, can be in the way here.
          await client.query('DELETE FROM bridge_daily_attempts WHERE player_id = $1 AND day = $2', [player, day])
          await client.query('UPDATE bridge_daily_attempts SET player_id = $1, display_name = $2 WHERE player_id = $3 AND day = $4', [player, name, guest, day])
          claimed = true
        }
      }
      await client.query('COMMIT')
      return claimed
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      throw error
    } finally {
      client.release()
    }
  }

  async peekDaily(player, day) {
    const result = await this.pool.query('SELECT state, result FROM bridge_daily_attempts WHERE player_id = $1 AND day = $2', [player, day])
    return result.rows[0]
  }

  // Scores are percentages here, the same number the player sees.
  async dailyHistory(player, today) {
    const all = await this.pool.query(`SELECT day, score FROM bridge_daily_attempts
      WHERE player_id = $1 AND result IS NOT NULL ORDER BY day DESC`, [player])
    const scores = all.rows.map((row) => row.score / 7)
    const recent = await this.pool.query(`SELECT day, score, rank, players FROM (
        SELECT player_id, day, score, rank() OVER (PARTITION BY day ORDER BY score DESC)::int AS rank,
          count(*) OVER (PARTITION BY day)::int AS players
        FROM bridge_daily_attempts WHERE result IS NOT NULL AND day = ANY($2)
      ) ranked WHERE player_id = $1 ORDER BY day DESC`, [player, all.rows.slice(0, 14).map((row) => row.day)])
    return {
      streak: dailyStreak(all.rows.map((row) => row.day), today),
      played: scores.length,
      average: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0,
      best: Math.max(0, ...scores),
      days: recent.rows.map((row) => ({ ...row, score: row.score / 7 })),
    }
  }

  // How many finished players chose each bid, with timeouts counted separately.
  async dailyBids(day, hands) {
    const result = await this.pool.query(`SELECT state->'bids' AS bids FROM bridge_daily_attempts
      WHERE day = $1 AND result IS NOT NULL`, [day])
    return hands.map(({ size }, i) => {
      const counts = Array(size + 1).fill(0)
      let late = 0
      for (const { bids } of result.rows) {
        if (counts[bids[i]] === undefined) late++
        else counts[bids[i]]++
      }
      return { counts, late }
    })
  }

  // Finished days anyone can practice, with this player's own ranked score.
  async pastDays(today, player) {
    const result = await this.pool.query(`SELECT d.day, a.score FROM bridge_daily_deals d
      LEFT JOIN bridge_daily_attempts a ON a.day = d.day AND a.player_id = $2 AND a.result IS NOT NULL
      WHERE d.day < $1 ORDER BY d.day DESC LIMIT 60`, [today, player ?? ''])
    return result.rows.map(({ day, score }) => ({ day, score: score === null ? null : score / 7 }))
  }

  async pastDeals(day) {
    const result = await this.pool.query('SELECT hands FROM bridge_daily_deals WHERE day = $1', [day])
    return result.rows[0]?.hands
  }

  async listArchives(player) {
    const result = await this.pool.query(`SELECT a.game_id, a.room_code, a.finished_at, p.seat
      FROM bridge_game_archives a JOIN bridge_game_players p ON p.game_id = a.game_id
      WHERE p.player_id = $1 ORDER BY a.finished_at DESC LIMIT 100`, [player])
    const finals = await this.finalScores(result.rows.map((row) => row.game_id))
    return result.rows.map((row) => {
      const scores = finals.get(row.game_id)
      if (scores?.team) return { ...row, ...scores }
      const points = scores?.[row.seat]
      if (!Number.isFinite(points)) return row
      return { ...row, points, players: scores.length, place: 1 + scores.filter((score) => score > points).length }
    })
  }

  // Finished games never change, so each snapshot is opened once per server.
  async finalScores(ids) {
    const found = new Map(ids.filter((id) => this.finals.has(id)).map((id) => [id, this.finals.get(id)]))
    const missing = ids.filter((id) => !found.has(id))
    for (let i = 0; i < missing.length; i += 10) {
      const result = await this.pool.query('SELECT game_id, snapshot FROM bridge_game_archives WHERE game_id = ANY($1::uuid[])',
        [missing.slice(i, i + 10)])
      for (const row of result.rows) {
        const game = JSON.parse(await unzip(row.snapshot)).game
        // A collaborative table shares one score, so nobody has a place.
        const scores = game?.team ? { team: true, made: game.scores[0], rounds: game.rounds, players: game.scores.length } : game?.scores ?? null
        found.set(row.game_id, scores)
        this.finals.set(row.game_id, scores)
        if (this.finals.size > 5000) this.finals.delete(this.finals.keys().next().value)
      }
    }
    return found
  }

  async loadArchive(gameId, player) {
    const result = await this.pool.query(`SELECT a.snapshot, p.seat FROM bridge_game_archives a
      JOIN bridge_game_players p ON p.game_id = a.game_id
      WHERE a.game_id = $1 AND p.player_id = $2`, [gameId, player])
    if (!result.rowCount) return null
    return { room: restoreRoom(JSON.parse(gunzipSync(result.rows[0].snapshot))), seat: result.rows[0].seat }
  }

  async updateDaily(player, day, action) {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')
      const result = await client.query('SELECT state FROM bridge_daily_attempts WHERE player_id = $1 AND day = $2 FOR UPDATE', [player, day])
      if (!result.rowCount) throw Error('Daily challenge not found.')
      const state = result.rows[0].state
      const value = action(state)
      await client.query('UPDATE bridge_daily_attempts SET state = $3 WHERE player_id = $1 AND day = $2', [player, day, state])
      await client.query('COMMIT')
      return { state, value }
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      throw error
    } finally {
      client.release()
    }
  }

  async startDailyHand(player, day, now = Date.now()) {
    await this.dailyDeals(day)
    return this.updateDaily(player, day, (state) => beginDailyHand(state, now))
  }

  async submitDaily(player, day, index, bid, now = Date.now()) {
    const hands = await this.dailyDeals(day)
    return this.updateDaily(player, day, (state) => submitDailyBid(state, index, bid, now, hands))
  }

  async finishDaily(player, day, result) {
    const updated = await this.pool.query(`UPDATE bridge_daily_attempts SET result = $3, score = $4, completed_at = now()
      WHERE player_id = $1 AND day = $2 AND result IS NULL AND jsonb_array_length(state->'bids') = 7`,
    [player, day, result, result.total])
    return updated.rowCount > 0
  }

  // The top 100, plus the viewer's own row when they rank lower. Equal scores share a rank.
  async dailyLeaderboard(day, player) {
    const result = await this.pool.query(`SELECT * FROM (
        SELECT coalesce(u.username, display_name) AS display_name, score, a.player_id = $2 AS you, count(*) OVER ()::int AS players,
          rank() OVER (ORDER BY score DESC)::int AS rank,
          row_number() OVER (ORDER BY score DESC, completed_at ASC)::int AS position
        FROM bridge_daily_attempts a LEFT JOIN bridge_player_profiles u ON u.player_id = a.player_id
        WHERE day = $1 AND result IS NOT NULL
      ) ranked WHERE position <= 100 OR you ORDER BY position`, [day, player ?? null])
    // Days nobody finished have no leaderboard, so stepping skips them.
    const around = await this.pool.query(`SELECT max(day) FILTER (WHERE day < $1) AS previous,
      min(day) FILTER (WHERE day > $1) AS next FROM bridge_daily_attempts WHERE result IS NOT NULL`, [day])
    return {
      previous: around.rows[0].previous,
      next: around.rows[0].next,
      players: result.rows[0]?.players ?? 0,
      rank: result.rows.find((row) => row.you)?.rank ?? null,
      rows: result.rows.map(({ display_name, score, rank, you }) => ({ display_name, score, rank, you: you === true })),
    }
  }

  async close() {
    await this.pool.end()
  }
}
