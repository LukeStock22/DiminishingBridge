import { createHmac, timingSafeEqual } from 'node:crypto'
import { familyDecks, privateDecks } from './public/rules.js'

// These decks' pictures are private. They live in the database, never in this repository, and
// only open through a link that a table gives to the people sitting at it.
const day = 86400000
const cards = [...'23456789JQKA', '10'].flatMap((face) => [...'DCHS'].map((suit) => face + suit))
const sets = { family: [...cards, ...Object.keys(familyDecks)], disney: [...cards.map((name) => 'disney-' + name), 'disney'] }
const setOf = (id) => (id === 'disney' ? 'disney' : 'family')

export class DeckImages {
  constructor(store, secret, now = Date.now) {
    this.store = store
    this.secret = secret
    this.now = now
  }
  sign(set, expires) {
    return createHmac('sha256', this.secret).update(set + '-deck:' + expires).digest('base64url')
  }
  // The same for everyone all day, so a browser downloads each picture once.
  key(id) {
    const expires = Math.floor(this.now() / day) + 2
    return expires + '.' + this.sign(setOf(id), expires)
  }
  // Each deck has its own link, so a table with one cannot open the other.
  allows(key, name) {
    const [expires, signature = ''] = key.split('.')
    if (!/^\d{1,8}$/.test(expires) || Number(expires) * day <= this.now()) return false
    const given = Buffer.from(signature), expected = Buffer.from(this.sign(name.startsWith('disney') ? 'disney' : 'family', expires))
    return given.length === expected.length && timingSafeEqual(given, expected)
  }
  // Kept in memory after the first use, so play doesn't wait for the database.
  async load() {
    if (this.images && (this.until ?? Infinity) > this.now()) return this.images
    this.loading ??= this.store.deckImages().finally(() => { this.loading = undefined })
    const images = await this.loading
    // While a deck is still being added, look again after a minute.
    this.until = Object.values(sets).every((names) => names.every((name) => images.has(name))) ? undefined : this.now() + 60000
    this.images = images
    return images
  }
  // The private decks that can be offered. A database problem only hides the choice.
  async ready() {
    const images = this.store && this.secret && (await this.load().catch(() => undefined))
    return images ? Object.keys(privateDecks).filter((id) => sets[setOf(id)].every((name) => images.has(name))) : []
  }
  async image(key, name) {
    if (!this.store || !this.secret || !this.allows(key, name)) return
    return (await this.load())?.get(name)
  }
}
