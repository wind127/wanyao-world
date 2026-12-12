import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, advance } from '../src/engine.js'
import { decidePlan, initPlans, pursue } from '../src/intent.js'

// Same contract as the engine's recorder. Isolates the plan step from
// consumption, travel, other NPCs and weather for controlled comparisons.
function record(w, kind, place, participants, title, text, weight, player, tag) {
  const e = { id: 'e' + ++w.serial, day: w.day, kind, place, title, text,
    weight, player, tag, actors: participants.map(p => p.id) }
  w.events.push(e)
  for (const p of participants) {
    p.last = w.day
    p.memories.push(e)
  }
  return e
}
function solo() {
  const w = createWorld(7321, 3)
  w.day++
  for (const p of w.people) p.plan.ready = 200
  w.people[0].plan.ready = w.day
  return w
}

test('旧版推演不会创建或执行自主打算', () => {
  for (const rules of [1, 2]) {
    const w = createWorld(17, rules)
    const before = structuredClone(w)
    initPlans(w)
    assert.deepEqual(pursue(w, record), [])
    assert.deepEqual(w, before)
    assert.ok(w.people.every(p => !p.plan))
  }
})

test('同一人同一日仅改变性情，行动、帮工和花费随之改变', () => {
  const w = solo()
  const p = w.people[0]
  const before = structuredClone(w)
  assert.deepEqual(decidePlan(w, p), decidePlan(w, p))
  assert.deepEqual(w, before)
  const generous = { bold: false, generous: true, trait: '厚道' }
  const bold = { bold: true, generous: false, trait: '好强' }
  const turn = traits => {
    const branch = structuredClone(w)
    const actor = Object.assign(branch.people[0], traits)
    const decision = decidePlan(branch, actor)
    const [e] = pursue(branch, record)
    assert.equal(e.arc.method, decision.method)
    assert.equal(e.arc.cost, p.coins - actor.coins)
    assert.equal(e.actors[1] || '', decision.companion)
    assert.equal(branch.rng, w.rng)
    return { branch, decision, e }
  }
  const a = turn(generous), b = turn(bold)
  assert.notEqual(a.decision.method, b.decision.method)
  assert.ok(a.e.actors.length === 2 && b.e.actors.length === 1)
  assert.ok(a.decision.cost < b.decision.cost)
  const peer = a.e.actors[1]
  const coins = world => world.people.find(q => q.id === peer).coins
  assert.equal(coins(a.branch) - coins(w), 2)
  assert.equal(coins(b.branch), coins(w))
})

test('穷困者以工抵料，同伴不能同时在别处或重复出场', () => {
  const w = solo()
  const p = w.people[0]
  Object.assign(p, { coins: 0, hunger: 1 })
  const first = pursue(w, record)
  assert.equal(first[0].arc.method, 'labor')
  assert.equal(first[0].arc.cost, 0)
  assert.equal(p.coins, 0)
  w.day = p.plan.ready
  for (const q of w.people) if (q.id !== p.id && q.place === p.place) q.last = w.day
  const [middle] = pursue(w, record)
  assert.deepEqual(middle.actors, [p.id])
  assert.equal(middle.arc.previous, first[0].id)
  assert.equal(middle.arc.method, 'patch')
  assert.equal(p.coins, 0)
  assert.equal(pursue(w, record).length, 0)
})

test('事件名额、公开状态与居民顺序不受候选排序影响', () => {
  for (const limit of [0, 1, 2, 10]) {
    const w = solo()
    for (const p of w.people) p.plan.ready = w.day
    const roster = w.people.map(p => p.id)
    const events = pursue(w, record, limit)
    assert.equal(events.length, Math.min(limit, 2))
    const ids = events.flatMap(e => e.actors)
    assert.equal(ids.length, new Set(ids).size)
    assert.deepEqual(w.people.map(p => p.id), roster)
    for (const e of events) {
      const p = w.people.find(person => person.id === e.actors[0])
      assert.equal(e.arc.id, p.plan.id)
      assert.equal(e.arc.reason, p.plan.reason)
      assert.equal(e.arc.label, p.plan.label)
      assert.equal(e.arc.kind, p.plan.kind)
      assert.equal(e.arc.stage, p.plan.stage)
      assert.equal(e.id, p.plan.previous)
    }
  }
})

test('每条线有真实代价，前段投入、陌生水情和中途搬迁能改变结果', () => {
  const w = solo()
  const p = w.people[0]
  const old = p.coins
  const [opening] = pursue(w, record)
  w.day = p.plan.ready
  const [middle] = pursue(w, record)
  const invested = opening.arc.cost + middle.arc.cost
  assert.ok(invested > 0)
  assert.equal(old - p.coins, invested)
  assert.equal(p.plan.spent, invested)
  w.day = p.plan.ready
  const hard = structuredClone(w)
  hard.water = 99
  const unlucky = hard.people[0]
  unlucky.place = 'town'
  unlucky.hunger = 2
  unlucky.plan.prep = 0
  w.water = 50
  p.plan.prep = 8
  const [good] = pursue(w, record)
  const [bad] = pursue(hard, record)
  assert.equal(good.arc.outcome, 'done')
  assert.equal(bad.arc.outcome, 'lost')
  assert.equal(bad.arc.id, good.arc.id)
  assert.equal(bad.arc.previous, middle.id)
  assert.ok(p.progress > unlucky.progress)
  assert.ok(p.coins > unlucky.coins)
  assert.ok(unlucky.coins === old - invested)
  assert.equal(unlucky.plan.ready > hard.day, true)
})

test('连续一年，五类计划可追溯，百人中的绝大多数能亲自走完三段', () => {
  const w = createWorld(7321, 3)
  const history = new Map(), topics = new Set(), completed = new Set(), outcomes = new Set()
  for (let i = 2; i <= 360; i++) {
    const events = advance(w)
    const arcs = events.filter(e => e.tag === 'plan')
    assert.ok(arcs.length <= 2)
    for (const e of arcs) {
      const { id, stage, kind, previous, reason, outcome } = e.arc
      const prev = history.get(id)
      assert.equal(previous, prev?.id || '')
      assert.equal(stage, (prev?.arc.stage || 0) + 1)
      assert.ok(e.title.length >= 8 && e.title.length <= 16, e.title)
      assert.ok(!/undefined|null|NaN/.test(e.text))
      assert.ok(reason && e.arc.label)
      assert.ok(e.weight >= 2 && e.weight <= 4)
      assert.ok(e.actors.every(id => w.people.find(p => p.id === id).place === e.place))
      if (prev) {
        assert.equal(prev.actors[0], e.actors[0])
        assert.equal(prev.arc.kind, kind)
        assert.equal(prev.arc.label, e.arc.label)
        assert.ok(e.day > prev.day)
      }
      if (stage < 3) assert.equal(outcome, 'open')
      else {
        assert.equal(stage, 3)
        assert.ok(['done', 'lost'].includes(outcome))
        completed.add(e.actors[0])
      }
      history.set(id, e)
      topics.add(kind)
      outcomes.add(outcome)
    }
  }
  assert.ok(completed.size >= 90)
  assert.equal(topics.size, 5)
  assert.equal(outcomes.size, 3)
})
