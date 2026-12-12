import { affinity } from './social.js'

// The day economy still pays wages and feeds households. This market only
// transfers existing money between people and granaries. An explicit harvest
// is the sole source of *new* grain here. One unit always represents one meal.
const names = {
  gorge: ['峡口米铺', '石坎田', '穿峡舟'],
  ridge: ['半坡饭铺', '茶棚梯田', '山脚驳船'],
  reed: ['苇叶饼铺', '水边稻田', '采菱船'],
  town: ['南市粮铺', '东门水田', '城河货船'],
  ferry: ['渡头粉铺', '老祠薄田', '顺风号'],
  kiln: ['窑口食铺', '窑后旱田', '运瓷船'],
  dye: ['桑下饭铺', '埠头田', '运布船']
}
const categories = ['shop', 'land', 'boat']
const categoryName = { shop: '铺子', land: '田地', boat: '船只' }
const kindTitle = { shop: '米饼', land: '新谷', boat: '到埠粮' }
const base = { shop: 69, land: 45, boat: 57 }
const wage = 5
const principal = 36
const term = 12
const full = principal + 3
const find = (rows, id) => rows.find(row => row.id === id)
const local = (w, id) => find(w.places, id)
const active = w => w.rules >= 4 && !!w.market
const transfer = (from, to, amount) => {
  if (!Number.isInteger(amount) || amount < 0 || amount > from.coins || from === to) throw new RangeError('账面余钱不足')
  from.coins -= amount
  to.coins += amount
}
const clamp = n => Math.min(100, Math.max(-100, n))
function relate(a, b, delta) {
  a.relations[b.id] = clamp((a.relations[b.id] || 0) + delta)
  b.relations[a.id] = clamp((b.relations[a.id] || 0) + delta)
}

function price(w, asset) {
  const loc = local(w, asset.place)
  return base[asset.kind] + Math.floor((loc.prosperity - 50) / 4) + asset.stock * loc.price
}

export function bookValue(w, p) {
  let value = p.coins + (p.invested || 0)
  if (!active(w)) return value
  for (const a of w.market.assets) if (a.owner === p.id) value += a.price
  for (const loan of w.market.loans) {
    if (loan.borrower === p.id) value -= loan.amount
    if (loan.lender === p.id) value += loan.amount
  }
  return value
}

export function classOf(p) {
  return p.social || '小户'
}

// Earmarked wish savings are neither a trader's working capital nor
// collateral. The small gap between tiers prevents daily oscillation.
function classify(w) {
  const titles = new Map()
  for (const a of w.market.assets) {
    a.price = price(w, a)
    titles.set(a.owner, (titles.get(a.owner) || 0) + 1)
  }
  const debt = new Map(w.market.loans.map(l => [l.borrower, l.amount]))
  for (const p of w.people) {
    const shops = titles.get(p.id) || 0
    const liquid = p.coins - (debt.get(p.id) || 0)
    const next = p.insolventUntil > w.day ? '雇工' :
      shops >= 3 || (shops && liquid >= (p.social === '大户' ? 200 : 260)) ? '大户' :
      shops ? '东家' : liquid < (p.social === '雇工' ? 52 : 32) ? '雇工' : '小户'
    if (p.social && p.social !== next) w.market.stats.mobility++
    p.social = next
  }
}

export function initCommerce(w) {
  if (!(w.rules >= 4) || w.market) return
  const market = w.market = {
    assets: [], loans: [], ledger: [], lastDay: 0,
    stats: {
      sales: 0, production: 0, jobs: 0, loans: 0, repaid: 0, defaults: 0,
      bankruptcies: 0, mobility: 0, wages: 0, volume: 0,
      crops: 0, made: 0, retailed: 0, revenue: 0, losses: 0, auctions: 0
    }
  }
  for (const p of w.people) p.insolventUntil = 0
  for (const loc of w.places) {
    const owners = w.people.filter(p => p.home === loc.id && !p.lead)
    for (const [i, kind] of categories.entries()) {
      const owner = loc.id === 'ferry' && kind === 'boat' ? 'pei' : owners[i].id
      market.assets.push({ id: loc.id + '-' + kind, name: names[loc.id][i], kind, place: loc.id, owner,
        stock: 0, price: 0, worker: '', worked: 0, ready: 1 })
    }
  }
  classify(w)
}

