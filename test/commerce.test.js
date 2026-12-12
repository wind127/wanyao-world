import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, advance, choices } from '../src/engine.js'
import { initCommerce, businessChoices, businessAction, tradeDay, bookValue, classOf } from '../src/commerce.js'

const byId = (rows, id) => rows.find(row => row.id === id)
const person = (w, id) => byId(w.people, id)
const asset = (w, id) => byId(w.market.assets, id)

test('出价时尚在禁购期的买主，次日解禁也不能顶替已谈妥的买主',()=>{
  const w=createWorld()
  const richer=w.people.find(p=>p.place==='ferry'&&p.id!=='pei'&&p.id!=='shi')
  richer.coins=5000
  richer.insolventUntil=w.day+1
  const id='biz-sell-ferry-boat'
  assert.match(choices(w,'pei').find(o=>o.id===id).detail,/石大有/)
  const [sale]=advance(w,{personId:'pei',id})
  assert.equal(sale.deal.payer,'shi')
  assert.equal(asset(w,'ferry-boat').owner,'shi')
})
const sum = (rows, field) => rows.reduce((n, row) => n + row[field], 0)
// Tests below call the economic step on its own. Wages from outside the
// valley and the main engine's daily meals must not mask a broken transfer.
const money = w => sum(w.people, 'coins') + sum(w.factions, 'coins')
const provisions = w => sum(w.places, 'food') + sum(w.market.assets, 'stock') - w.market.stats.crops
function record(w, kind, place, participants, title, text, weight, player, tag) {
  const event = { id: 'e' + ++w.serial, day: w.day, kind, place, title, text,
    actors: participants.map(p => p.id), weight, player, tag }
  for (const p of participants) {
    assert.equal(p.place, place)
    assert.notEqual(p.last, w.day)
    p.last = w.day
  }
  w.events.push(event)
  return event
}

function act(w, p, id) {
  const cash = money(w), goods = provisions(w), cursor = w.rng
  assert.ok(businessChoices(w, p).some(o => o.id === id), id)
  w.day++
  const e = businessAction(w, p, id, record)
  assert.equal(e.player, true)
  assert.equal(e.tag, 'business')
  assert.equal(e.actors[0], p.id)
  assert.equal(money(w), cash)
  assert.equal(provisions(w), goods)
  assert.equal(w.rng, cursor)
  return e.deal
}

test('老卷没有经营动作，新增市场只建一次，每处三种实产', () => {
  for (const rules of [1, 2, 3]) {
    const w = createWorld(0, rules)
    const snapshot = structuredClone(w)
    initCommerce(w)
    assert.deepEqual(businessChoices(w, w.people[0]), [])
    assert.deepEqual(tradeDay(w, record), [])
    assert.deepEqual(w, snapshot)
  }
  const w = createWorld(7321, 4)
  const before = structuredClone(w)
  initCommerce(w)
  for (const loc of w.places) {
    assert.deepEqual(w.market.assets.filter(a => a.place === loc.id).map(a => a.kind).sort(), ['boat', 'land', 'shop'])
  }
  assert.equal(new Set(w.market.assets.map(a => a.id)).size, 21)
  for (const p of w.people) assert.ok(businessChoices(w, p).length > 0)
  assert.deepEqual(w, before)
})

test('三类产权能转让，价款、库存和所有权同时交割，空手买不了', () => {
  for (const a of ['ferry-land', 'ferry-shop', 'ferry-boat']) {
    const w = createWorld(7321, 4)
    const p = person(w, 'shi')
    const item = asset(w, a)
    const owner = person(w, item.owner)
    act(w, owner, 'biz-produce-' + a)
    const oldValue = bookValue(w, p)
    const oldStock = item.stock, oldCash = owner.coins
    const d = act(w, p, 'biz-buy-' + a)
    assert.equal(item.owner, p.id)
    assert.equal(item.stock, oldStock)
    assert.equal(owner.coins - oldCash, d.amount)
    assert.equal(bookValue(w, p), oldValue)
    assert.ok(['东家', '大户'].includes(classOf(p)))
    const sale = act(w, p, 'biz-sell-' + a)
    assert.equal(item.owner, sale.payer)
    assert.equal(item.stock, oldStock)
    assert.equal(w.market.stats.sales, 2)
    p.coins = 0
    const before = structuredClone(w)
    assert.throws(() => businessAction(w, p, 'biz-buy-' + a, record), RangeError)
    assert.deepEqual(w, before)
  }
})

