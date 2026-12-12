import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { judge, count, comparable, digest, plans, ROOT, BASE } from '../eval/lib/core.js'
import { start, restore, pack, step, history } from '../src/session.js'
import { advance, createWorld } from '../src/engine.js'
import { evaluate as narrative } from '../eval/lib/narrative.js'
import * as engine from '../src/engine.js'
import * as story from '../src/story.js'
import * as bell from '../src/bell.js'

const m={id:'world.bounds',label:'越界',value:0,op:'==',unit:'项',limit:0,severity:'hard',note:'逐日核对'}
test('评测拒绝重复或空指标、非有限值和不同口径，不允许观察项掩盖未过门槛',()=>{
  for (const rows of [[],[m,m],[{...m,value:NaN}],[{...m,op:'='}],[{...m,severity:'soft'}],[{...m,limit:undefined}]]){
    assert.throws(()=>judge(rows))
  }
  const checks=judge([m,{...m,id:'story.warn',value:9,op:'<=',severity:'watch'},
    {...m,id:'ui.focus',value:1,op:'>=',limit:2,severity:'quality'}])
  assert.deepEqual(count(checks),{passed:1,total:2,failed:['ui.focus'],watches:1})
  assert.equal(count(judge([{...m,value:1}])).passed,0)
  const spec={evaluator:'a',plan:plans.full,checks}
  comparable(spec,{...spec,checks:checks.map(c=>({...c,value:c.value+1}))})
  assert.throws(()=>comparable(spec,{...spec,plan:plans.quick}))
  assert.throws(()=>comparable(spec,{...spec,checks:checks.map(c=>({...c,limit:4}))}))
  assert.equal(plans.full.seeds.filter(s=>plans.holdout.seeds.includes(s)).length,0)
})

test('负向对照能抓住伪造报头和去掉取材之后完全重复的正文',async()=>{
  const faulty={...story,
    edition(...args){return {...story.edition(...args),headline:'张冠李戴'}},
    chapter(...args){
      const p=story.chapter(...args)
      return {...p,paragraphs:['这是故意写来重复的一句话。',...p.events.map(e=>e.text)]}
    }}
  const {checks}=await narrative({story:faulty,engine,bell,seeds:[7321],days:45})
  for(const id of ['story.news','story.observerRepeat','story.roleRepeat','story.workRepeat']){
    assert.equal(judge(checks).find(c=>c.id===id).pass,false,id)
  }
})

test('1.0 金样本按原规则续玩，查阅快照之前的日期也保留旧规则',async()=>{
  const {fixtures,from}=JSON.parse(await readFile(join(ROOT,'eval','fixtures.json'),'utf8'))
  assert.equal(from,BASE)
  const ref=fixtures.find(f=>f.save.day===765)
  const game=restore(JSON.stringify(ref.save))
  assert.equal(game.w.rules,undefined)
  assert.equal(digest([game.w,game.years,game.bells]),ref.signature)
  const past=history(game,701)
  const expect=restore(JSON.stringify(ref.save),past.day)
  assert.deepEqual(past,expect.w)
  for(let i=0;i<30;i++)step(game)
  assert.equal(digest([game.w,game.years,game.bells]),ref.nextMonth)
  assert.equal(JSON.parse(pack(game)).version,'lujiang/1')
  assert.equal(JSON.parse(pack(start())).version,'lujiang/2')
})

test('1.1 的十年回放与优化前的世界和年鉴逐字段一致',()=>{
  // Reference captured before grouping residents and pruning the event prefix.
  const game=start(7321)
  while(game.w.day<3600)step(game)
  assert.equal(digest([game.w,game.years]),'3a70fba513adb09b1a15049515ece375c5e48233e33feca3541d6bb7011ec0ca')
})

test('默认世界第一年有分手与书信，异地的寄信人和收信人不会被写作同时到场',()=>{
  const world=createWorld(7321)
  const tags=new Set()
  for(let day=2;day<=360;day++){
    const turn=advance(world)
    for(const e of turn.filter(e=>['part','letter'].includes(e.tag))) {
      tags.add(e.tag)
      const a=world.people.find(p=>p.id===e.actors[0])
      const b=world.people.find(p=>p.id===e.recipient)
      assert.ok(b && a && b!==a)
      if(e.tag==='part'){
        assert.notEqual(a.partner,b.id)
        assert.notEqual(b.partner,a.id)
      }
      assert.equal(e.actors.includes(b.id),a.place===b.place)
      assert.ok(e.text.includes(b.name))
    }
  }
  assert.deepEqual([...tags].sort(),['letter','part'])
})

test('月末心愿积蓄与应急开支有账可查，短缺时个人可以取用积蓄',()=>{
  const world=createWorld(0)
  for(let i=1;i<30;i++)advance(world)
  const pei=world.people[0]
  assert.ok(pei.invested>0)
  assert.equal(pei.lastInvestment,pei.invested)
  const stash=pei.invested
  pei.hunger=1
  pei.coins=0
  const loc=world.places.find(l=>l.id===pei.place)
  loc.price=8
  loc.food=45
  advance(world)
  assert.equal(pei.hunger,0)
  assert.ok(pei.drawn>0)
  assert.equal(pei.invested+pei.drawn,stash)
  assert.equal(pei.lastInvestment,0)
})
