import { percentText } from './decision-map.js'
import { about } from './explain.js'
import { wakeFetch } from './wake.js'
import { listNames } from './team.js'
import { icon } from './icons.js'

const sizes = [2, 3, 4, 5, 6, 7, 8, 9, 10]
const day = (value) => new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

export function recordList(title, rows, value, detail, escape) {
  return `<section class="record-list"><h3>${title}</h3>${rows?.length
    ? `<ol>${rows.map((row) => `<li class="${row.you ? 'you' : ''}"><span class="record-rank">${row.rank}</span>
      <div><strong>${escape(row.name)}${row.you ? ' <small>You</small>' : ''}</strong><small>${detail(row)}</small></div><b>${value(row)}</b></li>`).join('')}</ol>`
    : '<p>No records yet</p>'}</section>`
}

// Start on the table size with the most records.
export function busiestSize(points) {
  return sizes.reduce((best, n) => ((points[n]?.length ?? 0) > (points[best]?.length ?? 0) ? n : best), 4)
}

export async function openRecords(dialog, escape) {
  dialog('Record book', '<div id="records"><p role="status">Loading records…</p></div>')
  const root = document.querySelector('#records')
  let records, size, careerSize = 'all', way = 'oneWay', careerWay = 'all', teamWay = 'oneWay', teamSize, hiddenWay = 'oneWay', hiddenSize, view = 'game', chosen = false, hiddenChosen = false, cpus = false, busy = false

  const percent = (row) => percentText(row.value)
  const sizePicker = (choices, picked, filled) => `<div class="record-sizes" role="group" aria-label="Players in the game"><span>Players</span>${choices.map((n) =>
    `<button data-size="${n}" aria-label="${n === 'all' ? 'All table sizes' : n + ' players'}" aria-pressed="${n === picked}" class="${filled(n) ? '' : 'none'}">${n === 'all' ? 'All' : n}</button>`).join('')}</div>`
  const ways = { all: 'All', oneWay: 'One way', twoWay: 'Two way' }
  const wayPicker = (choices, picked) => `<div class="record-sizes record-ways" role="group" aria-label="Round order"><span>Rounds</span>${choices.map((id) =>
    `<button data-way="${id}" aria-pressed="${id === picked}">${ways[id]}</button>`).join('')}</div>`
  // One way boards sit at the top level, two way boards beside them.
  const games = () => way === 'twoWay' ? records.twoWay : records
  function singleGame() {
    const { points, calls, bidding, cardPlay } = games()
    const table = (row) => `${row.players} players · ${day(row.finished)}`
    return `${wayPicker(['oneWay', 'twoWay'], way)}
      ${sizePicker(sizes, size, (n) => points[n])}
      <div class="record-pair">
        ${recordList('Points in a game', points[size], (row) => row.value, (row) => day(row.finished), escape)}
        ${recordList('Correct calls in a game', calls[size], (row) => `${row.value}<small> / ${row.rounds}</small>`, (row) => day(row.finished), escape)}
      </div>
      <h4 class="record-all">All table sizes</h4>
      <div class="record-pair">
        ${recordList('Bidding accuracy' + about('bidding'), bidding, percent, table, escape)}
        ${recordList('Card play accuracy' + about('cardPlay'), cardPlay, percent, table, escape)}
      </div>`
  }

  function together() {
    const { career } = records.together
    const games = records.together[teamWay]
    return `${wayPicker(['oneWay', 'twoWay'], teamWay)}
      ${sizePicker(sizes, teamSize, (n) => games[n])}
      <div class="record-team">${recordList('Rounds made in a game', games[teamSize]?.map((row) => ({ ...row, name: listNames(row.names, row.guests) })),
        (row) => `${row.value}<small> / ${row.rounds}</small>`, (row) => day(row.finished), escape)}</div>
      <h4 class="record-all">All collaborative games</h4>
      ${career.games < career.minimum ? `<p class="record-progress">You have ${career.games} of the ${career.minimum} games needed</p>` : ''}
      ${recordList('Career rounds made', career.made, percent, (row) => row.games + ' games', escape)}`
  }

  function hiddenTrump() {
    const { career } = records.hiddenTrump
    const { points, calls } = records.hiddenTrump[hiddenWay]
    return `${wayPicker(['oneWay', 'twoWay'], hiddenWay)}
      ${sizePicker(sizes, hiddenSize, (n) => points[n])}
      <div class="record-pair">
        ${recordList('Points in a game', points[hiddenSize], (row) => row.value, (row) => day(row.finished), escape)}
        ${recordList('Correct calls in a game', calls[hiddenSize], (row) => `${row.value}<small> / ${row.rounds}</small>`, (row) => day(row.finished), escape)}
      </div>
      <h4 class="record-all">All hidden trump games</h4>
      ${career.games < career.minimum ? `<p class="record-progress">You have ${career.games} of the ${career.minimum} games needed</p>` : ''}
      <div class="record-pair">
        ${recordList('All-time points', career.points, (row) => row.value.toLocaleString('en-US'), (row) => `${row.games} games · ${(row.value / row.games).toFixed(1)} per game`, escape)}
        ${recordList('Correct call rate', career.calls, percent, (row) => row.games + ' games', escape)}
      </div>`
  }

  function whichCount() {
    if (view === 'together') return 'Finished collaborative games with at least one signed-in player. Games with hidden trump or extra animations don’t count. Everyone at the table shares the result.'
    if (view === 'hidden') return 'Finished hidden trump games by signed-in players. Collaborative games and games with extra animations don’t count, and neither does a game where a CPU replaced the player. These games never count toward the other records.'
    return `Finished games by signed-in players who had live analysis off in every round, at a table without extra animations. A game doesn’t count for a player who was replaced by a CPU.${view === 'career' ? ` Career records need at least ${records.career.minimum} of these games${careerSize === 'all' && careerWay === 'all' ? '' : ' for the chosen filters'}.` : ''}`
  }

  function careerView() {
    const { minimum } = records.career
    const total = careerWay === 'all' ? records.career : records.career[careerWay]
    const of = (n) => n === 'all' ? total : total.sizes[n] ?? { games: 0 }
    const career = of(careerSize)
    const count = (row) => row.games + ' games'
    return `${wayPicker(['all', 'oneWay', 'twoWay'], careerWay)}
      ${sizePicker(['all', ...sizes], careerSize, (n) => of(n).points?.length)}
      ${career.games < minimum ? `<p class="record-progress">You have ${career.games} of the ${minimum}${careerWay === 'all' ? '' : ` ${careerWay === 'oneWay' ? 'one' : 'two'} way`} games needed${careerSize === 'all' ? '' : ` with ${careerSize} players`}</p>` : ''}
      <div class="record-pair">
        ${recordList('All-time points', career.points, (row) => row.value.toLocaleString('en-US'), (row) => `${row.games} games · ${(row.value / row.games).toFixed(1)} per game`, escape)}
        ${recordList('Correct call rate', career.calls, percent, count, escape)}
        ${recordList('Average bidding accuracy' + about('bidding'), career.bidding, percent, count, escape)}
        ${recordList('Average card play accuracy' + about('cardPlay'), career.cardPlay, percent, count, escape)}
      </div>`
  }

  function draw() {
    root.innerHTML = `<div class="review-sections help-tabs" role="group" aria-label="Record type">
        ${[['game', 'Single game'], ['career', 'Career'], ['together', 'Collaborative'], ['hidden', 'Hidden trump']].map(([id, title]) => `<button data-view="${id}" aria-pressed="${id === view}">${title}</button>`).join('')}</div>
      ${view === 'together' ? '' : `<div class="record-filter"><span id="record-cpus">Include games with CPUs</span>
        <button role="switch" aria-labelledby="record-cpus" aria-checked="${cpus}"><i></i></button></div>`}
      ${view === 'together' ? together() : view === 'hidden' ? hiddenTrump() : view === 'career' ? careerView() : singleGame()}
      ${records.pending && ['game', 'career'].includes(view) ? `<p class="record-pending">Accuracy is still being worked out for ${records.pending === 1 ? '1 result' : records.pending + ' results'}.</p>` : ''}
      <details><summary>${icon('info')}Which games count</summary><p>${whichCount()}</p><p>One way games count cards down or up. Two way games do both.</p></details>`
  }

  async function load(next) {
    if (busy) return
    busy = true
    try {
      const response = await wakeFetch('/api/records' + (next ? '?cpus=1' : ''))
      if (!root.isConnected) return
      if (response.status === 401) {
        root.innerHTML = '<p>Sign in to see the record book.</p><button class="gold full" data-signin>Sign in</button>'
        return
      }
      if (!response.ok) throw Error()
      records = await response.json()
      if (!root.isConnected) return
      cpus = next
      // Turning CPUs on can bring the first records, so stay on an empty size only if it was picked.
      if (!chosen) size = busiestSize(games().points)
      if (!hiddenChosen) hiddenSize = busiestSize(records.hiddenTrump[hiddenWay].points)
      teamSize ??= busiestSize(records.together[teamWay])
      draw()
    } catch {
      if (!root.isConnected) return
      root.innerHTML = '<p role="alert">The record book is unavailable right now.</p><button class="outline full" data-retry>Try again</button>'
    } finally {
      busy = false
    }
  }

  root.addEventListener('click', async (event) => {
    const button = event.target.closest('button')
    if (!button) return
    if (button.dataset.signin !== undefined) return document.querySelector('#identity-button')?.click()
    if (button.dataset.retry !== undefined) return load(cpus)
    if (button.dataset.view) {
      view = button.dataset.view
      draw()
      return root.querySelector(`[data-view="${view}"]`).focus({ preventScroll: true })
    }
    if (button.dataset.way) {
      if (view === 'career') careerWay = button.dataset.way
      else if (view === 'together') teamWay = button.dataset.way
      else if (view === 'hidden') {
        hiddenWay = button.dataset.way
        if (!hiddenChosen) hiddenSize = busiestSize(records.hiddenTrump[hiddenWay].points)
      }
      else {
        way = button.dataset.way
        if (!chosen) size = busiestSize(games().points)
      }
      draw()
      return root.querySelector(`[data-way="${button.dataset.way}"]`).focus({ preventScroll: true })
    }
    if (button.dataset.size) {
      const picked = button.dataset.size
      if (view === 'career') careerSize = picked === 'all' ? picked : Number(picked)
      else if (view === 'together') teamSize = Number(picked)
      else if (view === 'hidden') {
        hiddenSize = Number(picked)
        hiddenChosen = true
      }
      else {
        size = Number(picked)
        chosen = true
      }
      draw()
      return root.querySelector(`[data-size="${picked}"]`).focus({ preventScroll: true })
    }
    await load(!cpus)
    root.querySelector('[role=switch]')?.focus({ preventScroll: true })
  })
  await load(false)
}
