import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { WebSocket } from 'ws'
import { DeckImages } from '../deck-images.js'
import { deckChoice, deckPreview, setDeckKeys } from '../public/quick-start.js'
import { backFile, deck, file, tableDecks, useArt, useFourColors } from '../public/rules.js'

const faces = deck.map((c) => file(c).slice(7).replace(/\.\w+$/, ''))
const names = [...faces, 'navy', 'red']
const disney = [...faces.map((name) => 'disney-' + name), 'disney']

test('a picture link stops working after two days and cannot be made up', async () => {
  let now = 20000 * 86400000
  const images = new DeckImages({ deckImages: async () => new Map(names.map((name) => [name, Buffer.from(name)])) }, 'secret', () => now)
  const key = images.key('navy')
  assert.equal(String(await images.image(key, 'AS')), 'AS')
  assert.equal(await images.image(key, 'constructor'), undefined)
  const [expires, signature] = key.split('.')
  for (const bad of ['', expires, expires + '.', `${Number(expires) + 1}.${signature}`, `${expires}.${signature.slice(1)}x`])
    assert.equal(await images.image(bad, 'AS'), undefined)
  now += 2 * 86400000
  assert.equal(await images.image(key, 'AS'), undefined)
})

test('an incomplete deck, a broken database or a missing secret hides the choice', async () => {
  const full = new Map(names.map((name) => [name, Buffer.from(name)]))
  const some = new Map([...full].slice(1))
  assert.deepEqual(await new DeckImages({ deckImages: async () => full }, 's').ready(), ['navy', 'red'])
  assert.deepEqual(await new DeckImages({ deckImages: async () => new Map([...full, ...disney.map((name) => [name, Buffer.from(name)])]) }, 's').ready(), ['navy', 'red', 'disney'])
  assert.deepEqual(await new DeckImages({ deckImages: async () => some }, 's').ready(), [])
  assert.deepEqual(await new DeckImages({ deckImages: async () => { throw Error() } }, 's').ready(), [])
  assert.deepEqual(await new DeckImages({ deckImages: async () => full }, undefined).ready(), [])
  assert.deepEqual(await new DeckImages(undefined, 's').ready(), [])
})

test('cards and backs use the table deck only while it is set', () => {
  useArt({ key: 'k', id: 'red' })
  assert.deepEqual([file(0), file(51), backFile()], ['/deck/k/2D.webp', '/deck/k/AS.webp', '/deck/k/red.webp'])
  useArt()
  useArt({ key: 'k', id: 'disney' })
  assert.deepEqual([file(51), backFile()], ['/deck/k/disney-AS.webp', '/deck/k/disney.webp'])
  useArt()
  assert.deepEqual([file(51), backFile()], ['/cards/AS.svg', '/back.svg'])
  assert.match(deckChoice({ id: 'red' }, ['navy', 'red']), /value="red" selected/)
})

test('every extra deck has a readable picture for each card and a back', () => {
  for (const id of Object.keys(tableDecks))
    for (const four of [false, true]) {
      useArt({ id })
      useFourColors(four)
      const paths = [...deck.map((c) => file(c)), backFile()]
      useFourColors(false)
      useArt()
      assert.equal(new Set(paths).size, 53)
      for (const path of paths) assert.match(readFileSync('public' + path, 'latin1'), path.endsWith('.webp') ? /^RIFF[^]{4}WEBP/ : /^<svg [^]*<\/svg>\n$/, path)
    }
  assert.doesNotMatch(deckChoice({ id: 'deco' }), /Family/)
  assert.match(deckChoice(undefined, ['navy', 'red']), /Family travel, navy back/)
})

test('every deck has a preview, and the family deck gets one once its link arrives', () => {
  for (const id of ['', ...Object.keys(tableDecks)]) assert.equal(deckPreview(id).match(/<img/g).length, 5, id)
  setDeckKeys()
  assert.equal(deckPreview('navy'), '')
  setDeckKeys({ navy: 'k' })
  assert.match(deckPreview('navy'), /deck\/k\/navy\.webp/)
  setDeckKeys()
})