// An order locks no money and commits no inventory until executed.
// The menu is rebuilt after dawn. Quotes depend on the posted local prices,
// not tomorrow's weather, the random cursor or who acted yesterday.
function batch(w, a, hands) {
  if (a.ready > w.day) return null
  const at = local(w, a.place)
  let source = at
  if (a.kind === 'boat') {
    for (const id of at.roads) {
      const candidate = local(w, id)
      if (source === at || candidate.food > source.food) source = candidate
    }
  }
  const raw = a.kind === 'land' ? 1 : hands ? 5 : 3
  const units = a.kind === 'land' ? (hands ? 6 : 4) : raw
  const bill = source.price * raw
  const supplier = find(w.factions, a.kind === 'boat' ? 'boat' : a.kind === 'land' ? 'court' : 'guild')
  if (source.food < raw + 12 || a.stock + units > 12) return null
  return { source, raw, units, bill, supplier }
}

function best(rows, score) {
  let chosen = null, high = -Infinity
  for (const row of rows) {
    const n = score(row)
    if (n > high) { chosen = row; high = n }
  }
  return chosen
}

const credit = (p, q) => Math.min((p.relations[q.id] || 0) + affinity(p, q.id),
  (q.relations[p.id] || 0) + affinity(q, p.id))
function orders(w, p, npc = false, quoteDay = w.day) {
  if (!active(w)) return []
  const market = w.market
  const list = []
  const same = w.people.filter(q => q.place === p.place && p.id !== q.id && (!npc || q.last !== w.day))
  const debt = market.loans.find(l => l.borrower === p.id)
  const barred = p.insolventUntil > quoteDay
  const add = (type, label, detail, amount, q, asset, data) => list.push({
    id: 'biz-' + type + (asset ? '-' + asset.id : ''), type, label, detail, amount, q, asset, data
  })
  for (const a of market.assets) {
    if (a.place !== p.place) continue
    const owner = find(w.people, a.owner)
    if (owner.place !== p.place || (npc && owner.last === w.day)) continue
    if (p.id !== owner.id) {
      if (!barred && p.coins >= a.price) add('buy', '买下' + a.name,
        '付给' + owner.name + a.price + '文' + (a.stock ? '，连同存货' + a.stock + '份接手' : '') + '。', a.price, owner, a)
      const work = batch(w, a, true)
      if (work && owner.coins >= work.bill + wage) add('job', '去' + a.name + '做工',
        '替' + owner.name + '做一批' + kindTitle[a.kind] + '，当日领工钱五文。', wage, owner, a, work)
      continue
    }
    const buyer = best(same, q => q.coins >= a.price + 9 && q.insolventUntil <= quoteDay ?
      q.coins + credit(p, q) + (q.mind?.ambition ?? 0) / 4 : -Infinity)
    if (buyer) add('sell', '转手' + a.name, buyer.name + '愿出' + a.price + '文，接手全部存货。', a.price, buyer, a)
    const own = batch(w, a, false)
    if (own && p.coins >= own.bill) add('produce', '经营' + a.name,
      '付' + own.bill + '文从' + own.source.name + '取粮' + own.raw + '份，得' + own.units + '份' + kindTitle[a.kind] +
      (a.kind === 'land' ? '。六日后再收' : '') + '。', own.bill, null, a, own)
    const team = batch(w, a, true)
    const helper = best(same, q => 30 - q.coins + credit(p, q) / 4)
    if (helper && team && p.coins >= team.bill + wage) add('hire', '雇' + helper.name + '帮' + a.name + '做工',
      a.name + '进料' + team.bill + '文，另付五文工钱。可得' + team.units + '份' + kindTitle[a.kind] + '。', wage, helper, a, team)
    const unit = local(w, a.place).price + (a.kind === 'shop' ? 3 : a.kind === 'boat' ? 2 : 1)
    const buyerHouse = best(w.factions, f => f.coins)
    const count = Math.min(a.stock, Math.floor(Math.max(0, buyerHouse.coins - 18) / unit))
    if (count) add('retail', '出售' + a.name + '存货',
      buyerHouse.name + '收' + count + '份' + kindTitle[a.kind] + '归公仓，付' + count * unit + '文。', count * unit, null, a, { count, buyerHouse })
  }
  if (!debt && !barred) {
    const lender = best(same, q => q.coins >= principal + 24 && credit(q, p) >= -20 &&
      !market.loans.some(l => l.borrower === q.id) ? Math.min(150, q.coins) + credit(q, p) : -Infinity)
    if (lender) add('borrow', '向' + lender.name + '借款',
      '借三十六文，十二天后还三十九文。不足将拍卖名下产业，破产后三十日不能再借。', principal, lender)
  } else if (debt && p.coins >= debt.amount) {
    const creditor = find(w.people, debt.lender)
    add('repay', '归还' + creditor.name + '借款', '还清本息' + debt.amount + '文，借据作废。', debt.amount, creditor, null, debt)
  }
  return list
}

