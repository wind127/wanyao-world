import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, advance } from '../src/engine.js'
import { decidePlan } from '../src/intent.js'
import { initSocial, afterDay, affinity, startingMind } from '../src/social.js'
import { chapter } from '../src/story.js'

const byId = (w,id) => w.people.find(p => p.id === id)
const opposite = {family:'family', mentor:'student', student:'mentor', circle:'circle'}

function checkEdges(w) {
  for (const p of w.people) {
    const keys = new Set(p.network.map(t => t.id))
    assert.equal(keys.size, p.network.length)
    assert.ok(!keys.has(p.id))
    assert.ok(p.network.filter(t => t.kind === 'circle').length <= 3)
    assert.ok(p.network.length <= 7)
    for (const t of p.network) {
      const q = byId(w,t.id)
      const back = q.network.find(r => r.id === p.id)
      assert.equal(back.kind, opposite[t.kind])
      assert.equal(back.eventId, t.eventId)
      if (t.kind !== 'circle') assert.notEqual(p.partner, q.id)
      if (t.kind === 'mentor') assert.ok(q.age >= p.age + 8)
    }
  }
}

test('旧规则不添心理、关系网或新随机数，第四版开局人脉双向可查', () => {
  for (const rules of [1,2,3]) {
    const w = createWorld(7321,rules)
    const before = structuredClone(w)
    initSocial(w)
    afterDay(w,w.events)
    assert.deepEqual(w,before)
    assert.ok(w.people.every(p => !p.network && !p.mind && !affinity(p,'pei')))
    if (rules === 3) {
      for (const p of w.people) assert.deepEqual(decidePlan(w,p),
        decidePlan(w,p,{mind:false,network:false,rumors:false}))
    }
  }
  const w = createWorld(7321,4)
  const rng = w.rng
  initSocial(w)
  assert.equal(w.rng,rng)
  checkEdges(w)
  assert.deepEqual(new Set(w.people.flatMap(p=>p.network.map(t=>t.kind))), new Set(Object.keys(opposite)))
  for (const p of w.people) {
    assert.deepEqual(p.mind,startingMind(p))
    assert.deepEqual(decidePlan(w,p),decidePlan(w,p,{mind:false}))
  }
})

// The only inputs that differ between paired decisions are the lessons
// learned. Prices, wealth, skill, location and original personality stand still.
function scenario() {
  const w = createWorld(7321,4)
  initSocial(w)
  const [p, q] = w.people
  const day = (tag,actors,extra={}) => {
    const e = {id:'e'+ ++w.serial, day:++w.day, title:'渡头记事', actors:actors.map(x=>x.id), tag, ...extra}
    afterDay(w,[e])
    return e
  }
  return {w,p,q,day}
}

test('同一处境下，受助后肯请帮工，周转失灵后保守，卖货有成后愿意抢先', () => {
  const {w,p,q,day} = scenario()
  const original = decidePlan(w,p)
  assert.equal(original.method,'steady')
  day('gift',[q,p])
  const gift = day('gift',[q,p])
  const changed = decidePlan(w,p)
  assert.equal(changed.method,'share')
  assert.ok(changed.companion && changed.cost > original.cost)
  assert.equal(p.turns.at(-1).eventId,gift.id)
  assert.deepEqual(decidePlan(w,p,{mind:false}), original)
  for (let i=0;i<3;i++) day('business',[p],{deal:{type:'bankrupt',lender:q.id}})
  assert.equal(decidePlan(w,p).method,'steady')
  assert.ok(p.mind.fear > startingMind(p).fear)
  assert.ok(q.mind.fear > startingMind(q).fear)
  const other = scenario()
  for (let i=0;i<4;i++) other.day('business',[other.p],{deal:{type:'retail'}})
  assert.equal(decidePlan(other.w,other.p).method,'rush')
  other.p.coins = 1
  assert.equal(decidePlan(other.w,other.p).cost,0)
})

test('失败加深执念，能回头重试同一件活，办成之后才释怀', () => {
  const {w,p,day} = scenario()
  Object.assign(p.plan,{kind:'craft',index:0,label:'修一片旧帆',number:1,stage:3,outcome:'lost'})
  for (let i=0;i<4;i++) day('plan',[p],{arc:{stage:3,outcome:'lost'}})
  const d = decidePlan(w,p)
  assert.equal(d.label,p.plan.label)
  assert.match(d.reason,/上回没办成/)
  assert.notEqual(decidePlan(w,p,{mind:false}).reason,d.reason)
  const prior = p.mind.resolve
  day('plan',[p],{arc:{stage:3,outcome:'done'}})
  assert.ok(p.mind.resolve < prior)
})

function shortlist(w,p,a,b) {
  w.day++
  Object.assign(p.plan,{stage:1,site:p.place,helper:'',number:1})
  for (const q of w.people) q.last = w.day
  p.last = 0
  p.ally = p.partner = null
  for (const q of [a,b]) {
    Object.assign(q, {place:p.place,last:0,coins:40,role:'村民',faction:p.faction})
    q.relations[p.id] = p.relations[q.id] = q===a ? 0 : 16
  }
}