test('店铺雇工、求职和营业，付料款和工钱的同时扣减公仓粮，成品出售时回仓', () => {
  const w = createWorld(7321, 4)
  const p = person(w, 'pei')
  act(w, p, 'biz-buy-ferry-shop')
  const shop = asset(w, 'ferry-shop')
  const start = new Map(w.people.map(q => [q.id, q.coins]))
  const job = act(w, p, 'biz-hire-ferry-shop')
  const worker = person(w, job.payee)
  assert.equal(worker.coins - start.get(worker.id), 5)
  assert.equal(start.get(p.id) - p.coins, job.bill + 5)
  assert.equal(shop.worker, worker.id)
  assert.equal(shop.worked, w.day)
  assert.equal(shop.stock, 5)
  const next = act(w, worker, 'biz-job-ferry-shop')
  assert.equal(next.payee, worker.id)
  assert.equal(worker.coins - start.get(worker.id), 10)
  assert.equal(shop.stock, 10)
  assert.ok(!businessChoices(w, p).some(o => o.id === 'biz-produce-ferry-shop'))
  const earned = act(w, p, 'biz-retail-ferry-shop')
  assert.equal(earned.units, 10)
  assert.equal(shop.stock, 0)
  assert.ok(!businessChoices(w, p).some(o => o.id === 'biz-retail-ferry-shop'))
  assert.equal(w.market.stats.wages, 10)
})

test('农田两茬需等六日，船运从相邻产地取粮；粮尽和无力支付时不提供虚单', () => {
  const w = createWorld(7321, 4)
  const p = person(w, 'pei')
  const batch = act(w, p, 'biz-produce-ferry-boat')
  assert.ok(byId(w.places, p.place).roads.includes(batch.source))
  assert.equal(batch.units, batch.raw)
  act(w, p, 'biz-buy-ferry-land')
  const harvest = act(w, p, 'biz-produce-ferry-land')
  assert.equal(w.market.stats.crops, harvest.units - harvest.raw)
  assert.ok(!businessChoices(w, p).some(o => o.id === 'biz-produce-ferry-land'))
  w.day += 6
  assert.ok(businessChoices(w, p).some(o => o.id === 'biz-produce-ferry-land'))
  for (const l of w.places) l.food = 0
  for (const f of w.factions) f.coins = 0
  assert.ok(!businessChoices(w, p).some(o => /^biz-(produce|hire|retail)/.test(o.id)))
})

test('借款与提前归还均有对手方，净值计算应剔除未还债权债务', () => {
  const w = createWorld(7321, 4)
  const p = person(w, 'shi')
  const initial = bookValue(w, p)
  const saving = new Map(w.people.map(q => [q.id, q.coins]))
  const loan = act(w, p, 'biz-borrow')
  const lender = person(w, loan.lender)
  assert.equal(p.coins - saving.get(p.id), 36)
  assert.equal(saving.get(lender.id) - lender.coins, 36)
  assert.equal(bookValue(w, p), initial - 3)
  assert.equal(loan.due, w.day + 12)
  assert.ok(!businessChoices(w, p).some(o => o.id === 'biz-borrow'))
  lender.place = 'town'
  const receipt = act(w, p, 'biz-repay')
  assert.equal(receipt.amount, 39)
  assert.equal(lender.coins - saving.get(lender.id), 3)
  assert.equal(w.market.loans.length, 0)
  assert.equal(bookValue(w, p), initial - 3)
  assert.equal(w.market.stats.repaid, 1)
  assert.deepEqual(w.events.at(-1).actors, [p.id])
})

