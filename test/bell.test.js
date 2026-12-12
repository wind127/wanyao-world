import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, advance } from '../src/engine.js'
import { bellScene, ringBell } from '../src/bell.js'

const find = (rows, id) => rows.find(row => row.id === id)
const pei = w => find(w.people, 'pei')
const save = w => JSON.parse(JSON.stringify(w))

function play(w, id) {
  const { day, serial } = w
  const origin = find(w.places, pei(w).place)
  const today = ringBell(w, id)
  assert.equal(w.day, day + 1)
  assert.deepEqual(today, w.events.filter(e => e.day === w.day))
  assert.deepEqual(today.map(e => e.id), today.map((_, i) => 'e' + (serial + i + 1)))
  assert.equal(w.serial, serial + today.length)
  const participants = today.flatMap(e => e.actors)
  assert.equal(new Set(participants).size, participants.length)
  const events = today.filter(e => e.tag === 'bell')
  assert.equal(events.length, 1)
  const [e] = events
  assert.ok(e.player)
  assert.equal(e.weight, 5)
  assert.equal(e.optionId, id)
  assert.ok(e.title.length >= 8 && e.title.length <= 16, e.title)
  if (w.bell.ending) assert.equal(e.sceneEnding, w.bell.ending)
  assert.equal(e.actors[0], 'pei')
  assert.equal(e.place, pei(w).place)
  assert.ok(e.place === origin.id || origin.roads.includes(e.place))
  assert.equal(e.weather, w.weather)
  assert.equal(e.water, w.water)
  for (const actor of e.actors) {
    const person = find(w.people, actor)
    assert.equal(person.place, e.place)
    assert.equal(person.last, w.day)
    assert.deepEqual(person.memories.at(-1), e)
    assert.ok(person.memories.length <= 12)
  }
  assert.ok(pei(w).coins >= 0)
  return e
}

test('沿每个可选项穷举，十六条走法均在六到十天内圆愿，四种结局均可抵达', () => {
  const endings = new Map()
  const seen = new Set()
  function walk(w, path) {
    const before = JSON.stringify(w)
    const page = bellScene(w)
    assert.equal(JSON.stringify(w), before)
    assert.deepEqual(bellScene(save(w)), page)
    assert.match(page.text, /\n/)
    assert.doesNotMatch(JSON.stringify(page), /undefined|NaN|复活|传法/)
    assert.equal(page.ending, page.options.length === 0)
    assert.ok(path.length <= 10)
    if (page.ending) {
      assert.ok(path.length >= 6)
      assert.equal(path.at(-1), w.bell.ending.split('-')[1])
      assert.ok(path.indexOf('listen') > 0 && path.indexOf('listen') < path.indexOf('measure'))
      assert.match(page.text, path.includes('bowl') ? /八文钱的碗/ : /葫芦瓢/)
      assert.throws(() => ringBell(w, path.at(-1)), RangeError)
      assert.equal(JSON.stringify(w), before)
      endings.set(w.bell.ending, page.title)
      seen.add(path.join(' '))
      return
    }
    for (const choice of page.options) {
      assert.deepEqual(Object.keys(choice).sort(), ['detail', 'id', 'label'])
      assert.ok(choice.label && choice.detail)
      const fork = save(w)
      const e = play(fork, choice.id)
      if (choice.id === 'listen') assert.match(e.text, /小迟亲口/)
      if (fork.bell.ending) assert.equal(e.kind, '心愿')
      walk(fork, [...path, choice.id])
    }
  }
  walk(createWorld(), [])
  assert.equal(seen.size, 16)
  assert.deepEqual([...endings.keys()].sort(), ['kiln-bank', 'kiln-deck', 'reed-bank', 'reed-deck'])
  assert.equal(new Set(endings.values()).size, 4)
})

test('过期、越级或钱不够的选择均不消耗一天，身无分文也能走完', () => {
  const w = createWorld(21)
  for (let count = 0; count < 10 && !bellScene(w).ending; count++) {
    pei(w).coins = 0
    const opts = bellScene(w).options
    assert.ok(opts.length)
    const before = save(w)
    for (const bad of ['bowl', 'pay', 'deck', 'missing', '__proto__']) {
      assert.throws(() => ringBell(w, bad), RangeError)
      assert.deepEqual(w, before)
    }
    play(w, opts[0].id)
  }
  assert.equal(w.bell.ending, 'reed-bank')
})

test('中途由别人过日子，旧闻过期并迁居后，按当前道路回去取料', () => {
  const w = createWorld()
  for (const id of ['bowl', 'listen', 'measure', 'kiln']) play(w, id)
  for (let i = 0; i < 47; i++) advance(w, { personId: 'shi', id: 'work' })
  assert.ok(!w.events.some(e => e.tag === 'bell'))
  const here = find(w.places, pei(w).place)
  if (here.id !== 'ridge') {
    if (!here.roads.includes('ridge')) advance(w, { personId: 'pei', id: 'move-town' })
    advance(w, { personId: 'pei', id: 'move-ridge' })
  }
  assert.equal(pei(w).place, 'ridge')
  assert.throws(() => ringBell(w, 'pay'), RangeError)
  const restored = save(w)
  for (let count = 0; !bellScene(w).ending && count < 5; count++) {
    const id = bellScene(w).options[0].id
    assert.deepEqual(play(w, id), play(restored, id))
  }
  assert.deepEqual(w, restored)
  assert.equal(w.bell.ending, 'kiln-bank')
})

test('同一天的修堤作对照，两种料与两种收尾各有实付代价和去处', () => {
  for (const route of ['reed', 'kiln']) {
    const w = createWorld()
    for (const id of ['bowl', 'listen', 'measure', route]) play(w, id)
    const peers = save(w)
    pei(peers).coins -= 16
    advance(peers, { personId: 'pei', id: 'move-ferry' })
    play(w, 'pay')
    assert.equal(pei(w).coins, pei(peers).coins)
    assert.equal(find(w.places, route).prosperity, find(peers.places, route).prosperity + 3)
    for (const ending of ['bank', 'deck']) {
      const branch = save(w)
      const control = save(w)
      const deck = ending === 'deck'
      if (deck) pei(control).coins -= 18
      advance(control, { personId: 'pei', id: 'repair' })
      play(branch, ending)
      assert.equal(pei(branch).coins, pei(control).coins)
      const delta = (rows, id, key) => find(branch[rows], id)[key] - find(control[rows], id)[key]
      assert.equal(delta('places', 'ferry', 'prosperity'), deck ? 0 : -5)
      assert.equal(delta('places', 'ferry', 'levee'), route === 'kiln' ? 3 : 0)
      assert.equal(delta('factions', 'wild', 'power'), (deck ? 2 : 6) + (route === 'reed' ? 2 : 0))
      assert.equal(delta('factions', 'boat', 'power'), deck ? 4 : 0)
      assert.equal(delta('factions', 'boat', 'coins'), deck ? 18 : 0)
    }
  }
})
