import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { restore, start, pack, step, rewind, history } from '../src/session.js'
import { compareForks } from '../src/fork.js'
import * as engine from '../src/engine.js'
import * as commerce from '../src/commerce.js'
import * as intent from '../src/intent.js'
import { BASE, digest, judge, plans } from '../eval/lib/core.js'
import { auditBooks } from '../eval/lib/market.js'
import { society, network } from '../eval/lib/society.js'
import { surveySeeds } from '../eval/lib/sweep.js'
import { evaluate as world } from '../eval/lib/world.js'
import { labView } from '../src/lab.js'

test('同样记得一笔接济，主动回访要等同地且有余钱，清掉记忆依然不能还',()=>{
  const w=engine.createWorld(7321)
  const [gift]=engine.advance(w,{personId:'pei',id:'help'})
  const id=gift.actors[1]
  const who=g=>g.people.find(p=>p.id===id)
  assert.equal(who(w).visitUntil,20)
  const passive=structuredClone(w),forgotten=structuredClone(w)
  delete who(passive).visitUntil
  who(forgotten).memories=who(forgotten).memories.filter(e=>e.id!==gift.id)
  const trace=g=>{
    while(g.day<20){
      const out=engine.advance(g)
      const reply=out.find(e=>e.actors.includes(id)&&e.actors.includes('pei')&&['gift','return'].includes(e.tag))
      if(reply)return [reply.tag,reply.day]
    }
    return null
  }
  assert.deepEqual(trace(w),['return',4])
  assert.equal(trace(passive),null)
  assert.equal(trace(forgotten),null)
})

test('渡头粉铺示例能交割、付薪、售货和清偿，预演原卷保留未还借据',async()=>{
  const text=await readFile(new URL('../docs/ferry-shop.json',import.meta.url),'utf8')
  const g=restore(text)
  const events=g.lives.pei.filter(e=>e.player)
  assert.equal(pack(g),text.trim())
  assert.deepEqual(events.map(e=>[e.deal.type,e.deal.amount]),[['buy',73],['hire',5],['retail',35],['borrow',36]])
  assert.equal(events[1].deal.bill,15)
  assert.equal(events[1].deal.units,5)
  const loan=g.w.market.loans.find(l=>l.borrower==='pei')
  assert.deepEqual([loan.lender,loan.amount,loan.due],['shi',39,17])
  const pair=compareForks(g,{left:'biz-repay',right:'watch',days:12})
  assert.equal(pair.left.first.debt,0)
  assert.equal(pair.right.first.debt,39)
  assert.equal(pair.right.final.debt,0)
  assert.match(labView(pair.right.game,{arg:'pei',focus:'estate'}),/偿付 39 文/)
  assert.equal(pair.left.first.assets,2)
  assert.equal(commerce.bookValue(pair.left.game.w,pair.left.game.w.people[0]),pair.left.final.net)
  assert.equal(g.w.market.loans[0].amount,39)
  assert.equal(pack(g),text.trim())
})

test('快速组补足八个灾日，保留前120天全部观测，短期结果和主组实验分别可查',async()=>{
  const {samples}=await world({engine,seeds:[7321,0],days:120})
  assert.ok(samples.every(s=>s.days===120&&s.wealth.at(-1).day===120&&s.disasters.length===8))
  for(const sample of samples){
    const w=engine.createWorld(sample.seed)
    const shocks=[]
    while(w.day<120){
      engine.advance(w)
      if((w.water<24||w.water>77)&&w.day-(shocks.at(-1)??-20)>=14)shocks.push(w.day)
    }
    assert.deepEqual(sample.disasters.filter(e=>e.day<=120).map(e=>e.day),shocks)
    assert.ok(sample.disasters.every(e=>e.repair-e.work===e.delta))
    assert.equal(sample.disasters.reduce((a,e)=>a+e.delta,0),sample.extraFood)
  }
})

test('2.0 冻结快照能重听铜铃，继续一月也不混入 3.0 的资产和关系',async()=>{
  const {from,fixtures}=JSON.parse(await readFile(new URL('../eval/fixtures-20.json',import.meta.url),'utf8'))
  assert.equal(from,BASE)
  const fixture=fixtures.find(f=>f.save.day===765)
  const g=restore(JSON.stringify(fixture.save))
  assert.equal(g.w.rules,3)
  assert.ok(g.lives)
  assert.equal(g.series,undefined)
  assert.equal(g.w.market,undefined)
  assert.equal(g.w.people[0].mind,undefined)
  assert.equal(digest([g.w,g.years,g.bells]),fixture.signature)
  const old=history(g,703)
  assert.deepEqual(old,restore(pack(g),old.day).w)
  for(let i=0;i<30;i++)step(g)
  assert.equal(digest([g.w,g.years,g.bells]),fixture.nextMonth)
})

test('跨两年存档回溯只取已发生的月度快照，改写分支不污染原卷',()=>{
  const g=start(42)
  while(g.w.day<812)step(g)
  const earlier=rewind(g,760)
  assert.deepEqual(earlier.series,restore(pack(g),760).series)
  assert.equal(earlier.series.at(-1).day,750)
  earlier.series[1].power[0]=-1
  assert.ok(g.series[1].power[0]>=0)
})

test('伪造产权、库存、公账、借据和网络关系会触发评测',()=>{
  const g=start()
  const {w}=g
  assert.deepEqual(auditBooks(w,commerce,g.series[0]),[])
  const log=new Map(w.events.map(e=>[e.id,e]))
  assert.equal(network(w,log).bad,0)
  w.market.assets[0].owner='ghost'
  w.market.assets[1].stock++
  w.market.stats.wages+=2
  w.market.loans.push({id:'forged',borrower:'pei',lender:'pei',due:1,principal:10,amount:9})
  g.series[0].net++
  assert.ok(auditBooks(w,commerce,g.series[0]).length>=5)
  w.people[0].network.push({id:'ghost',kind:'student',day:0,eventId:''})
  assert.ok(network(w,log).bad>0)
})

test('关闭消融开关后机制指标能识别失效，抽样与留出种子不重合',async()=>{
  const flat={decidePlan:(w,p)=>intent.decidePlan(w,p)}
  const result=await society({engine,intent:flat,seeds:[7321],days:45})
  assert.deepEqual(judge(result.checks).filter(x=>!x.pass).map(x=>x.id).filter(id=>id!=='society.living'),
    ['society.mind','society.network','society.rumor'])
  const all=[...surveySeeds(),...plans.full.seeds,...plans.holdout.seeds]
  assert.equal(new Set(all).size,1012)
})
