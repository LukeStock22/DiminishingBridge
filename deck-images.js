import { createHmac, timingSafeEqual } from 'node:crypto'
import { familyDecks } from './public/rules.js'

// The family deck's pictures are private. They live in the database, never in this repository, and
// only open through a link that a table gives to the people sitting at it.
const day = 86400000
const names = [...'23456789JQKA', '10'].flatMap((face) => [...'DCHS'].map((suit) => face + suit)).concat(Object.keys(familyDecks))

export class DeckImages {
  constructor(store, secret, now = Date.now) {
    this.store = store
    this.secret = secret
    this.now = now
  }
  sign(expires) {
    return createHmac('sha256', this.secret).update('family-deck:' + expires).digest('base64url')
  }
  // The same for everyone all day, so a browser downloads each picture once.
  key() {
    const expires = Math.floor(this.now() / day) + 2
    return expires + '.' + this.sign(expires)
  }
  allows(key) {
    const [expires, signature = ''] = key.split('.')
    if (!/^\d{1,8}$/.test(expires) || Number(expires) * day <= this.now()) return false
    const given = Buffer.from(signature), expected = Buffer.from(this.sign(expires))
    return given.length === expected.length && timingSafeEqual(given, expected)
  }
  // Kept in memory after the first use, so play doesn't wait for the database.
  async load() {
    if (this.images) return this.images
    this.loading ??= this.store.deckImages().finally(() => { this.loading = undefined })
    const images = await this.loading
    if (names.every((name) => images.has(name))) this.images = images
    return this.images
  }
  // Whether the deck can be offered. A database problem only hides the choice.
  async ready() {
    return Boolean(this.store && this.secret && (await this.load().catch(() => undefined)))
  }
  async image(key, name) {
    if (!this.store || !this.secret || !this.allows(key)) return
    return (await this.load())?.get(name)
  }
}
