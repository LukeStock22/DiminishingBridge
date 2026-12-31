import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (file) => readFile(new URL('../public/' + file, import.meta.url), 'utf8')

test('the home buttons play their entrance once, however often they are updated', async () => {
  const [app, css] = await Promise.all([read('app.js'), read('home.css')])
  const update = app.slice(app.indexOf('function home()'), app.indexOf('root.innerHTML = `<div class="home">'))
  assert.match(update, /classList\.add\('settled'\)/)
  const entrances = css.split('\n').filter((line) => line.includes('animation: home-rise'))
  assert.equal(entrances.length, 1)
  assert.match(entrances[0], /\.home-actions:not\(\.settled\) > \*/)
})