test('only the creator can choose the family deck, and only its players get the pictures', { timeout: 60000 }, async (t) => {
  const service = createServer((req, res) => {
    const email = /session_token=([^;]+)/.exec(req.headers.cookie)?.[1]
    const user = email && { id: email, name: 'Player', email, emailVerified: true }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(user ? { user, session: { id: email, userId: email, token: email, expiresAt: new Date(Date.now() + 3600000) } } : null))
  }).listen(0, '127.0.0.1')
  await once(service, 'listening')
  const db = await PGlite.create()
  await db.exec('CREATE TABLE bridge_deck_images (name text PRIMARY KEY, image bytea NOT NULL)')
  for (const name of [...names, ...disney]) await db.query('INSERT INTO bridge_deck_images VALUES ($1, $2)', [name, Buffer.from(name)])
  const postgres = new PGLiteSocketServer({ db, host: '127.0.0.1', port: 0 })
  await postgres.start()
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '0', HOST: '127.0.0.1',
    DATABASE_URL: `postgresql://postgres@${postgres.getServerConn()}/postgres?sslmode=disable`,
    NEON_AUTH_BASE_URL: 'http://127.0.0.1:' + service.address().port, NEON_AUTH_COOKIE_SECRET: 'test-secret-that-is-long-enough-to-use',
    APP_ORIGIN: 'http://127.0.0.1', CREATOR_EMAIL: 'creator@example.org' } })
  const sockets = []
  t.after(async () => { for (const ws of sockets) ws.terminate(); server.kill('SIGKILL'); service.close(); await postgres.stop(); await db.close() })
  const [startup] = await once(server.stdout, 'data')
  const host = '127.0.0.1:' + startup.toString().trim().split(' ').at(-1)
  async function connect(message, email) {
    const ws = new WebSocket('ws://' + host, email ? { headers: { cookie: '__Secure-neon-auth.session_token=' + email } } : {})
    sockets.push(ws)
    const client = { ws, states: [] }
    ws.on('message', (raw) => { const next = JSON.parse(raw); if (next.error) client.error = next.error; else client.state = next })
    client.until = async (check) => { while (!check(client)) await once(ws, 'message') }
    client.send = (type, value) => ws.send(JSON.stringify({ type, value, version: client.state.version }))
    await once(ws, 'open')
    ws.send(JSON.stringify(message))
    await client.until((c) => c.state)
    return client
  }
  const get = async (path) => { const r = await fetch('http://' + host + path); return { status: r.status, cache: r.headers.get('cache-control'), body: await r.text() } }

  const other = await connect({ type: 'create', name: 'Other' }, 'friend@example.org')
  assert.deepEqual(other.state.ownDecks, [])
  other.send('deck', 'navy')
  await other.until((c) => c.error)
  assert.equal(other.state.deck, undefined)
  const ask = async (email) => fetch(`http://${host}/api/deck-key`, { headers: email ? { cookie: '__Secure-neon-auth.session_token=' + email } : {} })
  assert.deepEqual([(await ask()).status, (await ask('friend@example.org')).status], [404, 404])
  const own = await (await ask('creator@example.org')).json()
  assert.equal((await get(`/deck/${own.keys.navy}/AS.webp`)).body, 'AS')
  assert.equal((await get(`/deck/${own.keys.disney}/disney-AS.webp`)).body, 'disney-AS')
  // A link to one private deck does not open the other.
  for (const path of [`${own.keys.disney}/AS`, `${own.keys.navy}/disney-AS`, `${own.keys.disney}/navy`]) assert.equal((await get(`/deck/${path}.webp`)).status, 404)
  // Any host can choose the other decks, but only in the lobby and only for their own table.
  other.send('deck', 'midnight')
  await other.until((c) => c.state.deck)
  assert.deepEqual(other.state.deck, { id: 'midnight' })
  assert.match((await get('/cards/midnight/back.svg')).body, /^<svg/)
  assert.equal((await get('/cards/midnight/../../server.js')).status, 404)
  const quick = await connect({ type: 'practice', name: 'Quick', deck: 'large' })
  assert.deepEqual(quick.state.deck, { id: 'large' })
  const refused = await connect({ type: 'practice', name: 'Quick', deck: 'navy' })
  assert.equal(refused.state.deck, undefined)
  const plain = await connect({ type: 'practice', name: 'Quick', deck: ['deco'] })
  assert.equal(plain.state.deck, undefined)
  const mine = await connect({ type: 'practice', name: 'Luke', deck: 'navy' }, 'creator@example.org')
  assert.equal(mine.state.deck.id, 'navy')
  for (const [email, id] of [['creator@example.org', 'disney'], ['friend@example.org', undefined]])
    assert.equal((await connect({ type: 'practice', name: 'Player', deck: 'disney' }, email)).state.deck?.id, id)

  const creator = await connect({ type: 'create', name: 'Luke' }, 'creator@example.org')
  assert.deepEqual(creator.state.ownDecks, ['navy', 'red', 'disney'])
  creator.send('deck', 'constructor')
  await creator.until((c) => c.error)
  creator.send('deck', 'red')
  await creator.until((c) => c.state.deck)
  const guest = await connect({ type: 'join', code: creator.state.code, name: 'Guest' })
  assert.deepEqual(guest.state.ownDecks, [])
  assert.equal(guest.state.deck.id, 'red')
  const { key } = guest.state.deck
  const card = await get(`/deck/${key}/10H.webp`)
  assert.deepEqual([card.status, card.body], [200, '10H'])
  assert.match(card.cache, /^private/)
  assert.equal((await get(`/deck/${key}/red.webp`)).body, 'red')
  for (const path of ['/deck/x.y/10H.webp', '/deck/10H.webp', `/deck/${key}/nope.webp`, '/deck-images.js']) assert.equal((await get(path)).status, 404)

  await creator.until((c) => c.state.players.length === 2)
  creator.send('start')
  await guest.until((c) => c.state.view)
  assert.equal(guest.state.deck.id, 'red')
  creator.send('deck', null)
  creator.error = undefined
  await creator.until((c) => c.error)

  // A lobby handed to someone else loses the deck.
  const lobby = await connect({ type: 'create', name: 'Luke' }, 'creator@example.org')
  lobby.send('deck', 'navy')
  await lobby.until((c) => c.state.deck)
  const next = await connect({ type: 'join', code: lobby.state.code, name: 'Next' })
  lobby.ws.close()
  await next.until((c) => c.state.host)
  assert.equal(next.state.deck, undefined)
  next.send('deck', 'deco')
  await next.until((c) => c.state.deck)
  assert.equal(next.state.deck.id, 'deco')
})
