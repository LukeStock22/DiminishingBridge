import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { cp, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

test('sealed bids from every CPU type arrive together', { timeout: 60000 }, async (t) => {
  const server = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1' },
  })
  t.after(() => server.kill())
  const [start] = await once(server.stdout, 'data')
  const ws = new WebSocket('ws://127.0.0.1:' + start.toString().trim().split(' ').at(-1))
  t.after(() => ws.terminate())
  await once(ws, 'open')
  let state
  const snapshots = []
  ws.on('message', (raw) => {
    const message = JSON.parse(raw)
    if (!message.error) {
      state = message
      snapshots.push(message)
    }
  })
  async function send(type, value, fields = {}) {
    const response = once(ws, 'message')
    ws.send(JSON.stringify({ type, value, name: 'Host', version: state?.version, ...fields }))
    await response
  }
  await send('create')
  await send('cpu', 'Hard')
  await send('cpu', 'Easy')
  await send('cpu', 'Medium')
  await send('start')
  assert.equal(state.view.phase, 'call')
  const round = state.view.round
  await send('call', { round, call: 1 })
  while (state.view.phase === 'call') await once(ws, 'message')
  assert.deepEqual(state.view.called, [true, true, true, true])
  assert.ok(state.view.calls.every((call) => Number.isInteger(call)))
  assert.ok(snapshots.some((s) => s.view?.phase === 'call' && s.view.called[0]))
  assert.ok(state.bidReveal)
})

test('faster bids complete during search and God does not block Hard', { timeout: 30000 }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'bridge-bot-scheduling-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await cp(new URL('../public', import.meta.url), join(root, 'public'), { recursive: true })
  await cp(new URL('../server.js', import.meta.url), join(root, 'server.js'))
  await cp(new URL('../game.js', import.meta.url), join(root, 'game.js'))
  await cp(new URL('../cpu-names.js', import.meta.url), join(root, 'cpu-names.js'))
  await cp(new URL('../daily-api.js', import.meta.url), join(root, 'daily-api.js'))
  await cp(new URL('../auth.js', import.meta.url), join(root, 'auth.js'))
  await cp(new URL('../daily-authority.js', import.meta.url), join(root, 'daily-authority.js'))
  await cp(new URL('../daily-analysis.js', import.meta.url), join(root, 'daily-analysis.js'))
  await cp(new URL('../search-stats.js', import.meta.url), join(root, 'search-stats.js'))
  await cp(new URL('../reactions.js', import.meta.url), join(root, 'reactions.js'))
  await cp(new URL('../secret-trump.js', import.meta.url), join(root, 'secret-trump.js'))
  await cp(new URL('../deck-images.js', import.meta.url), join(root, 'deck-images.js'))
  await writeFile(join(root, 'package.json'), '{"type":"module"}')
  await symlink(fileURLToPath(new URL('../node_modules', import.meta.url)), join(root, 'node_modules'))
  const trace = join(root, 'worker.log')
  await writeFile(join(root, 'bot-worker.js'), `
    import { parentPort, workerData } from 'node:worker_threads'
    import { appendFileSync } from 'node:fs'
    parentPort.on('message', ({ id, view, strategy }) => {
      appendFileSync(process.env.BOT_TRACE, view.phase + ':' + (workerData?.god ? 'God' : strategy) + '\\n')
      setTimeout(() => parentPort.postMessage({ id, value: view.phase === 'call' ? view.size : view.hand[0] }), workerData?.god ? 5000 : 1500)
    })
  `)
  const server = spawn(process.execPath, ['server.js'], {
    cwd: root, env: { ...process.env, PORT: '0', HOST: '127.0.0.1', BOT_TRACE: trace },
  })
  t.after(() => server.kill())
  const [start] = await once(server.stdout, 'data')
  const ws = new WebSocket('ws://127.0.0.1:' + start.toString().trim().split(' ').at(-1))
  t.after(() => ws.terminate())
  await once(ws, 'open')
  let state
  ws.on('message', (raw) => {
    const message = JSON.parse(raw)
    if (!message.error) state = message
  })
  async function send(type, value, fields = {}) {
    const response = once(ws, 'message')
    ws.send(JSON.stringify({ type, value, name: 'Host', version: state?.version, ...fields }))
    await response
  }
  await send('create')
  await send('cpu', 'Hard')
  await send('cpu', 'Easy')
  await send('cpu', 'Medium')
  await send('start')
  await send('call', { round: state.view.round, call: 1 })
  while (state.view.phase === 'call') await once(ws, 'message')
  assert.ok(state.view.called.every(Boolean))
  // Hard bids without a search, so nothing went to the worker.
  await assert.rejects(readFile(trace, 'utf8'))

  ws.terminate()
  const host = new WebSocket('ws://127.0.0.1:' + start.toString().trim().split(' ').at(-1))
  t.after(() => host.terminate())
  await once(host, 'open')
  let nextState
  host.on('message', (raw) => {
    const message = JSON.parse(raw)
    if (!message.error) nextState = message
  })
  async function hostSend(type, value) {
    const response = once(host, 'message')
    host.send(JSON.stringify({ type, value, name: 'Host', version: nextState?.version }))
    await response
  }
  await hostSend('create')
  await hostSend('cpu', 'Hard')
  await hostSend('start')
  await hostSend('call', { round: nextState.view.round, call: 0 })
  while (nextState.view.phase === 'call' || nextState.bidReveal) await once(host, 'message')
  assert.equal(nextState.view.turn, 1)
  const { code, token } = nextState
  const resumed = new WebSocket('ws://127.0.0.1:' + start.toString().trim().split(' ').at(-1))
  t.after(() => resumed.terminate())
  let resumedState
  resumed.on('message', (raw) => {
    const message = JSON.parse(raw)
    if (!message.error) resumedState = message
  })
  await once(resumed, 'open')
  const response = once(resumed, 'message')
  resumed.send(JSON.stringify({ type: 'resume', code, token }))
  await response
  while (!resumedState.view.trick.length) await once(resumed, 'message')
  assert.deepEqual((await readFile(trace, 'utf8')).trim().split('\n'), ['play:Hard'])

  async function resumedSend(type, value) {
    const response = once(resumed, 'message')
    resumed.send(JSON.stringify({ type, value, name: 'Host', version: resumedState?.version }))
    await response
  }
  await resumedSend('create')
  await resumedSend('cpu', 'God')
  await resumedSend('cpu', 'Hard')
  await resumedSend('cpu', 'Easy')
  await resumedSend('start')
  await resumedSend('call', { round: resumedState.view.round, call: 0 })
  while (!(resumedState.view.called[2] && resumedState.view.called[3])) await once(resumed, 'message')
  assert.equal(resumedState.view.phase, 'call')
  assert.equal(resumedState.view.called[1], false)
  assert.equal(resumedState.view.called[3], true)
  while (resumedState.view.phase === 'call') await once(resumed, 'message')
  assert.ok(resumedState.view.called.every(Boolean))
  const godCalls = (await readFile(trace, 'utf8')).trim().split('\n').filter((line) => line === 'call:God')
  assert.equal(godCalls.length, 1)
})
