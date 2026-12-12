import { test } from 'node:test'
import assert from 'node:assert/strict'
import { capture, connections, distribution, labView } from '../src/lab.js'
import { start, step, pack, restore, rewind } from '../src/session.js'
import { bookValue, classOf } from '../src/commerce.js'
import { choices } from '../src/engine.js'
import { tiers } from '../src/trend.js'

const show = (game,focus,arg='pei') => labView(game,{focus,arg})

test('月末快照按真实账面核对，借据两端抵消，库存与产业不重复入账',()=>{
  const game=start()
  const {w}=game
  const first=capture(w)
  for(let i=0;i<95;i++) {
    if(i===0) step(game,'pei','biz-borrow')
    else if(i===1) step(game,'pei','biz-produce-ferry-boat')
    else step(game)
    const row=capture(w)
    assert.equal(row.net,w.people.reduce((sum,p)=>sum+bookValue(w,p),0))
    assert.equal(row.cash,w.people.reduce((sum,p)=>sum+p.coins,0))
    assert.deepEqual(row.power,w.factions.map(f=>f.power))
    assert.deepEqual(row.wealth,tiers.map(t=>w.people.filter(p=>classOf(p)===t).length))
    assert.equal(row.wealth.reduce((a,b)=>a+b),100)
    if(i===0) assert.match(show(game,'estate'),/应还 39 文/)
    if(i===1) assert.ok(w.market.assets.some(a=>a.owner==='pei'&&a.stock>0))
    if(w.day%30===0) assert.deepEqual(game.series.at(-1),row)
    assert.ok(JSON.stringify(row).length<180)
  }
  assert.deepEqual(game.series[0],first)
  assert.deepEqual(game.series.map(r=>r.day),[1,30,60,90])
  assert.deepEqual(restore(pack(game)).series,game.series)
  assert.deepEqual(rewind(game,62).series,game.series.slice(0,3))
})

test('财富柱线按净值排序，允许负净值；换人、跨页与反复打开不影响世界',()=>{
  const game=start(852)
  const {w}=game
  w.people[4].coins=0
  w.market.loans.push({borrower:'hu',lender:'shi',principal:36,amount:39,due:13})
  const before=structuredClone(game)
  const {rows,total,median,top}=distribution(w)
  assert.equal(total,capture(w).net)
  assert.equal(rows[0].net,-39)
  assert.ok(rows.every((r,i)=>!i||rows[i-1].net<=r.net))
  assert.equal(median,(rows[49].net+rows[50].net)/2)
  assert.equal(top,rows.slice(90).reduce((n,r)=>n+r.net,0))
  const home=show(game,'overview','hu')
  assert.equal((home.match(/<rect /g)||[]).length,100)
  assert.doesNotMatch(home,/height="-/)
  for(const focus of ['overview','estate','network','power']) {
    const html=show(game,focus,'zhi')
    assert.ok(html.includes('data-lab="'+focus+'"'))
    assert.match(html,/data-do="fork:zhi"/)
    assert.match(html,/data-do="fate:zhi"/)
    assert.doesNotMatch(html,/NaN|undefined|Infinity|\[object Object\]/)
  }
  assert.deepEqual(game,before)
})

test('相识者不重复，保留亲友与师徒、双方真实交情，关系图与心境转折都有来源',()=>{
  const game=start()
  const {w}=game
  const p=w.people[0]
  for(const q of w.people) {
    const peers=connections(w,q)
    assert.equal(new Set(peers.map(e=>e.person.id)).size,peers.length)
    assert.ok(!peers.some(e=>e.person.id===q.id))
    for(const edge of q.network) {
      const hit=peers.find(e=>e.person.id===edge.id)
      assert.ok(hit.labels.includes(edge.label))
      assert.equal(hit.score,q.relations[edge.id]??0)
      assert.equal(hit.back,hit.person.relations[q.id]??0)
    }
  }
  const purchase=choices(w,p.id).find(c=>c.id.startsWith('biz-buy-'))
  assert.ok(purchase)
  step(game,p.id,purchase.id)
  const id=purchase.id.slice('biz-buy-'.length)
  assert.ok(show(game,'estate').includes('data-asset="'+id+'"'))
  const web=show(game,'network')
  assert.equal((web.match(/<meter /g)||[]).length,4)
  assert.ok((web.match(/class="lab-node/g)||[]).length<=6)
  assert.match(web,/data-do="news:2"/)
  assert.match(web,/性情转折/)
})

test('势力折线按时间轴取月末与今天，旧规则不开新账',()=>{
  for(const version of ['lujiang/1','lujiang/2','lujiang/3']) {
    const old=start(203,version)
    assert.match(show(old,'estate'),/旧规则/)
    assert.equal(old.series,undefined)
  }
  const game=start()
  assert.doesNotMatch(show(game,'power'),/<polyline/)
  for(let i=1;i<90;i++)step(game)
  const points=()=>[...show(game,'power').matchAll(/<polyline [^>]*points="([^"]+)"/g)].map(m=>m[1].split(' ').length)
  assert.deepEqual(points(),Array(6).fill(4))
  step(game)
  assert.deepEqual(points(),Array(6).fill(5))
})
