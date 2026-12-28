// Serve synthetic positions only, to an isolated headless Chrome profile.
// Use the real analysis worker on both sides. Limit the search after creation
// in the benchmark copy, leaving the shipped worker unchanged.
import { createServer } from 'node:http'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { eligible } from './pattern-guided.js'
import { actionGroup } from './connected-actions.js'
import { legal } from '../public/rules.js'
import { reference } from './rollout-study.js'
const page = `<script type="module">
async function run(view,limit,keep){
 const start=performance.now()
 const worker=new Worker('/worker.js',{type:'module'})
 return new Promise((resolve,reject)=>{
 let first
 worker.onerror=e=>reject(Error(e.message))
 worker.onmessage=({data})=>{
 first??=performance.now()-start
 if(!data.done)return
 worker.terminate()
 resolve({ms:performance.now()-start,first,action:data.rows[0].action,win:data.rows[0].win,trials:data.trials})
 }
 worker.postMessage({id:1,view,limit,keep})
 })
}
while(true){
 const {view,limit,keep,reverse,id}=await (await fetch('/next')).json()
 try{
 let a,b
 if(reverse){b=await run(view,limit,keep);a=await run(view,limit)}
 else{a=await run(view,limit);b=await run(view,limit,keep)}
 await fetch('/result',{method:'POST',body:JSON.stringify({a,b,id})})
 }catch(e){await fetch('/result',{method:'POST',body:JSON.stringify({error:e.message,id})});break}
}
</script>`
let server, chrome, dir, job, waiting, host
function send() {
  if (!job || !waiting) return
  waiting.end(JSON.stringify(job.input))
  waiting = null
}
async function start() {
  server = createServer(async (req, res) => {
    if (req.headers.host !== host) {
      res.writeHead(403).end()
      return
    }
    if (req.url === '/') {
      res.setHeader('Content-Type', 'text/html')
      res.end(page)
      return
    }
    if (req.url === '/next') {
      waiting = res
      send()
      return
    }
    if (req.url === '/result' && req.headers.origin === 'http://' + host && req.method === 'POST') {
      let body = ''
      for await (const chunk of req) body += chunk
      const result = JSON.parse(body)
      if (job && job.input.id === result.id) {
        if (result.error) job.reject(Error(result.error))
        else job.resolve(result)
        job = null
      }
      res.end()
      return
    }
    if (!/^\/[a-z0-9-]+\.js$/.test(req.url)) {
      res.writeHead(404).end()
      return
    }
    try {
      let src = readFileSync(new URL('../public' + req.url, import.meta.url), 'utf8')
      if (req.url === '/worker.js') {
        const insert = 'const waiting = view.phase'
        if (!src.includes(insert)) throw Error('Unexpected worker')
        src = src
          .replace(insert, 'if(data.keep)search.keep(data.keep.length,data.keep); ' + insert)
          .replace('waiting ? 2048 : 100000', 'waiting ? 2048 : data.limit')
      }
      res.setHeader('Content-Type', 'text/javascript')
      res.end(src)
    } catch {
      res.writeHead(404).end()
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  host = '127.0.0.1:' + server.address().port
  dir = mkdtempSync(join(tmpdir(), 'bridge-study-'))
  chrome = spawn(
    process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    [
      '--headless',
      '--disable-background-networking',
      '--no-first-run',
      '--no-default-browser-check',
      '--user-data-dir=' + dir,
      'http://' + host,
    ],
    { stdio: 'ignore' },
  )
  chrome.on('error', (e) => job?.reject(e))
  chrome.once('exit', () => job?.reject(Error('Benchmark Chrome closed')))
}
export async function close() {
  if (!server) return
  server.close()
  server.closeAllConnections()
  if (chrome?.pid && chrome.exitCode === null && chrome.signalCode === null) {
    const exit = once(chrome, 'exit')
    chrome.kill()
    await exit
  }
  if (dir) rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
}
export async function measure(state, n, seed, rate, i, startId, limit = i % 10 === 9 ? 100000 : 2048) {
  const { v, g } = eligible(n, seed, false)
  const cards = new Set(legal(v.hand, v.trick)),
    removed = new Set(v.played.map((p) => p.card))
  const group = (c) => actionGroup(c, cards, removed)
  const keep = [...cards].filter((c) => group(c) === c)
  if (!server) await start()
  let timer
  const { a, b } = await new Promise((resolve, reject) => {
    timer = setTimeout(
      () => reject(Error('Timed out awaiting benchmark')),
      limit === 100000 ? 7200000 : 600000,
    )
    job = {
      input: { view: v, limit, keep, reverse: Math.floor(i / 10) % 2 === 1, id: i },
      resolve,
      reject,
    }
    send()
  }).finally(() => clearTimeout(timer))
  if (!cards.has(a.action) || !keep.includes(b.action) || a.trials !== limit || b.trials !== limit)
    throw Error('Invalid worker result')
  const changed = group(a.action) !== b.action
  const r = changed ? reference(g, v, [a.action, b.action], seed, 1024) : null
  return {
    strata: ['budget' + limit, cards.size === keep.length ? 'unchanged' : 'connected'],
    liveMs: a.ms,
    groupMs: b.ms,
    deltaMs: b.ms - a.ms,
    firstDelta: b.first - a.first,
    distinct: +changed,
    oddsGap: Math.abs(a.win - b.win),
    groupDelta: r ? (r[1].wins - r[0].wins) / 1024 : 0,
  }
}
