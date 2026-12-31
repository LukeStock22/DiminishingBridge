import { gunzip } from 'node:zlib'
import { promisify } from 'node:util'
import { orderOf, twoWay } from './public/rules.js'

const unzip = promisify(gunzip)
export const recordLimit = 5
export const careerMinimum = 5

// One player's line in a finished game. It is clean only when the server saw live
// analysis off for that seat in every round. Rounds saved without that fact are
// unknown, so they never count.
export function gameRecord({ players, game, gameOwnerCutoffs }, seat) {
  const rounds = game.results.filter((round) => round.active.includes(seat))
  const own = (round, key) => round[key]?.[round.active.indexOf(seat)]
  // A CPU finished the game for a replaced player.
  const fair = rounds.length > 0 && !Number.isInteger(gameOwnerCutoffs?.[seat]) && rounds.every((round) => own(round, 'assisted') === false)
  return {
    // Collaborative games have their own section. Hidden trump and Extra animations keep a game out there too.
    team: Boolean(game.team && !game.secret && game.results.every((round) => round.assisted?.every((helped) => !helped))),
    // So do hidden trump games.
    hidden: Boolean(game.secret && !game.team && fair),
    seatName: players[seat].name,
    players: players.length,
    cpus: players.filter((player) => player.level).length,
    points: game.scores[seat],
    exact: rounds.filter((round) => own(round, 'calls') === own(round, 'won')).length,
    rounds: rounds.length,
    twoWay: twoWay(orderOf(game.sizes)),
    // Hidden trump and collaborative are different games, so they never join the main records.
    clean: !game.secret && !game.team && fair,
  }
}

const boards = {
  points: { value: 'r.points', bySize: true },
  calls: { value: 'r.exact', bySize: true },
  // Rounding first lets scores that look equal share a rank.
  bidding: { value: `round(${accuracy('call')}, 1)::float8` },
  cardPlay: { value: `round(${accuracy('play')}, 1)::float8` },
}
// Same formula as the game review.
function accuracy(phase) {
  return `CASE WHEN (a.result->'${phase}'->>'count')::int > 0
    THEN 100 - (a.result->'${phase}'->>'loss')::numeric * 100 END`
}
// Every counted game. Both the single-game and career lists read from here, so a new
// filter only has to be added once.
const from = (kind) => `bridge_game_records r
  LEFT JOIN bridge_player_names n ON n.player_id = r.player_id
  LEFT JOIN bridge_player_profiles u ON u.player_id = r.player_id
  LEFT JOIN bridge_game_analysis a ON a.game_id = r.game_id AND a.player_id = r.player_id AND a.version = 1
  WHERE r.${kind} AND (r.cpus = 0 OR $1::boolean)`
const counted = from('clean')

// A player needs enough games in each measure. An average also needs that many scored games.
export function careerBoards(players, viewer) {
  function board(value, games = (player) => player.games) {
    const lines = players.filter((player) => games(player) >= careerMinimum).map((player) =>
      ({ name: player.name, value: value(player), games: games(player), you: player.player_id === viewer }))
      .sort((a, b) => b.value - a.value || b.games - a.games || a.name.localeCompare(b.name))
    return lines.map((line) => ({ rank: 1 + lines.filter((other) => other.value > line.value).length, ...line })).slice(0, recordLimit)
  }
  const tenth = (number) => Math.round(number * 10) / 10
  return {
    minimum: careerMinimum,
    games: players.find((player) => player.player_id === viewer)?.games ?? 0,
    points: board((player) => player.points),
    calls: board((player) => tenth(100 * player.exact / player.rounds)),
    bidding: board((player) => tenth(player.bidding), (player) => player.bidding_games),
    cardPlay: board((player) => tenth(player.card_play), (player) => player.card_play_games),
  }
}

export class RecordBook {
  constructor(store, analysis) {
    this.pool = store.pool
    this.analysis = analysis
    this.names = new Map()
  }

  async initialize(pool = this.pool) {
    await pool.query(`CREATE TABLE IF NOT EXISTS bridge_game_records (
      game_id uuid NOT NULL REFERENCES bridge_game_archives(game_id), player_id text NOT NULL,
      seat integer NOT NULL, seat_name text NOT NULL, players integer NOT NULL, cpus integer NOT NULL,
      points integer NOT NULL, exact integer NOT NULL, rounds integer NOT NULL, clean boolean NOT NULL,
      finished_at timestamptz NOT NULL, PRIMARY KEY (game_id, player_id)
    )`)
    // Every game before round orders existed went one way.
    await pool.query('ALTER TABLE bridge_game_records ADD COLUMN IF NOT EXISTS two_way boolean NOT NULL DEFAULT false')
    await pool.query('ALTER TABLE bridge_game_records ADD COLUMN IF NOT EXISTS team boolean NOT NULL DEFAULT false')
    // Empty means the game was saved before this section existed, so its archive is read once more.
    // Hidden trump came out at this time, so no earlier game can be one.
    await pool.query('ALTER TABLE bridge_game_records ADD COLUMN IF NOT EXISTS hidden boolean')
    await pool.query("UPDATE bridge_game_records SET hidden = false WHERE hidden IS NULL AND finished_at < '2026-12-31T20:00:00Z'")
  }