export function businessChoices(w, p) {
  return orders(w, p).map(({ id, label, detail }) => ({ id, label, detail }))
}

function sale(market, a, seller, buyer, cost) {
  transfer(buyer, seller, cost)
  a.owner = buyer.id
  market.stats.sales++
  market.stats.volume += cost
}

function closeDebt(w, loan) {
  const { assets, stats, loans, ledger } = w.market
  const borrower = find(w.people, loan.borrower)
  const lender = find(w.people, loan.lender)
  const missed = borrower.coins < loan.amount
  let asset = '', proceeds = 0
  const sold = []
  if (missed) {
    stats.defaults++
    // Sell the least expensive holding first. The bidder must actually have
    // the money. Keep any surplus for the debtor, not the lender.
    const titles = assets.filter(a => a.owner === borrower.id).sort((a, b) => a.price - b.price)
    for (const title of titles) {
      if (borrower.coins >= loan.amount) break
      const bid = Math.ceil(title.price * .8)
      const buyer = best(w.people, p =>
        p !== borrower && p.insolventUntil <= w.day && p.coins >= bid + 9 ? p.coins : -Infinity)
      if (buyer) {
        sale(w.market, title, borrower, buyer, bid)
        stats.auctions++
        asset ||= title.id
        proceeds += bid
        sold.push({ asset: title.id, buyer: buyer.id, amount: bid })
      }
    }
  } else stats.repaid++
  const amount = Math.min(borrower.coins, loan.amount)
  const loss = loan.amount - amount
  transfer(borrower, lender, amount)
  if (loss) {
    stats.bankruptcies++
    stats.losses += loss
    borrower.insolventUntil = w.day + 30
  }
  relate(borrower, lender, loss ? -18 : missed ? -6 : 5)
  loans.splice(loans.indexOf(loan), 1)
  const type = loss ? 'bankrupt' : missed ? 'default' : 'repay'
  const entry = { day: w.day, type, borrower: borrower.id, lender: lender.id, principal: loan.principal,
    amount, due: loan.due, asset, loss, proceeds, sold }
  ledger.push(entry)
  if (ledger.length > 12) ledger.shift()
  return entry
}

function publish(w, record, p, q, player, title, text, deal) {
  const localPartner = q && q.place === p.place && q.last !== w.day
  const trouble = deal.type === 'bankrupt' || deal.type === 'default'
  const e = record(w, trouble ? '纷争' : '生计', p.place, localPartner ? [p, q] : [p],
    p.name + title, text, player ? 5 : trouble ? 4 : 3, player, 'business')
  e.deal = { units: 0, asset: '', counterparty: q?.id || '', ...deal }
  return e
}

