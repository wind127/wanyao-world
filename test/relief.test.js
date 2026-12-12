import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, advance } from '../src/engine.js'

// Isolate the morning queue from meetings, market trades and other diners.
// Keep the real weather, wage, grain harvest, price update and settlement.
function meal({seed=3876443220,rules=4,hunger=2,coins=[1,1,1,1,1,1],empty=false,invested=0}={}) {
  const w = createWorld(seed,rules)
  const p = w.people.find(q => q.name === '谢闻笛')
  const loc = w.places[0]
  w.people = [p]
  Object.assign(p,{coins:0,hunger,last:w.day+1,place:loc.id,invested})
  if (w.market) w.market.lastDay = w.day+1
  w.factions.forEach((f,i) => { f.coins = coins[i] })
  if (empty) w.water = 100
  Object.assign(loc,empty ? {price:2,levee:0,food:0} : {price:8,levee:3,food:40})
  const relations = {...p.relations}
  const events = advance(w)
  assert.deepEqual(events,[])
  assert.deepEqual(p.relations,relations)
  return { p, food:loc.food, balances:w.factions.map(f => f.coins), rng:w.rng }
}

test('连饿两日还差两文，自己、本势力、别家余钱合付；实扣一餐，不添随机数', () => {
  const coins = [0,0,0,24,1,0]
  const hungry = meal({hunger:0,coins})
  const paid = meal({coins})
  assert.equal(hungry.p.relief,undefined)
  assert.equal(hungry.p.hunger,1)
  assert.equal(paid.rng,hungry.rng)
  assert.equal(paid.p.hunger,1)
  assert.equal(paid.food,hungry.food-1)
  assert.equal(paid.p.coins,0)
  assert.deepEqual(paid.balances,[0,0,0,23,0,0])
  assert.deepEqual(paid.p.relief,{day:2,place:'gorge',price:8,self:6,aid:2})
  assert.equal(hungry.p.coins,paid.p.relief.self)
})

test('刚吃上一顿也能续领，避免在缺食与恢复中往复',()=>{
  const paid=meal({hunger:1,coins:[0,0,0,24,1,0]})
  assert.equal(paid.p.hunger,0)
  assert.equal(paid.p.relief.aid,2)
  assert.equal(paid.p.relief.self,6)
  assert.deepEqual(paid.balances,[0,0,0,23,0,0])
})

test('前两轮巡检中出现过持续一周以上饥饿的六个世界逐日回归',()=>{
  for(const seed of [1751365731,1905241160,3876443220,336690034,1401822147,2465668345]){
    const w=createWorld(seed),streak=new Map()
    while(w.day<360){
      advance(w)
      for(const p of w.people){
        const n=p.hunger?(streak.get(p.id)??0)+1:0
        assert.ok(n<=7,seed+' '+p.name+' 第'+w.day+'日')
        streak.set(p.id,n)
      }
    }
  }
})

test('数家公帑共同凑足差额，差最后一文时各家都不扣钱', () => {
  const seed = 7321
  const coins = [0,0,1,0,1,0]
  const short = meal({seed,coins})
  assert.equal(short.p.relief,undefined)
  assert.deepEqual(short.balances,coins)
  assert.equal(short.p.coins,5)
  assert.equal(short.p.hunger,3)
  const paid = meal({seed,coins:[1,0,1,0,1,0]})
  assert.deepEqual(paid.balances,[0,0,0,0,0,0])
  assert.equal(paid.p.relief.aid,3)
  assert.equal(paid.p.relief.self+paid.p.relief.aid,paid.p.relief.price)
  assert.equal(paid.food,short.food-1)
  assert.equal(paid.p.hunger,1)
  assert.equal(paid.rng,short.rng)
})

test('本地断粮不能合付，储蓄能自救或单家能出全款时仍走原机制', () => {
  const empty = meal({seed:20261212,empty:true})
  assert.equal(empty.food,0)
  assert.equal(empty.p.hunger,3)
  assert.equal(empty.p.relief,undefined)
  assert.deepEqual(empty.balances,[1,1,1,1,1,1])
  const saved = meal({invested:2})
  assert.equal(saved.p.drawn,2)
  const full = meal({coins:[0,0,0,26,1,0]})
  assert.deepEqual(full.balances,[0,0,0,18,1,0])
  for (const {p} of [saved,full]) {
    assert.equal(p.hunger,1)
    assert.equal(p.relief,undefined)
  }
})

test('规则一至三同样短缺时保持旧结算与原有字段', () => {
  for (const rules of [1,2,3]) {
    const {p,balances} = meal({rules})
    assert.equal('relief' in p,false)
    assert.equal(p.hunger,3)
    assert.equal(p.coins,6)
    assert.deepEqual(balances,[1,1,1,1,1,1])
  }
})
