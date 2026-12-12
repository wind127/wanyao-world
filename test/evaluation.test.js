import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { judge, count, comparable, digest, plans, ROOT, LEGACY_BASE, V11 } from '../eval/lib/core.js'
import { start, restore, pack, step, history } from '../src/session.js'
import { advance, createWorld } from '../src/engine.js'
import { evaluate as narrative } from '../eval/lib/narrative.js'
import * as engine from '../src/engine.js'
import * as story from '../src/story.js'
import * as bell from '../src/bell.js'
import * as intent from '../src/intent.js'
import * as session from '../src/session.js'
import { evaluate as lives, memoryPair } from '../eval/lib/life.js'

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
  assert.equal(from,LEGACY_BASE)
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
  assert.equal(JSON.parse(pack(start())).version,'lujiang/4')
})

test('1.1 的十年回放与优化前的世界和年鉴逐字段一致',()=>{
  // Reference captured before grouping residents and pruning the event prefix.
  const game=start(7321,'lujiang/2')
  while(game.w.day<3600)step(game)
  assert.equal(digest([game.w,game.years]),'3a70fba513adb09b1a15049515ece375c5e48233e33feca3541d6bb7011ec0ca')
})

test('跨越第 720 日听铃的 1.1 旧卷，续玩仍使用原世界',async()=>{
  const {from,fixtures}=JSON.parse(await readFile(join(ROOT,'eval','fixtures-11.json'),'utf8'))
  assert.equal(from,V11)
  const f=fixtures.find(item=>item.save.day===765)
  const g=restore(JSON.stringify(f.save))
  assert.equal(g.w.rules,2)
  assert.equal(digest([g.w,g.years,g.bells]),f.signature)
  assert.equal(g.lives,undefined)
  for(let i=0;i<30;i++)step(g)
  assert.equal(digest([g.w,g.years,g.bells]),f.nextMonth)
  assert.equal(JSON.parse(pack(g)).version,'lujiang/2')
})

test('旧报和近期记忆都已消失，2.0 与 3.0 中只有保留旧恩的那条路能产生对应回音',()=>{
  const previous={...engine,createWorld:seed=>createWorld(seed,3)}
  for(const [simulation,seed,day] of [[previous,7321,369],[engine,0,363]]){
    const trial=memoryPair(simulation,seed)
    assert.ok(trial.clean && trial.retained)
    assert.equal(trial.real.valid,true)
    assert.equal(trial.real.day,day)
    assert.equal(trial.control,null)
  }
})

test('第 2 日的八文钱能在示例卷里追到第 369 日和十年后，翻回原报仍可核对',async()=>{
  const text=await readFile(join(ROOT,'docs','ten-years.json'),'utf8')
  const g=restore(text)
  assert.equal(pack(g),text.trim())
  const source=g.lives.pei.find(e=>e.player && e.tag==='gift')
  const answers=g.lives.pei.filter(e=>e.origin?.id===source.id)
  assert.deepEqual(answers.map(e=>e.day),[369,3602])
  assert.ok(answers.every(e=>e.actors[0]==='ferry6' && e.recipient==='pei' && e.amount===6))
  assert.equal(answers[1].origin.answered,369)
  const contents=story.chapter(g.w,3602,'ferry6').paragraphs.join('')
  assert.match(contents,/铜色还亮/)
  assert.match(contents,/十年前/)
  const old=history(g,2)
  assert.equal(story.edition(old,2).items[0].text,source.text)
  assert.ok(!g.w.events.some(e=>e.id===source.id))
  assert.ok(g.lives.ferry6.includes(source))
})

test('故意打断筹划前序和抹去性格差异，评测必须分别报错',async()=>{
  const corrupt={...session,step(g,...args){
    session.step(g,...args)
    for(const e of g.w.events){
      if(e.day===g.w.day && e.arc?.stage===2)e.arc.previous='伪造的前序'
    }
  }}
  const flat={decidePlan:()=>({method:'same',kind:'same',companion:'',cost:0})}
  const result=await lives({session:corrupt,engine,intent:flat,seeds:[7321,0],days:120,quick:true})
  const fail=count(judge(result.checks)).failed
  assert.ok(fail.includes('life.truth'))
  assert.ok(fail.includes('life.trait'))
})

test('书信和分手都能在新命书中找到，异地收件人不列作在场',()=>{
  const g=start(7321)
  const tags=new Set()
  while(g.w.day<1080){
    step(g)
    for(let i=g.w.events.length-1;i>=0;i--){
      const e=g.w.events[i]
      if(e.day!==g.w.day)break
      if(!['letter','part','echo'].includes(e.tag))continue
      const recipient=g.w.people.find(p=>p.id===e.recipient)
      assert.equal(e.actors.includes(e.recipient),recipient.place===e.place)
      // The remote recipient can also appear in a later local event that day.
      assert.equal(g.lives[e.recipient].filter(row=>row===e).length,1)
      tags.add(e.tag)
    }
  }
  assert.deepEqual([...tags].sort(),['echo','letter','part'])
})

test('1.1 默认世界第一年有分手与书信，异地的寄信人和收信人不会被写作同时到场',()=>{
  const world=createWorld(7321,2)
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
