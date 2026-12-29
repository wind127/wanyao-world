import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createWorld } from '../src/engine.js'
import { bellScene, ringBell } from '../src/bell.js'

const guide = readFileSync(new URL('../docs/day-one.en.md', import.meta.url), 'utf8')
for (const [start, route, finish] of [
  [['sleeve', 'open'], 'reed', 'bank'],
  [['bowl'], 'kiln', 'deck'],
]) {
  test('English guide follows the ' + route + ' path in a fresh world', () => {
    const world = createWorld()
    for (const id of [...start, 'listen', 'measure', route, 'pay', finish]) {
      const choice = bellScene(world).options.find(item => item.id === id)
      assert.ok(choice, id)
      assert.ok(guide.includes(choice.label), choice.label)
      ringBell(world, id)
    }
    const last = bellScene(world)
    assert.ok(last.ending)
    assert.ok(guide.includes(last.title), last.title)
    assert.equal(world.bell.ending, route + '-' + finish)
  })
}