  async remember(playerId, name) {
    if (this.names.get(playerId) === name) return
    await this.pool.query(`INSERT INTO bridge_player_names (player_id, name) VALUES ($1, $2)
      ON CONFLICT (player_id) DO UPDATE SET name = EXCLUDED.name`, [playerId, name])
    this.names.set(playerId, name)
  }

  // Archives never change, so each one is read once and can be caught up at any time.
  sync() {
    this.syncing ??= this.readArchives().finally(() => { this.syncing = null })
    return this.syncing
  }

  async readArchives() {
    for (;;) {
      const { rows } = await this.pool.query(`SELECT a.game_id, a.snapshot, a.finished_at FROM bridge_game_archives a
        WHERE EXISTS (SELECT 1 FROM bridge_game_players p WHERE p.game_id = a.game_id AND NOT EXISTS (
          SELECT 1 FROM bridge_game_records r WHERE r.game_id = p.game_id AND r.player_id = p.player_id AND r.hidden IS NOT NULL))
        ORDER BY a.finished_at LIMIT 10`)
      for (const row of rows) {
        const saved = JSON.parse(await unzip(row.snapshot))
        const owners = await this.pool.query('SELECT player_id, seat FROM bridge_game_players WHERE game_id = $1', [row.game_id])
        for (const { player_id, seat } of owners.rows) {
          const record = gameRecord(saved, seat)
          await this.pool.query(`INSERT INTO bridge_game_records
            (game_id, player_id, seat, seat_name, players, cpus, points, exact, rounds, clean, finished_at, two_way, team, hidden)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
            ON CONFLICT (game_id, player_id) DO UPDATE SET hidden = EXCLUDED.hidden`,
          [row.game_id, player_id, seat, record.seatName, record.players, record.cpus, record.points,
            record.exact, record.rounds, record.clean, row.finished_at, record.twoWay, record.team, record.hidden])
        }
      }
      if (rows.length < 10) return
    }
  }

  // Only clean games are ever shown, so only they are worth analyzing.
  finished(room) {
    for (const [seat, playerId] of (room.gameOwners ?? []).entries()) {
      if (playerId && gameRecord(room, seat).clean) this.analysis.schedule(room.gameId, playerId, seat)
    }
  }

  // The account page averages every clean game, with or without CPUs.
  async account(playerId) {
    await this.sync()
    const { rows } = await this.pool.query(`SELECT r.game_id, r.seat, r.clean, a.result FROM bridge_game_records r
      LEFT JOIN bridge_game_analysis a ON a.game_id = r.game_id AND a.player_id = r.player_id AND a.version = 1
      WHERE r.player_id = $1`, [playerId])
    const counted = rows.filter((row) => row.clean)
    for (const row of counted) if (!row.result) this.analysis.schedule(row.game_id, playerId, row.seat)
    const average = (phase) => {
      const scores = counted.map((row) => row.result?.[phase]).filter((group) => group?.count)
        .map((group) => 100 - group.loss * 100)
      return scores.length ? scores.reduce((total, score) => total + score, 0) / scores.length : null
    }
    return { games: rows.length, counted: counted.length, analyzed: counted.filter((row) => row.result).length,
      bidding: average('call'), cardPlay: average('play') }
  }

  // A collaborative table shares its score, so each game is one line with everyone's name.
  // Guests without an account are only counted.
  async together(viewer) {
    const names = `FROM bridge_game_records r LEFT JOIN bridge_player_names n ON n.player_id = r.player_id
      LEFT JOIN bridge_player_profiles u ON u.player_id = r.player_id WHERE r.team`
    const games = await this.pool.query(`SELECT * FROM (
        SELECT *, rank() OVER (PARTITION BY two_way, players ORDER BY value DESC)::int AS rank,
          row_number() OVER (PARTITION BY two_way, players ORDER BY value DESC, finished, game_id)::int AS position
        FROM (SELECT r.game_id, r.two_way, r.players, max(r.points) AS value, max(r.rounds) AS rounds, max(r.finished_at) AS finished,
            array_agg(coalesce(u.username, n.name, r.seat_name) ORDER BY r.seat) AS names, bool_or(r.player_id = $1) AS you
          ${names} GROUP BY r.game_id, r.two_way, r.players) games
      ) ranked WHERE position <= $2 ORDER BY position`, [viewer, recordLimit])
    const careers = await this.pool.query(`SELECT r.player_id, max(coalesce(u.username, n.name, r.seat_name)) AS name, count(*)::int AS games,
        sum(r.points)::int AS made, sum(r.rounds)::int AS rounds ${names} GROUP BY r.player_id`)
    const { minimum, games: played, calls } = careerBoards(careers.rows.map((row) => ({ ...row, exact: row.made })), viewer)
    const board = (twoWay) => Object.groupBy(games.rows.filter((row) => row.two_way === twoWay).map(({ rank, names, value, rounds, players, finished, you }) =>
      ({ rank, names, guests: players - names.length, value, rounds, players, finished, you })), (row) => row.players)
    return { oneWay: board(false), twoWay: board(true), career: { minimum, games: played, made: calls } }
  }