test('逾期先拍卖，买主付现，多余款项退回；无人接手时损失计在债主账上', () => {
  for (const available of [true, false]) {
    const w = createWorld(7321, 4)
    const p = person(w, 'pei')
    const d = act(w, p, 'biz-borrow')
    const creditor = person(w, d.lender)
    if (!available) for (const q of w.people) q.coins = 0
    p.coins = 4
    const cash = money(w), goods = provisions(w)
    w.day = d.due
    const [e] = tradeDay(w, record, 1)
    assert.equal(w.market.loans.length, 0)
    assert.equal(w.market.stats.defaults, 1)
    assert.equal(money(w), cash)
    assert.equal(provisions(w), goods)
    if (available) {
      assert.equal(e.deal.type, 'default')
      assert.equal(e.deal.asset, 'ferry-boat')
      assert.equal(asset(w, e.deal.asset).owner, e.deal.sold[0].buyer)
      assert.equal(p.coins, 4 + e.deal.proceeds - 39)
      assert.equal(w.market.stats.losses, 0)
    } else {
      assert.equal(e.deal.type, 'bankrupt')
      assert.equal(w.market.stats.losses, 35)
      assert.equal(creditor.coins, 4)
      assert.equal(p.insolventUntil, w.day + 30)
      assert.equal(classOf(p), '雇工')
      creditor.coins = 150
      assert.ok(!businessChoices(w, p).some(o => o.id === 'biz-borrow'))
      w.day += 30
      assert.ok(businessChoices(w, p).some(o => o.id === 'biz-borrow'))
    }
  }
})

test('没有额外事件名额也会按时结账，当天不会二次结算', () => {
  const w = createWorld(7321, 4)
  const p = person(w, 'shi')
  const { due } = act(w, p, 'biz-borrow')
  w.day = due
  const cash = p.coins
  assert.deepEqual(tradeDay(w, record, 0), [])
  assert.equal(p.coins, cash - 39)
  assert.equal(w.market.ledger.at(-1).type, 'repay')
  assert.deepEqual(tradeDay(w, record, 1), [])
  assert.equal(p.coins, cash - 39)
})

test('不同经营选择可从同一开局执行；全年自行交易的累计库存、工资、借据和账龄一致', () => {
  const w = createWorld(7321, 4)
  for (const o of choices(w, 'pei').filter(o => o.id.startsWith('biz-'))) {
    const branch = structuredClone(w)
    const [e] = advance(branch, { personId: 'pei', id: o.id })
    assert.equal(e.player, true)
    assert.equal(e.tag, 'business')
    assert.equal(e.actors[0], 'pei')
  }
  for (let i = 1; i < 360; i++) {
    const today = advance(w)
    const { assets, loans, stats, ledger } = w.market
    const offer=today.find(e=>e.deal?.type==='borrow')
    if(offer){
      const p=person(w,offer.deal.borrower)
      assert.ok(p.coins-offer.deal.amount>=6*byId(w.places,p.place).price||assets.some(a=>a.owner===p.id))
    }
    assert.ok(today.filter(e => e.deal).length <= 1)
    assert.equal(stats.made - stats.retailed, sum(assets, 'stock'))
    assert.equal(stats.wages, stats.jobs * 5)
    assert.equal(stats.loans, stats.defaults + stats.repaid + loans.length)
    assert.ok(ledger.length <= 12)
    assert.ok(loans.every(l => l.due > w.day && l.borrower !== l.lender))
    assert.ok(assets.every(a => a.stock >= 0 && a.stock <= 12 && person(w, a.owner)))
  }
  for (const k of ['sales', 'jobs', 'production', 'loans', 'repaid', 'defaults', 'bankruptcies', 'mobility']) {
    assert.ok(w.market.stats[k] > 0, k)
  }
})
