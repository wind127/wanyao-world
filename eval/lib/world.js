// One untouched trajectory per seed. Experiments branch from copies or replay
// their own prefix, never from a world modified by another evaluation.
const round = n => Math.round(1000 * n) / 1000
const percent = (n, d) => d ? round(100 * n / d) : 0
const validInt = (v, low = 0, high = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(v) && v >= low && v <= high
const maximum = (samples, field) => Math.max(...samples.map(s => s[field]))
const minimum = (samples, field) => Math.min(...samples.map(s => s[field]))
const sum = (samples, field) => samples.reduce((acc, s) => acc + s[field], 0)
const rate = (a, b) => a / Math.max(1, b)
const area = (w, id) => w.places.find(p => p.id === id)
const one = (w, id) => w.people.find(p => p.id === id)

function money(w) {
  const coins = w.people.map(p => p.coins).sort((x, y) => x - y)
  const purchasingPower = w.people.map(p => p.coins / area(w, p.place).price).sort((x, y) => x - y)
  const total = coins.reduce((a, b) => a + b, 0)
  const share = coins.slice(-10).reduce((a, b) => a + b, 0)
  return {
    day: w.day, p10: coins[9], p50: (coins[49] + coins[50]) / 2, p90: coins[89],
    top10Pct: percent(share, total), medianMeals: round((purchasingPower[49] + purchasingPower[50]) / 2)
  }
}

// Both arms perform the gift, so income, goodwill and even the giver's own
// memory are identical. Only the recipient's recollection differs. Don't
// count repayment for a different gift if another came in the meantime.
function repayment(engine, branch, giver, recipient) {
  for (let n = 0; n < 18; n++) {
    for (const e of engine.advance(branch)) {
      const [a, b] = e.actors
      if (e.tag === 'return' && a === recipient && b === giver) return true
      if (e.tag === 'gift' && a === giver && b === recipient) return false
    }
  }
  return false
}

function aidPair(engine, w, i, sample) {
  for (let k = 0; k < w.people.length; k++) {
    const p = w.people[(17 * i + k) % w.people.length]
    if (!engine.choices(w, p.id).some(a => a.id === 'help')) continue
    const knows = structuredClone(w)
    const gift = engine.advance(knows, { personId: p.id, id: 'help' })
      .find(e => e.player && e.tag === 'gift' && e.actors[0] === p.id)
    if (!gift?.actors[1]) break
    const [, id] = gift.actors
    if (one(w, id).memories.some(e => e.tag === 'gift' && e.actors[0] === p.id && w.day - e.day <= 18)) continue
    const forgets = structuredClone(knows)
    const recipient = one(forgets, id)
    const note = recipient.memories.findIndex(e => e.id === gift.id)
    if (note < 0) break
    recipient.memories.splice(note, 1)
    const a = repayment(engine, knows, p.id, id)
    const b = repayment(engine, forgets, p.id, id)
    sample.aidTrials++
    sample.paid += Number(a)
    sample.controlPaid += Number(b)
    if (a !== b && !sample.aidExample) sample.aidExample = { day: gift.day, giver: p.id, recipient: id, paid: a, control: b }
    return
  }
  sample.invalidAid++
}

// Match naturally occurring high/low water days. Test two actual menu
// choices by the same actor from one pre-day state, holding the weather
// fixed. Compare final grain, including any downstream merchant response.
function dikePairs(engine, seed, dates, sample) {
  const prior = engine.createWorld(seed)
  for (const date of dates) {
    while (prior.day < date - 1) engine.advance(prior)
    const p = prior.people.find(a => !area(prior, a.place).levee)
    if (!p) continue
    const build = structuredClone(prior)
    const work = structuredClone(prior)
    engine.advance(build, { personId: p.id, id: 'repair' })
    engine.advance(work, { personId: p.id, id: 'work' })
    if (build.weather !== work.weather || build.water !== work.water || (work.water >= 24 && work.water <= 77)) {
      sample.invalidDikes++
      continue
    }
    const delta = area(build, p.place).food - area(work, p.place).food
    sample.disasters.push({day:date,actor:p.id,place:p.place,water:build.water,
      repair:area(build,p.place).food,work:area(work,p.place).food,delta})
    sample.dikeTrials++
    sample.extraFood += delta
    if (!sample.dikeExample || delta < sample.dikeExample.delta) {
      sample.dikeExample = { day: date, actor: p.id, place: p.place, water: build.water, delta }
    }
  }
}

function observe(engine, seed, days) {
  const w = engine.createWorld(seed)
  const sample = {
    seed, days, boundary: 0, invalidBonds: 0, longestHostile: 0, maxSilence: 0,
    hungryDays: 0, longestHunger: 0, saturated: 0, negativePartnerDays: 0,
    negativeAllyDays: 0, firstMonth: 0, poorestQuarter: 0, wealth: [],
    aidTrials: 0, paid: 0, controlPaid: 0, invalidAid: 0,
    dikeTrials: 0, extraFood: 0, invalidDikes: 0, disasters:[]
  }
  const roster = new Map(w.people.map(p => [p.id, p]))
  const locations = new Set(w.places.map(l => l.id))
  const houses = new Set(w.factions.map(f => f.id))
  const previous = new Map(w.people.map(p => [p.id, p.home]))
  const hostile = new Map(), hunger = new Map(), last = new Map()
  const report = new Set(), visitors = new Set(), seasons = new Set(), climates = new Set(), latePoor = new Set()
  const shocks = []
  const quotes = new Set()
  let visits = 0
  const problem = (type, id, reason) => {
    sample[type]++
    sample[type + 'Example'] ??= { day: w.day, id, reason }
  }
  if (roster.size !== 100 || locations.size !== 7 || houses.size !== 6) problem('boundary', seed, '名册规模异常')
  // Six regular probes per seed, covering the full evaluation period.
  const probe = new Set(Array.from({ length: 6 }, (_, i) => 1 + Math.floor(i * (days - 19) / 5)))
  for (let day = 1; day <= days; day++) {
    const today = day === 1 ? w.events : engine.advance(w)
    if (w.day !== day || !validInt(w.water, 0, 100) || w.people.length !== 100 ||
      w.places.length !== 7 || w.factions.length !== 6) problem('boundary', seed, '日期、水位或世界规模异常')
    if ((w.water > 77 || w.water < 24) && day > 1 && shocks.length < 8 &&
      day - (shocks.at(-1) || -20) >= 14) shocks.push(day)
    if (w.weather) climates.add(w.weather)
    seasons.add(Math.floor((day - 1) / 90) % 4)
    const seen = new Set()
    for (const e of today) {
      report.add(e.place)
      if (e.day !== day || !locations.has(e.place)) problem('boundary', e.id, '事件日期或地点无效')
      for (const id of e.actors) {
        if (!roster.has(id) || roster.get(id).place !== e.place || seen.has(id)) problem('boundary', id, '人物重复或与现场不符')
        seen.add(id)
        last.set(id, day)
      }
    }
    for (const l of w.places) {
      if (!validInt(l.prosperity, 0, 100) || !validInt(l.price, 2, 8) || !validInt(l.food) || !validInt(l.levee)) {
        problem('boundary', l.id, '粮价、存粮、堤防或繁荣无效')
      }
      quotes.add(l.price)
      if (l.prosperity === 0 || l.prosperity === 100) sample.saturated++
    }
    for (const f of w.factions) {
      if (!validInt(f.coins) || !validInt(f.power, 0, 100)) problem('boundary', f.id, '公帑或声势无效')
      if (f.power === 0 || f.power === 100) sample.saturated++
    }
    for (const p of w.people) {
      if (!locations.has(p.place) || !houses.has(p.faction) || !validInt(p.coins) ||
        !validInt(p.hunger, 0, 9) || !validInt(p.progress) || !validInt(p.wishes) ||
        p.memories.length > 12 || p.last !== (last.get(p.id) || 0)) problem('boundary', p.id, '地点、势力、余钱、心愿或记忆无效')
      const before = previous.get(p.id)
      if (before !== p.place) {
        if (!area(w, before)?.roads.includes(p.place)) problem('boundary', p.id, '一日跨越多段道路')
        visitors.add(p.id)
        previous.set(p.id, p.place)
        visits++
      }
      for (const id in p.relations) {
        if (id === p.id || !roster.has(id) || !validInt(p.relations[id], -100, 100)) {
          problem('boundary', p.id, '无效交情对象或分值')
        }
      }
      for (const field of ['ally', 'partner']) {
        const peer = p[field]
        if (!peer) continue
        if (peer === p.id || roster.get(peer)?.[field] !== p.id || !(peer in p.relations) ||
          (field === 'partner' && (p.lead || p.age < 18))) problem('invalidBonds', p.id, field + '非双向或身份不符')
        if (p.relations[peer] < 0) {
          if (field === 'ally') sample.negativeAllyDays++
          else sample.negativePartnerDays++
          const key = p.id + '/' + field
          const old = hostile.get(key)
          const length = old?.peer === peer && old.day === day - 1 ? old.length + 1 : 1
          hostile.set(key, { peer, day, length })
          if (length > sample.longestHostile) {
            sample.longestHostile = length
            sample.hostileExample = { id: p.id, peer, field, day, score: p.relations[peer] }
          }
        }
      }
      const silent = day - (last.get(p.id) || 0)
      if (silent > sample.maxSilence) {
        sample.maxSilence = silent
        sample.silentExample = { id: p.id, day }
      }
      if (p.hunger) {
        sample.hungryDays++
        hunger.set(p.id, (hunger.get(p.id) || 0) + 1)
        sample.longestHunger = Math.max(sample.longestHunger, hunger.get(p.id))
      } else hunger.delete(p.id)
      if (day > days - 90 && p.coins < 25) latePoor.add(p.id)
    }
    if (day === Math.min(30, days)) sample.firstMonth = last.size
    if (day === 30 || day % 360 === 0 || day === days) sample.wealth.push(money(w))
    if (probe.has(day)) aidPair(engine, w, probeIndex(probe, day), sample)
  }
  sample.poorestQuarter = latePoor.size
  sample.weather = [...climates]
  sample.places = report.size
  sample.visitors = visitors.size
  sample.travelDays = visits
  sample.seasons = seasons.size
  sample.prices = [...quotes].sort((a, b) => a - b)
  // A 120-day diagnostic often observes only four floods or droughts.
  // Freeze the ordinary observation above. Complete exactly the same design
  // as the release cohort for the intervention, retaining every early pair.
  while(shocks.length<8 && w.day<1080) {
    engine.advance(w)
    if ((w.water > 77 || w.water < 24) && w.day - (shocks.at(-1) || -20) >= 14) shocks.push(w.day)
  }
  dikePairs(engine, seed, shocks, sample)
  if(sample.dikeTrials!==8) sample.invalidDikes++
  return sample
}

function probeIndex(probe, day) {
  return [...probe].indexOf(day)
}

export async function evaluate({ engine, seeds, days }) {
  const samples = seeds.map(seed => observe(engine, seed, days))
  const checks = []
  function metric(id, label, value, op, limit, unit, severity, note) {
    checks.push({ id: 'world.' + id, label, value, op, limit, unit, severity, note })
  }
  const n = days * seeds.length
  const aid = sum(samples, 'aidTrials')
  const dikes = sum(samples, 'dikeTrials')
  const paid = sum(samples, 'paid'), controls = sum(samples, 'controlPaid')
  const missing = sum(samples, 'invalidAid') + sum(samples, 'invalidDikes')
  const late = minimum(samples, 'poorestQuarter')
  const share = Math.max(...samples.map(s => s.wealth.at(-1).top10Pct))
  const sky = Math.min(...samples.map(s => s.weather.length))
  metric('bounds', '世界状态越界或实验失配', sum(samples, 'boundary') + missing, '==', 0, '处', 'hard',
    '逐日验人口、资产、交情值、所在地与出场记录，另检查接济记忆和修堤对照是否齐全。')
  metric('mutual', '双向关系异常', sum(samples, 'invalidBonds'), '==', 0, '处', 'hard',
    '逐日检查盟友和伴侣的双向指向、相识记录和结缘资格。两人好感允许不同。')
  metric('hostility', '盟友或伴侣最长连续负交情', maximum(samples, 'longestHostile'), '<=', 90, '日', 'quality',
    '同一方向、同一对象、同一身份逐日计算，低于零时计入。关系应在一季内修复或解除。')
  metric('cast', '最少首月出场居民', minimum(samples, 'firstMonth'), '==', 100, '人', 'quality',
    '按每种子前30日事件署名去重，取最少人数。')
  metric('silence', '最长连续缺席', maximum(samples, 'maxSilence'), '<=', 29, '日', 'quality',
    '根据每日事件独立核算，包括首尾空档，居民不应整月没有消息。')
  metric('weather', '天气最少种类', sky, '>=', days >= 360 ? 8 : 5, '种', 'quality',
    '逐种子去重取最小。整年需出现八种天候，快速模式至少覆盖春季五种的数量。')
  metric('mobility', '最少实际出行居民', minimum(samples, 'visitors'), '>=', days >= 360 ? 80 : 30, '人', 'quality',
    '按前后两日实际所在地变动去重，首日与家乡对比。各地覆盖见样本。')
  metric('saturation', '繁荣与声势触顶触底占比', percent(sum(samples, 'saturated'), 13 * n), '<=', 5, '%', 'quality',
    '七地繁荣与六方声势中恰为0或100的总次数，除以所有观察次数。')
  metric('wealth', '期末前十人余钱份额峰值', share, '<=', 40, '%', 'quality',
    '每种子最后一日前十位富户持有全体余钱的比例，取最高值。各分位和中位余钱能买几份粮见样本。')
  metric('cash', '末季最低周转吃紧人数', late, '>=', 1, '人', 'watch',
    '每种子末90日内至少一天不足25文的居民去重人数。零表示低余钱条件未触发，不要求制造贫困。')
  metric('hunger', '最长连续饥饿', maximum(samples, 'longestHunger'), '<=', 7, '日', 'quality',
    '逐人统计日终饥饿值持续为正的日数，含恢复期。共' + sum(samples, 'hungryDays') + '人日。')
  metric('aid', '记住接济带来的还款率增量', percent(paid - controls, aid), '>=', 15, '个百分点', 'quality',
    '同一接济后只移除对照组受助者的该条记忆。18日内向原出资者首次还款，重复获赠时截止。' +
    aid + '对中保留组' + paid + '次，对照组' + controls + '次。')
  metric('dike', '灾日修堤比接活多留的粮', round(rate(sum(samples, 'extraFood'), dikes)), '>=', 9, '份', 'quality',
    '每种子取相隔至少14天的前8个自然水旱日，同人同地、原先无堤防、同水位。即使快速组也追踪到第8次，最迟第1080日。' + dikes +
    '对比较日终存粮均差，目标含直接添粮六份和至少一半减灾量。')
  return { checks, samples }
}
