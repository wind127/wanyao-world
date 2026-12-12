import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, advance, choices } from '../src/engine.js'

const person = (w, id) => w.people.find(p => p.id === id)
const place = (w, id) => w.places.find(p => p.id === id)
const saved = w => JSON.parse(JSON.stringify(w))
const inRange = (x, min, max) => Number.isInteger(x) && x >= min && x <= max

test('百人有名有姓有各自的愿望和隐情，七地相通，六方势力均有人', () => {
  const w = createWorld()
  for (const key of ['id', 'name', 'goal', 'secret']) {
    assert.equal(new Set(w.people.map(p => p[key])).size, 100)
    assert.ok(w.people.every(p => p[key]))
  }
  assert.equal(w.people.filter(p => p.kind === '妖').length, 40)
  assert.equal(w.people.filter(p => p.kind === '人').length, 60)
  assert.equal(w.factions.length, 6)
  assert.ok(w.factions.every(f => w.people.some(p => p.faction === f.id)))
  assert.equal(w.places.length, 7)
  const visited = new Set(['ferry'])
  for (const id of visited) for (const to of place(w, id).roads) {
    visited.add(to)
    assert.ok(place(w, to).roads.includes(id))
  }
  assert.equal(visited.size, 7)
  assert.equal(w.events[0].title, '顺风船捎来救急粮')
  assert.ok(w.events[0].actors.includes('pei'))
  assert.ok(!w.people.some(p => p.name === '白守川'))
})

test('同种子逐帧复现，读选项不消耗随机数，JSON 续玩与不停机相同', () => {
  const live = createWorld(13)
  assert.notDeepEqual(live.events, createWorld(14).events)
  const twin = createWorld(13)
  for (let day = 1; day <= 60; day++) {
    for (const p of live.people.slice(0, 4)) choices(live, p.id)
    assert.deepEqual(advance(live), advance(twin))
  }
  const restored = saved(live)
  for (let day = 1; day <= 90; day++) {
    const id = live.people[day].id
    const action = day % 4 === 0 ? { personId: id, id: choices(live, id).at(-1).id } : null
    assert.deepEqual(advance(restored, action), advance(live, action))
  }
  assert.deepEqual(live, restored)
})

test('所有人物均能执行显式给出的行动，移动不被当日自主行为覆盖', () => {
  const base = createWorld()
  const keys = new Set()
  for (const p of base.people) {
    const options = choices(base, p.id)
    assert.ok(options.some(o => o.id === 'work'))
    assert.ok(options.some(o => o.id === 'skill'))
    for (const { id, label, detail } of options) {
      assert.ok(label && detail)
      keys.add(id)
      const w = structuredClone(base)
      const turns = advance(w, { personId: p.id, id })
      const a = person(w, p.id)
      const events = turns.filter(e => e.actors.includes(p.id))
      assert.equal(events.length, 1)
      const [e] = events
      assert.ok(e.player)
      assert.equal(e.actors[0], p.id)
      assert.equal(e.place, id.startsWith('move-') ? id.slice(5) : p.place)
      assert.equal(a.place, e.place)
      assert.ok(a.memories.includes(e))
      assert.ok(inRange(e.title.length, 8, 16), e.title)
      if (id === 'work') assert.ok(a.coins > p.coins)
      if (id === 'repair') assert.ok(place(w, p.place).levee > 0)
      if (id === 'visit' || id === 'peace') {
        const b = e.actors[1]
        assert.ok(a.relations[b] >= (p.relations[b] || 0))
      }
    }
  }
  for (const id of ['work', 'skill', 'trade', 'repair', 'help', 'peace', 'visit']) assert.ok(keys.has(id))
})

test('不足额或不可达的行动被拒绝，时间和随机数不变', () => {
  const w = createWorld()
  person(w, 'pei').coins = 7
  place(w, 'ferry').food = 3
  w.factions.find(f => f.id === 'boat').coins = 0
  const before = saved(w)
  assert.deepEqual(choices(w, '没人'), [])
  for (const id of ['help', 'move-ridge', 'trade', 'skill', 'missing']) {
    assert.throws(() => advance(w, { personId: 'pei', id }), RangeError)
  }
  assert.throws(() => advance(w, { personId: 'unknown', id: 'work' }), RangeError)
  assert.deepEqual(w, before)
})