test('义亲、师徒、同行在同地可以改变搭档，不能越过出勤约束', () => {
  for (const kind of Object.keys(opposite)) {
    const {w} = scenario()
    const p = w.people.find(p=>p.network.some(t=>t.kind===kind))
    const a = byId(w,p.network.find(t=>t.kind===kind).id)
    const b = w.people.find(b=>b!==p && !affinity(p,b.id))
    shortlist(w,p,a,b)
    assert.equal(decidePlan(w,p).companion,a.id)
    assert.equal(decidePlan(w,p,{network:false}).companion,b.id)
    a.last = w.day
    assert.equal(decidePlan(w,p).companion,b.id)
    a.last = 0
    a.place = 'elsewhere'
    assert.equal(decidePlan(w,p).companion,b.id)
  }
})

test('一跳口碑带来介绍和避嫌，背约覆盖旧赞誉，关系与随机游标不动', () => {
  const {w,day} = scenario()
  const p = w.people.find(p=>p.network.some(t=>t.kind==='family'))
  const via = byId(w,p.network.find(t=>t.kind==='family').id)
  const [a,b] = w.people.filter(q => q.place===p.place && q!==p && !affinity(p,q.id))
  shortlist(w,p,a,b)
  const bonds = structuredClone(p.relations)
  const rng = w.rng
  const good = day('gift',[a,via])
  shortlist(w,p,a,b)
  assert.deepEqual(p.relations,bonds)
  assert.equal(decidePlan(w,p).companion,a.id)
  assert.equal(decidePlan(w,p,{rumors:false}).companion,b.id)
  assert.ok(w.people.every(q => !q.ripples.length || via.network.some(t => t.id===q.id)))
  assert.equal(p.ripples.at(-1).eventId,good.id)
  const trouble = day('breach',[a,via])
  shortlist(w,p,a,b)
  a.relations[p.id] = p.relations[a.id] = 30
  assert.equal(decidePlan(w,p).companion,b.id)
  assert.equal(decidePlan(w,p,{rumors:false}).companion,a.id)
  assert.ok(affinity(p,a.id)<0)
  assert.equal(p.ripples.length,1)
  assert.equal(p.ripples[0].eventId,trouble.id)
  assert.equal(w.rng,rng)
})

test('一年内心理、口碑、决策依据能追溯到确切记录，序列化续演不丢人脉', () => {
  const w = createWorld(7321,4)
  const events = new Map(w.events.map(e=>[e.id,e]))
  const influences = new Set()
  const verify = change => {
    const source = events.get(change.eventId)
    assert.equal(source.day,change.day)
    if (change.title) assert.equal(source.title,change.title)
    return source
  }
  for (let i=2;i<=360;i++) {
    for (const e of advance(w)) {
      const cause = e.arc?.influence
      if (cause) {
        influences.add(cause.type)
        if (cause.day) assert.ok(verify(cause).day<e.day)
        else assert.equal(cause.eventId,'')
      }
      events.set(e.id,e)
    }
    if (i%30) continue
    checkEdges(w)
    for (const p of w.people) {
      assert.ok(p.turns.length<=3 && p.ripples.length<=3)
      assert.ok(Object.values(p.mind).every(n=>Number.isInteger(n) && n>=0 && n<=100))
      for (const t of p.turns) {
        verify(t)
        assert.ok(t.before!==t.after && t.key in p.mind)
      }
      for (const r of p.ripples) {
        const e = verify(r)
        const actors = [...e.actors,e.recipient,e.deal?.counterparty]
        assert.ok(actors.includes(r.via) && actors.includes(r.target))
        assert.ok(r.via!==r.target && r.target!==p.id && p.id!==r.via)
      }
    }
  }
  assert.ok(influences.has('rumor') && influences.has('mind'))
  const loaded = JSON.parse(JSON.stringify(w))
  for (let i=0;i<10;i++) assert.deepEqual(advance(w),advance(loaded))
  assert.deepEqual(loaded,w)
})

test('买卖、雇佣与债务话本保留原始付款方向，旧契与清账能对读', () => {
  const w = createWorld(7321,4)
  const [p,q] = w.people
  const asset = w.market.assets[0]
  const loan = {id:'source',day:2,place:p.home,actors:[p.id,q.id],title:'旧契',text:'从邻居处借了一笔钱。',
    tag:'business',deal:{type:'borrow',borrower:p.id,lender:q.id,due:14},weight:5}
  for (const type of ['buy','sell','hire','job','produce','retail','borrow','repay','default','bankrupt']) {
    const e = {...loan,id:'settle',day:14,text:'这笔款项已经记入旧账。',deal:{...loan.deal,type,asset:asset.id}}
    const paid = ['repay','default','bankrupt'].includes(type)
    if (paid) e.actors = [p.id]
    w.day = 14
    w.events = [loan,e]
    const story = chapter(w)
    assert.ok(story.paragraphs.includes(e.text))
    assert.doesNotMatch(story.paragraphs.join(''),/@|undefined|null/)
    assert.deepEqual(story.events,paid ? [e,loan] : [e])
    asset.owner = w.people[3].id
    w.day += 29
    assert.deepEqual(chapter(w,14),story)
  }
})
