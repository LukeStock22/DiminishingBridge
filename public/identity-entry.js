import { createAuthClient } from '@neon/auth'
import { icon } from './icons.js'

const client = createAuthClient(location.origin + '/api/auth')
const dialog = document.querySelector('#modal')
let user

async function refresh() {
  const response = await fetch('/api/session', { cache: 'no-store' })
  if (!response.ok) throw Error('Sign-in is temporarily unavailable.')
  user = (await response.json()).user
  const button = document.querySelector('#identity-button')
  if (button) {
    const label = user ? 'Account' : 'Sign in'
    button.setAttribute('aria-label', label)
    button.title = label
    button.querySelector('span').textContent = label
  }
}

function showSignIn() {
  dialog.innerHTML = `<div class="paneltitle"><h2>Sign in</h2><button class="plain" data-identity-close aria-label="Close">×</button></div>
    <p>Enter your email and we’ll send you a one-time code. Use the same email on another device to access your games.</p>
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
  dialog.innerHTML = `<div class="paneltitle"><h2>Check your email</h2><button class="plain" data-identity-close aria-label="Close">×</button></div>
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

async function showAccount() {
  dialog.innerHTML = `<div class="paneltitle"><h2>Account</h2><button class="plain" data-identity-close aria-label="Close">×</button></div>
    <p>Your sign-in works across devices.</p><h3>Overall accuracy</h3><p data-identity-stats>Loading statistics…</p><h3>Saved games</h3><div data-identity-games>Loading games…</div><p data-identity-error role="alert"></p><button class="outline full" data-identity-signout>Sign out</button>`
  if (!dialog.open) dialog.showModal()
  dialog.querySelector('[data-identity-close]').onclick = () => dialog.close()
  dialog.querySelector('[data-identity-signout]').onclick = async () => {
    try {
      const { error } = await client.signOut()
      if (error) throw error
      location.assign('/')
    } catch {
      dialog.querySelector('[data-identity-error]').textContent = 'Could not sign out. Please try again.'
    }
  }
  const games = dialog.querySelector('[data-identity-games]')
  const stats = dialog.querySelector('[data-identity-stats]')
  fetch('/api/account/analytics', { cache: 'no-store' }).then(async (response) => {
    if (!response.ok) throw Error()
    const value = await response.json()
    const pct = (number) => number === null ? '—' : number.toFixed(1) + '%'
    stats.textContent = `Bidding ${pct(value.bidding)} · Card play ${pct(value.cardPlay)}. ${value.analyzed} of ${value.games} games analyzed. Reopen this screen to refresh.`
  }).catch(() => { stats.textContent = 'Statistics are temporarily unavailable.' })
  try {
    const response = await fetch('/api/games', { cache: 'no-store' })
    if (!response.ok) throw Error()
    const rows = await response.json()
    games.textContent = rows.length ? '' : 'No completed games yet.'
    for (const row of rows) {
      const link = document.createElement('a')
      link.className = 'outline full'
      link.href = '/?history=' + encodeURIComponent(row.game_id)
      link.textContent = new Date(row.finished_at).toLocaleDateString() + ' · Table ' + row.room_code
      games.append(link)
    }
  } catch { games.textContent = 'Saved games are temporarily unavailable.' }
}

export async function initializeIdentity() {
  const nav = document.querySelector('header nav')
  const button = document.createElement('button')
  button.id = 'identity-button'
  button.className = 'plain'
  button.innerHTML = icon('group') + '<span>Sign in</span>'
  button.setAttribute('aria-label', 'Sign in')
  nav.prepend(button)
  button.onclick = () => user ? showAccount() : showSignIn()
  try { await refresh() } catch { /* Keep the sign-in control available for retry. */ }
  return user
}