test('连续扮演同一人，心愿达成进度满百也会兑现', () => {
  const world = createWorld()
  const p = person(world, 'pei')
  const grants = []
  for (let i = 0; i < 18; i++) {
    const [e] = advance(world, { personId: p.id, id: 'work' })
    if (e.text.includes('三十六文')) grants.push(e.id)
    assert.ok(inRange(p.progress, 0, 99))
  }
  assert.equal(p.wishes, 2)
  assert.equal(p.wishes, grants.length)
})

test('实际的接济记录影响后续行动，同样的关系值不会凭空触发还款', () => {
  const w = createWorld(333)
  const [gift] = advance(w, { personId: 'pei', id: 'help' })
  assert.equal(gift.tag, 'gift')
  const debtor = person(w, gift.actors[1])
  debtor.last = -100
  // Only the recollection of this gift differs between the two timelines.
  const forgot = saved(w)
  person(forgot, debtor.id).memories = debtor.memories.filter(e => e.id !== gift.id)
  const returned = e => e.tag === 'return' && e.actors[0] === debtor.id && e.actors[1] === 'pei'
  assert.ok(advance(w).some(returned))
  assert.ok(!advance(forgot).some(returned))
})

test('多年无人干预也能演化，保留四十五日档案，物资、关系和事件有界', () => {
  const tags = new Set()
  const kinds = new Set()
  const weather = new Set()
  for (const seed of [7321, 0, 98765]) {
    const w = createWorld(seed)
    let serial = w.serial
    for (let day = 2; day <= 1081; day++) {
      const today = advance(w)
      assert.equal(w.day, day)
      assert.ok(inRange(today.length, 8, 16))
      assert.ok(inRange(w.water, 0, 100))
      weather.add(w.weather)
      const participants = new Set()
      for (const e of today) {
        assert.equal(e.id, 'e' + ++serial)
        assert.equal(e.day, w.day)
        assert.equal(e.water, w.water)
        assert.ok(inRange(e.weight, 1, 5) && inRange(e.title.length, 8, 16), e.title)
        assert.ok(!/undefined|null|NaN/.test(e.text))
        assert.ok(place(w, e.place))
        for (const id of e.actors) {
          assert.equal(person(w, id).place, e.place)
          assert.ok(!participants.has(id))
          participants.add(id)
        }
        tags.add(e.tag)
        kinds.add(e.kind)
      }
      assert.ok(w.places.every(l => inRange(l.prosperity, 0, 100) && l.food >= 0 && inRange(l.price, 2, 8)))
      assert.ok(w.factions.every(f => inRange(f.power, 0, 100) && f.coins >= 0))
      for (const p of w.people) {
        assert.ok(p.coins >= 0 && Number.isInteger(p.coins))
        assert.ok(p.memories.length <= 12)
        if (p.ally) assert.equal(person(w, p.ally).ally, p.id)
        if (p.partner) {
          assert.ok(!p.lead && p.age >= 18)
          assert.equal(person(w, p.partner).partner, p.id)
        }
        if (day % 90 === 0) assert.ok(Object.values(p.relations).every(x => inRange(x, -100, 100)))
      }
    }
    assert.equal(new Set(w.events.map(e => e.day)).size, 45)
    assert.equal(w.events[0].day, w.day - 44)
    assert.ok(Buffer.byteLength(JSON.stringify(w)) < 1_000_000)
    assert.ok(w.people.every(a => a.memories.length && a.wishes > 0))
  }
  for (const tag of ['pact', 'breach', 'love', 'gift', 'return', 'peace', 'wonder']) assert.ok(tags.has(tag))
  assert.equal(kinds.size, 9)
  assert.equal(weather.size, 8)
})
