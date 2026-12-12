import { test } from 'node:test'
import assert from 'node:assert/strict'
import { choices } from '../src/engine.js'
import { LIMIT, start, step, pack, restore } from '../src/session.js'
import { forkBase, compareForks, forkView, forkAction } from '../src/fork.js'

const facts = e => JSON.stringify([e.day,e.place,e.actors,e.recipient,e.kind,e.title,e.text])
const person = (game, id) => game.w.people.find(p => p.id === id)

test('两卷只在次日各做一次决定，兼容三代存档，保留原来的日期、关注与铜铃进度', async () => {
  for (const version of ['lujiang/1', 'lujiang/2', 'lujiang/3', 'lujiang/4']) {
    const game = start(783,version)
    game.stars = ['zhi','hu']
    game.role = 'zhi'
    step(game,'bell','bowl')
    step(game,'bell','listen')
    const original = structuredClone(game)
    const r = compareForks(game,{personId:'shi',left:'work',right:'watch',days:30})
    assert.deepEqual(game,original)
    assert.equal(r.day,3)
    assert.equal(r.end,33)
    const page = {fork:{result:r}}
    for (const side of ['left','right']) {
      const branch = r[side]
      const picked = await forkAction(game,page,side)
      assert.equal(picked,branch.game)
      assert.equal(branch.first.day,4)
      assert.equal(branch.final.coins,person(picked,'shi').coins)
      const direct = restore(pack(game))
      direct.role = side==='left' ? 'shi' : ''
      if (direct.role) step(direct,direct.role,'work')
      while (direct.w.day<r.end) step(direct)
      assert.deepEqual(picked,direct)
      assert.deepEqual(restore(pack(picked)),picked)
      assert.deepEqual(picked.bells,game.bells)
    }
    step(r.left.game)
    r.left.game.stars.push('shi')
    r.left.game.w.people[0].relations.shi = -99
    assert.equal(r.right.game.w.day,33)
    assert.deepEqual(r.right.game.stars,game.stars)
    assert.deepEqual(game,original)
  }
})

test('跨快照从旧日另选道路，当时的可选项和全套档案均与逐日重放一致', () => {
  const game = start(135)
  step(game,'pei','work')
  while (game.w.day<725) step(game)
  const road = choices(game.w,'pei').find(a => a.id.startsWith('move-'))
  step(game,'pei',road.id)
  // Keep Pei in the destination so tomorrow's trip cannot undo the move.
  step(game,'pei','work')
  assert.ok(!choices(game.w,'pei').some(a=>a.id===road.id))
  const before = pack(game)
  const old = forkBase(game,725)
  assert.deepEqual(old,restore(before,725))
  const result = compareForks(game,{day:725,personId:'pei',left:road.id,right:'repair',days:30})
  assert.equal(result.left.first.place,road.id.slice(5))
  for (const { game:branch } of [result.left,result.right]) {
    assert.ok(!branch.actions.some(([day])=>day>726))
    assert.deepEqual(branch,restore(pack(branch)))
  }
  assert.equal(pack(game),before)
  assert.throws(()=>compareForks(game,{left:road.id}),RangeError)
})

test('跨越四十五日的见闻仍可逐条核验，两卷同号事件按事实区分，后话须前后有人相连', () => {
  const game = start()
  const r = compareForks(game,{left:'help',right:'work',days:90})
  assert.equal(r.left.events[0].id,r.right.events[0].id)
  assert.notEqual(facts(r.left.events[0]),facts(r.right.events[0]))
  assert.ok(r.common.events.length)
  assert.equal(r.common.sameRiver,r.left.river.filter((row,i) =>
    row.weather===r.right.river[i].weather && row.water===r.right.river[i].water).length)
  for (const [branch,other] of [[r.left,r.right],[r.right,r.left]]) {
    const all = new Set(other.events.map(facts))
    assert.ok(branch.only.every(e=>!all.has(facts(e))))
    assert.ok(r.common.events.every(e=>all.has(facts(e))))
    assert.equal(branch.only.length+r.common.events.length,branch.events.length)
    assert.equal(branch.events[0].day,r.day+1)
    assert.equal(branch.events.at(-1).day,r.end)
    assert.ok(branch.events.length>branch.game.w.events.length)
    assert.equal(branch.chain[0].via,'pei')
    for (const [i,link] of branch.chain.entries()) {
      assert.ok(branch.only.includes(link.event))
      assert.ok(link.event.actors.includes(link.via))
      if (i>0) {
        const previous = branch.chain[i-1].event
        assert.ok(previous.actors.includes(link.via))
        assert.ok(previous.day<link.event.day)
      }
    }
  }
  const page = {fork:{result:r}}
  const html = forkView(game,page)
  assert.match(html,/无法断定因果/)
  assert.match(html,/接续甲卷/)
  assert.match(html,/接续乙卷/)
  assert.doesNotMatch(html,/undefined|NaN|\[object Object\]/)
})

test('拒绝越界、同项和伪造行动；终卷前只走剩余天数', () => {
  const game = start()
  const before = structuredClone(game)
  for (const args of [{day:0},{day:2},{days:0},{days:1.5},{days:361},
    {personId:'no-one'},{left:'watch'},{left:'not-an-action'},{right:'move-ridge'}]) {
    assert.throws(()=>compareForks(game,args),RangeError)
  }
  assert.deepEqual(game,before)
  // Boundary fixture at the current day; full import of a century is covered
  // by the separate offline browser benchmark.
  const last = start()
  last.w.day=LIMIT-1
  last.years[99]={days:359,count:0,pact:0,breach:0,love:0,player:0,months:[]}
  const result = compareForks(last,{days:360})
  assert.equal(result.days,1)
  assert.equal(result.end,LIMIT)
  assert.equal(last.w.day,LIMIT-1)
  assert.throws(()=>compareForks(result.right.game),RangeError)
})
