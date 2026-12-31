import { createAuthClient } from '@neon/auth'
import { percentText } from './decision-map.js'
import { about } from './explain.js'
import { icon } from './icons.js'
import { wakeFetch } from './wake.js'

const client = createAuthClient(location.origin + '/api/auth')
const dialog = document.querySelector('#modal')
let user, creator = false, profile, icons = []
export const isCreator = () => creator
export const username = () => profile?.username
export const accountIcon = () => profile?.icon ?? undefined
// The table saves an icon chosen there.
export function iconChosen(icon) {
  if (profile) profile.icon = icon
}
async function loadProfile() {
  const response = await wakeFetch('/api/account/profile')
  if (!response.ok) throw Error()
  profile = await response.json()
}
async function saveProfile(change) {
  const response = await fetch('/api/account/profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change) })
  const answer = await response.json().catch(() => ({}))
  if (!response.ok) throw Error(answer.error || 'Could not save. Please try again.')
  profile = answer
}
export async function chooseIcon(icon) {
  let problem = ''
  try { await saveProfile({ icon }) } catch (error) { problem = error.message }
  // Closed while it was saving.
  if (!dialog.open || !dialog.querySelector('.for-account')) return
  void showAccount()
  dialog.querySelector('[data-identity-error]').textContent = problem
}

// Focus starts on the heading, so opening on a phone doesn't ring the close button.
const title = (text) => `<div class="paneltitle"><h2 tabindex="-1" autofocus>${text}</h2><button class="plain" data-identity-close aria-label="Close">${icon('x')}</button></div>`
const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')

async function refresh() {
  const response = await wakeFetch('/api/session')
  if (!response.ok) throw Error('Sign-in is temporarily unavailable.')
  ;({ user, creator = false } = await response.json())
  const button = document.querySelector('#identity-button')
  if (button) {
    const label = user ? 'Account' : 'Sign in'
    button.setAttribute('aria-label', label)
    button.title = label
    button.querySelector('span').textContent = label
  }
}

function showSignIn() {
  dialog.innerHTML = `${title('Sign in')}
    <p>We’ll email you a one-time code.</p>
    <form id="identity-email"><label>Email<input type="email" name="email" autocomplete="email" required></label>
      <p role="alert"></p><button class="gold full">Send code</button></form>`
  if (!dialog.open) dialog.showModal()
  dialog.querySelector('[data-identity-close]').onclick = () => dialog.close()
  dialog.querySelector('#identity-email').onsubmit = async (event) => {
    event.preventDefault()
    const form = event.currentTarget, button = form.querySelector('button'), alert = form.querySelector('[role=alert]')
    const email = String(new FormData(form).get('email')).trim()
    button.disabled = true
    try {
      const { error } = await client.emailOtp.sendVerificationOtp({ email, type: 'sign-in' })
      if (error) throw Error(error.message)
      showCode(email)
    } catch {
      alert.textContent = 'Could not send a code. Please try again.'
      button.disabled = false
    }
  }
}

function showCode(email) {
  dialog.innerHTML = `${title('Check your email')}
    <p>Enter the one-time code sent to your email.</p>
    <form id="identity-code"><label>Code<input name="code" inputmode="numeric" autocomplete="one-time-code" required></label>
      <p role="alert"></p><button class="gold full">Sign in</button></form>
    <button class="plain full" data-identity-back>Use a different email</button>`
  dialog.querySelector('[data-identity-close]').onclick = () => dialog.close()
  dialog.querySelector('[data-identity-back]').onclick = showSignIn
  dialog.querySelector('#identity-code').onsubmit = async (event) => {
    event.preventDefault()
    const form = event.currentTarget, button = form.querySelector('button'), alert = form.querySelector('[role=alert]')
    button.disabled = true
    try {
      const { error } = await client.signIn.emailOtp({ email, otp: String(new FormData(form).get('code')).trim() })
      if (error) throw Error(error.message)
      await refresh()
      dialog.close()
      location.reload()
    } catch {
      alert.textContent = 'That code could not be used. Check it and try again.'
      button.disabled = false
    }
  }
}

function element(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function savedGame(row) {
  const link = element('a', 'account-game')
  link.href = '/?history=' + encodeURIComponent(row.game_id)
  const known = Number.isInteger(row.place)
  if (row.team) {
    const badge = element('b', 'account-place')
    badge.innerHTML = icon('group')
    link.append(badge)
  } else link.append(element('b', 'account-place' + (row.place === 1 ? ' won' : ''), known ? ordinal(row.place) : '–'))
  const detail = element('span')
  detail.append(
    element('strong', '', row.team ? `${row.made} of ${row.rounds} rounds made` : known ? `${row.points} points` : 'Table ' + row.room_code),
    element('small', '', (known || row.team ? `${row.players} players · ` : '') + new Date(row.finished_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })),
  )
  link.append(detail)
  link.insertAdjacentHTML('beforeend', icon('right'))
  return link
}

async function showAccount() {
  dialog.innerHTML = `${title('Account')}
    <div class="account">
      <div class="account-user"><button class="account-icon" data-do="account-icon" aria-label="Change icon" title="Change icon" disabled></button><button class="account-name" data-identity-rename aria-expanded="false" aria-controls="account-rename" disabled></button><button class="outline" data-identity-signout>Sign out</button></div>
      <form class="account-rename" id="account-rename" hidden><label>Leaderboard username<input name="username" maxlength="18" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done"></label><button class="gold">Save</button></form>
      <p data-identity-error role="alert"></p>
      <div class="account-stats">
        <div><b data-stat="games">–</b><span>Games</span></div>
        <div><b data-stat="bidding">–</b><span>Bidding accuracy${about('bidding')}</span></div>
        <div><b data-stat="cardPlay">–</b><span>Card play accuracy${about('cardPlay')}</span></div>
      </div>
      <p class="account-note" data-identity-stats role="status"></p>
      <div class="account-head"><h3>Saved games</h3>
        <button class="plain" data-identity-info aria-expanded="false" aria-controls="account-info" aria-label="Which games count" title="Which games count">${icon('info')}</button></div>
      <p class="account-info" id="account-info" hidden>Accuracy covers games you played with live analysis off from the first bid to the last card. Games against CPUs count, including Quick start.</p>
      <div class="account-games" data-identity-games><p>Loading…</p></div>
    </div>`
  const view = dialog.querySelector('.account')
  const open = () => dialog.open && view.isConnected
  const email = user.email || user.name || ''
  const picture = view.querySelector('.account-icon'), nameButton = view.querySelector('.account-name')
  const rename = view.querySelector('.account-rename'), problem = view.querySelector('[data-identity-error]')
  function drawProfile() {
    const name = profile?.username ?? profile?.name ?? email.split('@')[0]
    const chosen = icons[profile?.icon]
    const image = element(chosen ? 'img' : 'i', chosen ? 'avatar' : '', chosen ? undefined : name.slice(0, 1).toUpperCase())
    if (chosen) {
      image.src = chosen.src
      image.alt = ''
      image.style.setProperty('--bg', chosen.color)
    }
    picture.replaceChildren(image)
    const line = element('span')
    line.append(element('strong', '', name))
    if (profile) line.insertAdjacentHTML('beforeend', icon('edit'))
    nameButton.replaceChildren(line, element('small', '', email))
    nameButton.title = profile ? 'Change username' : ''
    picture.disabled = nameButton.disabled = !profile
  }
  function showRename(shown) {
    rename.hidden = !shown
    nameButton.setAttribute('aria-expanded', shown)
    problem.textContent = ''
  }
  nameButton.onclick = () => {
    showRename(rename.hidden)
    if (rename.hidden) return
    const input = rename.elements.username
    input.placeholder = profile.name
    input.value = profile.username ?? ''
    input.focus()
  }
  rename.onsubmit = async (event) => {
    event.preventDefault()
    const button = rename.querySelector('button')
    button.disabled = true
    try {
      await saveProfile({ username: rename.elements.username.value })
      drawProfile()
      showRename(false)
    } catch (error) {
      problem.textContent = error.message
    }
    button.disabled = false
  }
  drawProfile()
  if (!profile) loadProfile().then(() => { if (open()) drawProfile() }, () => {})
  if (!dialog.open) dialog.showModal()
  dialog.querySelector('[data-identity-close]').onclick = () => dialog.close()
  view.querySelector('[data-identity-signout]').onclick = async () => {
    try {
      const { error } = await client.signOut()
      if (error) throw error
      location.assign('/')
    } catch {
      view.querySelector('[data-identity-error]').textContent = 'Could not sign out. Please try again.'
    }
  }
  view.querySelector('[data-identity-info]').onclick = ({ currentTarget }) => {
    const text = view.querySelector('#account-info')
    text.hidden = !text.hidden
    currentTarget.setAttribute('aria-expanded', !text.hidden)
  }
  const note = view.querySelector('[data-identity-stats]')
  async function loadStats(tries) {
    try {
      const response = await wakeFetch('/api/account/analytics')
      if (!response.ok) throw Error()
      const value = await response.json()
      if (!open()) return
      const pct = (number) => number === null ? '–' : percentText(number)
      view.querySelector('[data-stat=games]').textContent = value.games
      view.querySelector('[data-stat=bidding]').textContent = pct(value.bidding)
      view.querySelector('[data-stat=cardPlay]').textContent = pct(value.cardPlay)
      const waiting = value.analyzed < value.counted
      note.textContent = waiting ? `${value.analyzed} of ${value.counted} games analyzed` : ''
      // Analysis runs in the background after a game, so fill the numbers in as it finishes.
      if (waiting && tries > 0) setTimeout(() => { if (open()) void loadStats(tries - 1) }, 5000)
    } catch {
      if (open()) note.textContent = 'Statistics are temporarily unavailable.'
    }
  }
  void loadStats(24)
  const games = view.querySelector('[data-identity-games]')
  try {
    const response = await wakeFetch('/api/games')
    if (!response.ok) throw Error()
    const rows = await response.json()
    games.replaceChildren(...(rows.length ? rows.map(savedGame) : [element('p', '', 'No completed games yet.')]))
  } catch { games.replaceChildren(element('p', '', 'Saved games are temporarily unavailable.')) }
}

export async function initializeIdentity(playerIcons) {
  icons = playerIcons
  const nav = document.querySelector('header nav')
  const button = document.createElement('button')
  button.id = 'identity-button'
  button.className = 'plain'
  button.innerHTML = icon('group') + '<span>Sign in</span>'
  button.setAttribute('aria-label', 'Sign in')
  nav.prepend(button)
  button.onclick = () => user ? showAccount() : showSignIn()
  try { await refresh() } catch { /* Keep the sign-in control available for retry. */ }
  if (user) void loadProfile().catch(() => {})
  return user
}
