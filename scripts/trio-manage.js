import { config, root, load } from './trio.js'
import {
  readFileSync,
  statSync,
  existsSync,
  mkdirSync,
  writeFileSync,
  renameSync,
  readdirSync,
  appendFileSync,
} from 'node:fs'
import { spawn } from 'node:child_process'
import { uptime } from 'node:os'
import { setTimeout as pause } from 'node:timers/promises'
import assert from 'node:assert/strict'

const stages = ['calibration', 'screen', 'confirmation']
const file = root + '/runner.json'
mkdirSync(root, { recursive: true })
function state() {
  if (!existsSync(file) || statSync(file).mtimeMs < Date.now() - uptime() * 1000) return {}
  return JSON.parse(readFileSync(file, 'utf8'))
}
function running(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    if (e.code === 'ESRCH') return false
    throw e
  }
}
function status() {
  const snapshot = {}
  for (const stage of stages) {
    const dir = root + '/' + stage
    const count = existsSync(dir)
      ? readdirSync(dir)
          .filter((d) => /^\d+$/.test(d))
          .reduce((s, d) => s + readdirSync(dir + '/' + d).filter((f) => f.endsWith('.json')).length, 0)
      : 0
    if (stage !== 'confirmation') snapshot[stage] = count + ' / ' + config[stage]
    else {
      let finished = 0,
        trials = 0,
        selected = 0
      if (count || snapshot.screen === config.screen + ' / ' + config.screen) {
        for (let i = 0; i < config.screen; i++) {
          if (!load('screen', i)?.disagree) continue
          selected++
          const item = load(stage, i)
          if (item?.complete) finished++
          else trials += item?.trials ?? 0
        }
      }
      snapshot[stage] = selected
        ? finished + ' / ' + selected + ' plus ' + trials + ' saved trials in incomplete positions'
        : 'waiting for screen'
    }
  }
  const jobs = state()
  snapshot.running = Object.keys(jobs).filter(
    (k) => running(jobs[k]) && (k !== 'confirmation' || existsSync(root + '/confirmation')),
  )
  snapshot.results = existsSync(root + '/results.json')
  console.log(snapshot)
}
function update(value) {
  writeFileSync(file + '.tmp', JSON.stringify(value), { flush: true })
  renameSync(file + '.tmp', file)
}
const action = process.argv[2] || 'status'
if (action === 'status') status()
else {
  assert.equal(action, 'resume')
  const jobs = state()
  if (running(jobs.manager)) {
    status()
    process.exit(0)
  }
  jobs.manager = process.pid
  update(jobs)
  function log(msg) {
    const s = new Date().toISOString() + ' ' + msg
    appendFileSync(root + '/manager.log', s + '\n')
    console.log(s)
  }
  async function run(stage, workers) {
    if (running(jobs[stage])) {
      log('Waiting for existing ' + stage + ' process')
      while (running(jobs[stage])) await pause(15000)
    }
    const report = stage === 'report'
    const args = report ? ['scripts/trio-report.js'] : ['scripts/trio-run.js', stage]
    const child = spawn(process.execPath, args, {
      stdio: 'inherit',
      env: { ...process.env, TRIO_WORKERS: String(workers) },
    })
    jobs[stage] = child.pid
    update(jobs)
    await new Promise((resolve, reject) => {
      child.on('error', reject)
      child.on('exit', (code) => (code === 0 ? resolve() : reject(Error(stage + ' exited ' + code))))
    })
    delete jobs[stage]
    update(jobs)
    log(stage + ' verified')
  }
  await Promise.all([run('calibration', 4), run('screen', 5)])
  await run('confirmation', 8)
  await run('report', 1)
  delete jobs.manager
  update(jobs)
  status()
}