  // The best single games of one kind. One way and two way games have different numbers of
  // rounds, so their boards are separate.
  async best({ value, bySize }, source, viewer, includeCpus) {
    const group = 'PARTITION BY two_way' + (bySize ? ', players' : '')
    const { rows } = await this.pool.query(`SELECT * FROM (
        SELECT *, rank() OVER (${group} ORDER BY value DESC)::int AS rank,
          row_number() OVER (${group} ORDER BY value DESC, finished_at, game_id, player_id)::int AS position
        FROM (SELECT r.game_id, r.player_id, r.players, r.two_way, r.rounds, r.finished_at, ${value} AS value,
            coalesce(u.username, n.name, r.seat_name) AS name, r.player_id = $2 AS you
          FROM ${source}) games
        WHERE value IS NOT NULL
      ) ranked WHERE position <= $3 ORDER BY players, position`, [includeCpus, viewer, recordLimit])
    // Account ids stay on the server.
    const board = (twoWay) => {
      const lines = rows.filter((row) => row.two_way === twoWay).map(({ rank, name, value, rounds, players, finished_at, you }) =>
        ({ rank, name, value, rounds, players, finished: finished_at, you }))
      return bySize ? Object.groupBy(lines, (line) => line.players)
        : lines.sort((a, b) => a.rank - b.rank || new Date(a.finished) - new Date(b.finished))
    }
    return { oneWay: board(false), twoWay: board(true) }
  }

  // Hidden trump has no accuracy here: the review grades moves as if the player knew the suit.
  async hiddenTrump(viewer, includeCpus) {
    const source = from('hidden')
    const points = await this.best(boards.points, source, viewer, includeCpus)
    const calls = await this.best(boards.calls, source, viewer, includeCpus)
    const { rows } = await this.pool.query(`SELECT r.player_id, max(coalesce(u.username, n.name, r.seat_name)) AS name, count(*)::int AS games,
        sum(r.points)::int AS points, sum(r.exact)::int AS exact, sum(r.rounds)::int AS rounds FROM ${source} GROUP BY r.player_id`, [includeCpus])
    const { minimum, games: played, points: total, calls: rate } = careerBoards(rows, viewer)
    return { oneWay: { points: points.oneWay, calls: calls.oneWay }, twoWay: { points: points.twoWay, calls: calls.twoWay },
      career: { minimum, games: played, points: total, calls: rate } }
  }

  async top(viewer, includeCpus) {
    await this.sync()
    const missing = await this.pool.query(`SELECT r.game_id, r.player_id, r.seat FROM bridge_game_records r
      WHERE r.clean AND (r.cpus = 0 OR $1::boolean) AND NOT EXISTS (SELECT 1 FROM bridge_game_analysis a
        WHERE a.game_id = r.game_id AND a.player_id = r.player_id AND a.version = 1)`, [includeCpus])
    for (const row of missing.rows) this.analysis.schedule(row.game_id, row.player_id, row.seat)
    const result = { pending: missing.rows.length, twoWay: {} }
    for (const [key, measure] of Object.entries(boards)) {
      const { oneWay, twoWay } = await this.best(measure, counted, viewer, includeCpus)
      result[key] = oneWay
      result.twoWay[key] = twoWay
    }
    // One line per player for all table sizes together (size is null) and one for each
    // size. Each of those comes for all games together (two_way is null), one way and two way.
    const careers = await this.pool.query(`SELECT players AS size, two_way, player_id, max(name) AS name, count(*)::int AS games,
        sum(points)::int AS points, sum(exact)::int AS exact, sum(rounds)::int AS rounds,
        avg(bidding)::float8 AS bidding, count(bidding)::int AS bidding_games,
        avg(card_play)::float8 AS card_play, count(card_play)::int AS card_play_games
      FROM (SELECT r.player_id, r.players, r.two_way, r.points, r.exact, r.rounds, coalesce(u.username, n.name, r.seat_name) AS name,
          ${accuracy('call')} AS bidding, ${accuracy('play')} AS card_play FROM ${counted}) games
      GROUP BY GROUPING SETS ((player_id), (player_id, players), (player_id, two_way), (player_id, two_way, players))`, [includeCpus])
    const career = (twoWay) => {
      const { null: total = [], ...bySize } = Object.groupBy(careers.rows.filter((row) => row.two_way === twoWay), (row) => row.size)
      return { ...careerBoards(total, viewer),
        sizes: Object.fromEntries(Object.entries(bySize).map(([size, rows]) => [size, careerBoards(rows, viewer)])) }
    }
    result.hiddenTrump = await this.hiddenTrump(viewer, includeCpus)
    result.together = await this.together(viewer)
    result.career = { ...career(null), oneWay: career(false), twoWay: career(true) }
    return result
  }
}
