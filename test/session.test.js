import test from 'node:test'
import assert from 'node:assert/strict'
import { dateOf, start, step, pack, restore, history, LIMIT } from '../src/session.js'
import { openShelf } from '../src/storage.js'
import { edition, chapter } from '../src/story.js'
import { bellScene } from '../src/bell.js'

test('日期按三十日一月、九十日一季换算', () => {
  assert.equal(dateOf(1).date, '正月初一')
  assert.equal(dateOf(30).date, '正月三十')
  assert.equal(dateOf(91).season, '夏')
  assert.equal(dateOf(360).date,'十二月三十')
  assert.equal(dateOf(361).year,'二年')
  for(let n=1;n<=LIMIT;n++)assert.doesNotMatch(JSON.stringify(dateOf(n)), /undefined|NaN/)
})

test('两年后听铃，跨年存读、旧报缓存和多视角话本可重演', () => {
  const game = start()
  const old = new Map()
  const snapshots = [1, 28, 700, 719, 720, 721, 726, 732, 769, 780, 799]
  while (game.w.day < 800) {
    const {w} = game
    if(snapshots.includes(w.day))old.set(w.day,[edition(w),chapter(w,w.day,'pei')])
    if(w.day>=719 && !bellScene(w).ending)step(game,'bell',bellScene(w).options[0].id)
    else if(w.day%35===0)step(game,'zhi','work')
    else step(game)
  }
  const { w, years, bells } = game
  assert.equal(years.length,3)
  assert.ok(new Set(years[0].months.map(m=>m.event.kind)).size >= 5)
  assert.equal(years[2].days,80)
  assert.equal(years.reduce((n,y)=>n+y.count,0),w.serial)
  assert.equal(years.reduce((n,y)=>n+y.player,0),game.actions.length)
  assert.ok(bells.length>=6 && !w.events.some(e=>e.tag==='bell'))
  const resumed=restore(pack(game))
  assert.deepEqual(resumed.w,w)
  assert.deepEqual(resumed.bells,bells)
  assert.deepEqual(resumed.years,years)
  for(const [day,expected] of old) {
    const source=history(resumed,day)
    assert.deepEqual([edition(source,day),chapter(source,day,'pei')],expected)
  }
  const fork=restore(pack(resumed),719)
  assert.equal(fork.w.bell,undefined)
  assert.ok(fork.actions.every(a=>a[0]<=719))
  assert.equal(resumed.w.day,800)
})

test('拒绝伪造、越界和提前触发的选择，不执行输入中的文字',()=>{
  const game=start(0)
  const data=JSON.parse(pack(game))
  for (const invalid of [{seed:-1},{seed:null},{day:LIMIT+1},{role:'toString'},
    {stars:['<script>']},{day:2,actions:[[2,'pei','move-nowhere']]},
    {day:2,actions:[[2,'bell','bank']]},{day:5,actions:[[4,'pei','work'],[3,'pei','work']]}])
    assert.throws(()=>restore(JSON.stringify({...data,...invalid})))
  assert.throws(()=>restore('[]'))
  assert.throws(()=>restore('null'))
  assert.throws(()=>restore('bad'))
  assert.equal(restore(pack(game)).w.seed,0)
})

test('并发窗口不覆盖，损坏档案保留原文，空间不足时仍有上一卷',()=>{
  let value=null, blocked=false
  const disk={getItem:()=>value,setItem:(_,s)=>{if(blocked)throw Error('quota');value=s}}
  const a=openShelf(disk),b=openShelf(disk)
  const one=a.load(),two=b.load()
  step(one)
  assert.equal(a.save(one),true)
  assert.equal(b.save(two),false)
  assert.match(b.issue,/另一窗口/)
  assert.equal(openShelf(disk).load().w.day,2)
  blocked=true
  assert.equal(a.swap(one,two),false)
  assert.equal(restore(a.prior()).w.day,2)
  assert.equal(openShelf(disk).load().w.day,2)
  blocked=false
  assert.equal(a.save(two),true)
  const c=openShelf(disk)
  assert.equal(c.load().w.day,1)
  assert.equal(restore(c.prior()).w.day,2)
  value=JSON.stringify({current:pack(one),previous:{invalid:true}})
  const damagedBackup=openShelf(disk)
  const surviving=damagedBackup.load()
  assert.equal(surviving.w.day,2)
  assert.equal(damagedBackup.prior(),null)
  assert.match(damagedBackup.issue,/上一卷损坏/)
  assert.equal(damagedBackup.save(surviving),false)
  assert.equal(damagedBackup.damaged,value)
  value='bad'
  const d=openShelf(disk)
  const temp=d.load()
  assert.equal(d.save(temp),false)
  assert.equal(value,d.damaged)
  assert.equal(value,'bad')
  const memory=openShelf({getItem(){throw Error('unavailable')}})
  assert.equal(memory.swap(memory.load(),one),false)
  assert.equal(restore(memory.prior()).w.day,1)
})
