import test from 'node:test'
import assert from 'node:assert/strict'
import { start, step, restore, pack, LIMIT } from '../src/session.js'
import { chapter } from '../src/story.js'
import { openShelf } from '../src/storage.js'
import { continueWorld, DAY_MS as T, dispatch, readClock, settle } from '../src/continuity.js'

const disk = () => ({
  data:null,
  getItem(){ return this.data },
  setItem(_,v){ if (this.full) throw Error('quota'); this.data = v }
})

test('默认关闭，退出只记一次，零头跨次累积，前台时间不计',()=>{
  const d=disk(), shelf=openShelf(d)
  let game=shelf.load()
  assert.equal(shelf.depart(game,0),false)
  assert.equal(d.data,null)
  assert.ok(shelf.toggle(game))
  const exported=pack(game)
  assert.ok(shelf.depart(game,0))
  assert.equal(shelf.depart(game,3*T),false)
  assert.equal(shelf.resume(game,T-1),null)
  assert.equal(shelf.clock.carry,T-1)
  assert.ok(shelf.depart(game,100*T))
  game=shelf.resume(game,100*T+1)
  assert.equal(game.w.day,2)
  assert.equal(shelf.clock.carry,0)
  assert.equal(shelf.resume(game,102*T),null)
  assert.deepEqual(JSON.parse(pack(game)),{...JSON.parse(exported),day:2})
  assert.equal(shelf.toggle(game),true)
  assert.ok(!shelf.clock.enabled)
  assert.equal(shelf.depart(game,110*T),false)
  assert.equal(shelf.resume(game,140*T),null)
})

test('时间倒退、超长离山、卷末与不可信时钟均不越界',()=>{
  const pending=readClock({enabled:true,since:T,carry:100})
  assert.equal(settle(pending,1,0).days,0)
  assert.equal(settle(pending,1,2*T-100).days,1)
  const full=settle(pending,9,300*T)
  assert.equal(full.days,30)
  assert.equal(full.clock.carry,0)
  assert.equal(full.clock.receipt.capped,true)
  assert.equal(settle(pending,LIMIT-1,12*T).days,1)
  assert.equal(settle(pending,LIMIT,12*T).days,0)
  assert.equal(settle(pending,3,NaN),null)
  for(const bad of [-1,2.25,Infinity,'1',null]){
    assert.equal(readClock({enabled:true,since:bad,carry:bad}).since,null)
    assert.equal(readClock({enabled:true,since:bad,carry:bad}).carry,0)
  }
  const g=start()
  step(g,'pei','work')
  assert.equal(readClock({receipt:{from:1,to:2}},g).receipt,null)
  assert.equal(readClock({enabled:'true'}).enabled,false)
  assert.throws(()=>continueWorld(g,31))
})

test('跨两个规则版本的续演与逐日旁观完全相同，札记可核对原文、人物与粮价',()=>{
  for (const version of ['lujiang/1','lujiang/2']) for(const seed of [0,7321,4294967295]) {
    const game=start(seed,version)
    game.role='shi'
    step(game,'shi','work')
    const old=pack(game)
    for(const days of [1,7,30]) {
      const expected=restore(old)
      for(let n=0;n<days;n++)step(expected)
      const next=continueWorld(game,days)
      assert.deepEqual(next,expected)
      const note=dispatch(game,next)
      const { lead, excerpt, focus }=note
      assert.ok(lead.day>game.w.day && lead.day<=next.w.day)
      assert.ok(next.w.events.includes(lead))
      assert.equal(note.person.id,'shi')
      assert.ok(note.text.includes(lead.text) && note.text.includes(note.person.name))
      assert.ok(note.text.includes(note.spot.name+'的粮价'))
      assert.deepEqual(excerpt,chapter(next.w,lead.day,focus).paragraphs.slice(0,2))
      assert.deepEqual(game,restore(old))
    }
  }
})