function receipt(w, record, row, player) {
  const a = find(w.people, row.borrower)
  const b = find(w.people, row.lender)
  const auction = row.sold.map(s => find(w.market.assets, s.asset).name + '由' + find(w.people, s.buyer).name +
    '以' + s.amount + '文拍下。').join('')
  const [title, text] = row.type === 'bankrupt'
    ? ['破了产，账上留名', auction + a.name + '只凑出' + row.amount + '文。' + b.name + '划掉余下的' + row.loss + '文，三十日内没人肯再借给这户。']
    : row.type === 'default'
      ? ['抵卖家产还清了债', a.name + '到期没能凑齐现钱。' + auction + '凑齐的' + row.amount + '文还给了' + b.name + '。']
      : ['结清了一张旧借据', a.name + '把' + row.amount + '文交到钱庄，给' + b.name + '留了张收条。那张借据打了个穿眼，再不算数。']
  return publish(w, record, a, b, player, title, text, { ...row, payer: a.id, payee: b.id })
}

function execute(w, p, order, record, player) {
  const { type, q, asset: a, amount, data } = order
  const { stats, loans } = w.market
  if (type === 'repay') return receipt(w, record, closeDebt(w, data), player)
  if (type === 'borrow') {
    transfer(q, p, amount)
    const loan = { id: 'loan-' + ++stats.loans, borrower: p.id, lender: q.id, principal: amount, amount: full, due: w.day + term }
    loans.push(loan)
    return publish(w, record, p, q, player, '借来一笔周转钱',
      q.name + '解开钱串，把三十六文数给' + p.name + '。两人约好第' + loan.due + '日还本付息，一共三十九文。',
      { type, amount, due: loan.due, borrower: p.id, lender: q.id, payer: q.id, payee: p.id })
  }
  if (type === 'buy' || type === 'sell') {
    const [buyer, seller] = type === 'buy' ? [p, q] : [q, p]
    sale(w.market, a, seller, buyer, amount)
    relate(p, q, 2)
    const seal = { shop: '连柜台底下那串钥匙也换了手。', land: '旧田契刚收起，新东家就去看了界石。', boat: '船头重新挂了一盏灯。' }
    return publish(w, record, p, q, player, (type === 'buy' ? '买下当地的' : '转手名下的') + categoryName[a.kind],
      buyer.name + '当面付给' + seller.name + amount + '文，从今往后，“' + a.name + '”归' + buyer.name + '经营。' + seal[a.kind],
      { type, amount, payer: buyer.id, payee: seller.id, asset: a.id, units: a.stock })
  }
  if (type === 'retail') {
    const { buyerHouse, count } = data
    transfer(buyerHouse, p, amount)
    a.stock -= count
    local(w, a.place).food += count
    stats.retailed += count
    stats.revenue += amount
    return publish(w, record, p, null, player, '收下一笔公仓货款',
      p.name + '把' + a.name + '的' + count + '份' + kindTitle[a.kind] + '送进公仓。' + buyerHouse.name + '验过斤两，付清' + amount + '文。',
      { type, amount, asset: a.id, units: count, payer: buyerHouse.id, payee: p.id, counterparty: buyerHouse.id })
  }
  const owner = type === 'job' ? q : p
  const worker = type === 'job' ? p : q
  const { source, supplier, units, raw, bill } = data
  transfer(owner, supplier, bill)
  source.food -= raw
  a.stock += units
  if (a.kind === 'land') a.ready = w.day + 6
  stats.production++
  stats.made += units
  stats.crops += units - raw
  if (worker) {
    transfer(owner, worker, wage)
    a.worker = worker.id
    a.worked = w.day
    stats.wages += wage
    stats.jobs++
    relate(owner, worker, 4)
  }
  const job = worker ? worker.name + '做完活，当场领了五文工钱。' : ''
  const text = {
    land: '从公仓买来一份谷种，播到' + a.name + '。连早先熟透的那茬在内，收了' + units + '份新谷。',
    shop: '用' + raw + '份米在' + a.name + '烙出' + units + '份米饼，拿干净荷叶分包码好。',
    boat: '从' + source.name + '买下' + raw + '份粮，用' + a.name + '运到' + local(w, a.place).name + '，只等开市。'
  }[a.kind]
  const title = { hire: '付清了帮工的工钱', job: '接下一天的零活', produce: '给' + a.name + '添了货' }[type]
  return publish(w, record, p, q, player, title, owner.name + '付了' + bill + '文，' + text + job,
    { type, amount, asset: a.id, units, raw, bill, source: source.id, supplier: supplier.id,
      payer: owner.id, payee: worker?.id || supplier.id, counterparty: q?.id || supplier.id })
}

export function businessAction(w, p, id, record, quoteDay = w.day) {
  // A bidder whose credit reopens tomorrow cannot replace the person
  // named on tonight's offer. NPCs place and settle their orders the same day.
  const option = orders(w, p, false, quoteDay).find(o => o.id === id)
  if (!option || p.last === w.day || (option.q?.last === w.day && option.type !== 'repay')) {
    throw new RangeError('这笔生意眼下做不成')
  }
  const result = execute(w, p, option, record, true)
  classify(w)
  return result
}

// Actor selection favours cash-strapped vendors, owners with perishable
// stocks and residents in need of credit. The calendar hash only breaks ties
// and decides which side of the market to visit first on an uneventful day.
function salt(w) {
  let n = Math.imul(w.day + 17, 2654435761) ^ w.seed
  n = Math.imul(n ^ (n >>> 16), 2246822519)
  return (n ^ (n >>> 13)) >>> 0
}

function npcOrder(w) {
  const hash = salt(w)
  const { assets, loans } = w.market
  const free = w.people.filter(a => a.last !== w.day)
  if (hash % 6 === 0) {
    // An autonomous household needs a small cash buffer or saleable
    // collateral. A player can still elect to risk an unsecured loan.
    const borrower = best(free, p => p.insolventUntil <= w.day && !loans.some(l => l.borrower === p.id) &&
      (p.coins >= term / 2 * local(w,p.place).price || assets.some(a=>a.owner===p.id))
      ? -p.coins + (p.bold ? 4 : 0) + (p.hunger * 18) : -Infinity)
    if (borrower && borrower.coins < 50) {
      const chosen = orders(w, borrower, true).find(o => o.type === 'borrow')
      if (chosen) return [borrower, chosen]
    }
  }
  const start = (hash >>> 8) % assets.length
  for (let j = 0; j < assets.length; j++) {
    const a = assets[(start + j) % assets.length]
    const p = find(w.people, a.owner)
    if (p.last === w.day || p.place !== a.place) continue
    const options = orders(w, p, true).filter(o => o.asset === a)
    const sale = options.find(o => o.type === 'sell')
    if (sale && p.id !== 'pei' && (p.coins < 18 || hash % 7 === 1)) return [p, sale]
    const retail = options.find(o => o.type === 'retail')
    if (retail && (a.stock >= 5 || hash % 3 || p.coins < 25)) return [p, retail]
    const work = options.find(o => o.type === ((p.generous || (hash >>> 16) % 2) ? 'hire' : 'produce')) ||
      options.find(o => o.type === 'produce')
    if (work || retail) return [p, work || retail]
  }
  return null
}

export function tradeDay(w, record, limit = 1) {
  if (!active(w) || w.market.lastDay === w.day) return []
  w.market.lastDay = w.day
  const events = []
  // Loan settlement runs even on days with no free story slot. A remittance
  // may cross towns, but no absent lender is teleported into the event.
  for (const loan of [...w.market.loans]) {
    if (loan.due > w.day) continue
    const row = closeDebt(w, loan)
    if (limit > 0 && !events.length && find(w.people, row.borrower).last !== w.day) {
      events.push(receipt(w, record, row, false))
    }
  }
  if (limit > 0 && !events.length && w.day > 1) {
    const order = npcOrder(w)
    if (order) events.push(execute(w, ...order, record, false))
  }
  classify(w)
  return events
}