test('刷新和并发窗口只补一次，撤回不挤占上一卷，再过一日或换卷即失效',()=>{
  const d=disk(), a=openShelf(d), prior=a.load(), game=start(23)
  assert.ok(a.swap(prior,game))
  a.toggle(game)
  a.depart(game,0)
  const b=openShelf(d), stale=b.load()
  const next=a.resume(game,T*48)
  assert.equal(next.w.day,31)
  const snapshot=d.data
  assert.equal(b.resume(stale,60*T),null)
  assert.match(b.issue,/另一窗口/)
  assert.equal(d.data,snapshot)
  const c=openShelf(d), saved=c.load()
  assert.equal(c.resume(saved,61*T),null)
  assert.deepEqual(saved,next)
  assert.deepEqual(c.departure(saved),game)
  saved.stars=['zhi']
  c.save(saved)
  const back=c.undo(saved)
  assert.deepEqual(back.stars,['zhi'])
  assert.deepEqual(back.w,game.w)
  assert.equal(c.undo(back),null)
  assert.equal(c.prior(),pack(prior))
  c.depart(back,70*T)
  const again=c.resume(back,72*T)
  step(again)
  c.save(again)
  assert.equal(c.undo(again),null)
  c.swap(again,restore(pack(next)))
  assert.equal(c.clock.enabled,false)
  assert.equal(c.departure(next),null)
})

test('磁盘写失败保留原档和当前状态，恢复后可重试，撤回亦是同一笔写入',()=>{
  const d=disk(), shelf=openShelf(d), game=shelf.load()
  shelf.toggle(game)
  shelf.depart(game,1)
  const pending=d.data
  d.full=true
  assert.equal(shelf.resume(game,8*T+1),null)
  assert.deepEqual(game,start())
  assert.equal(d.data,pending)
  d.full=false
  const next=shelf.resume(game,8*T+1), saved=d.data
  assert.equal(next.w.day,9)
  d.full=true
  assert.equal(shelf.undo(next),null)
  assert.equal(d.data,saved)
  d.full=false
  assert.deepEqual(shelf.undo(next),game)
})

test('离山后遇到满盘，用户选择继续过日不会把前台时长重复计入',()=>{
  const d=disk(), shelf=openShelf(d), game=shelf.load()
  shelf.toggle(game)
  shelf.depart(game,0)
  const next=shelf.resume(game,T)
  shelf.depart(next,2*T)
  d.full=true
  assert.equal(shelf.resume(next,3*T),null)
  step(next)
  assert.equal(shelf.save(next),false)
  assert.equal(shelf.clock.receipt,null)
  assert.equal(shelf.clock.since,null)
  d.full=false
  assert.ok(shelf.save(next))
  assert.equal(shelf.resume(next,50*T),null)
  assert.equal(openShelf(d).load().w.day,3)
})

test('归来满盘后停留前台九十分钟，不操作再离开也只算两段离山时间',()=>{
  const d=disk(), shelf=openShelf(d), game=shelf.load()
  shelf.toggle(game)
  shelf.depart(game,0)
  const old=d.data
  d.full=true
  assert.equal(shelf.resume(game,T),null)
  assert.equal(shelf.resume(game,8*T),null)
  assert.equal(d.data,old)
  d.full=false
  assert.ok(shelf.depart(game,10*T))
  assert.equal(shelf.depart(game,10*T+1),false)
  const reopened=openShelf(d)
  const next=reopened.resume(reopened.load(),11*T)
  assert.equal(next.w.day,3)
  assert.equal(reopened.clock.carry,0)
  assert.deepEqual(reopened.undo(next),game)
})

test('前台重试不拉长离山间隔，连续满盘仍能在本页保留零头',()=>{
  const d=disk(), shelf=openShelf(d), game=shelf.load()
  shelf.toggle(game)
  shelf.depart(game,T)
  d.full=true
  assert.equal(shelf.resume(game,T+T/2),null)
  assert.equal(shelf.depart(game,10*T),false)
  assert.equal(shelf.resume(game,11*T),null)
  d.full=false
  const next=shelf.resume(game,20*T)
  assert.equal(next.w.day,2)
  assert.equal(shelf.clock.carry,T/2)
})
