// Public events are settled before anyone draws a lesson from them. This
// module never generates a second event for a bystander or consumes a roll.
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
const directories = new WeakMap()
function roster(people) {
  if (!directories.has(people)) directories.set(people, new Map(people.map(p => [p.id, p])))
  return directories.get(people)
}
const labels = { family: '义亲', mentor: '师父', student: '徒弟', circle: '同行' }
const reverse = { family: 'family', mentor: 'student', student: 'mentor', circle: 'circle' }
const strength = { family: 25, mentor: 30, student: 24, circle: 16 }
const kin = (p, id) => p.network.find(link => link.id === id)
const count = (p, kind) => p.network.filter(link => link.kind === kind).length
const tie = (p, q, kind, e) => p.network.push({
  id:q.id, kind, label:labels[kind], day:e?.day ?? 0, eventId:e?.id ?? ''
})
function cut(a, b) {
  for (const [p, id] of [[a,b.id], [b,a.id]]) {
    const index = p.network.findIndex(link => link.kind === 'circle' && link.id === id)
    if (index >= 0) p.network.splice(index, 1)
  }
}
function link(people, a, b, kind, e) {
  if (!b || a === b) return
  const old = kin(a, b.id)
  if (old && (old.kind !== 'circle' || kind !== 'circle')) return
  if (old) cut(a, b)
  if (kind === 'circle') {
    // Keep the three most recent collaborators on both ends. A partnership
    // cannot disappear from just one person's book when a new one is made.
    for (const p of [a, b]) {
      if (count(p, 'circle') >= 3) cut(p, people.get(p.network.find(t => t.kind === 'circle').id))
    }
  }
  tie(a, b, kind, e)
  tie(b, a, reverse[kind], e)
}

export function startingMind(p) {
  return {
    duty: p.generous ? 65 : p.bold ? 39 : 50,
    fear: /谨慎|慎重|多疑|害羞/.test(p.trait) ? 64 : p.bold ? 29 : 43,
    ambition: p.bold ? 67 : p.generous ? 43 : 51,
    resolve: /执拗|倔强|固执|好强|好胜|恋旧/.test(p.trait) ? 71 : 47
  }
}

export function initSocial(w) {
  if (!(w.rules >= 4)) return
  const people = roster(w.people)
  for (const p of w.people) {
    p.mind = startingMind(p)
    p.turns = []
    p.network = []
    p.ripples = []
  }
  for (const site of w.places) {
    const locals = w.people.filter(p => p.home === site.id)
    // A local sworn household does not imply blood descent. Established leads
    // retain their own families and teachers from the book.
    const households = locals.filter(p => !p.lead)
    for (let i = 0; i < households.length; i += 2) {
      link(people, households[i], households[i + 1], 'family')
    }
    for (const student of households) {
      const master = households.filter(q => q.age >= student.age + 8 &&
        !kin(student, q.id) && count(q, 'student') < 2)
        .sort((a,b) => Number(b.faction === student.faction) - Number(a.faction === student.faction) ||
          a.age - b.age)[0]
      if (master) link(people, student, master, 'mentor')
    }
    for (const p of locals) {
      if (count(p, 'circle')) continue
      const peer = locals.filter(q => q !== p && !kin(p, q.id) && count(q, 'circle') < 2 &&
          (p.relations[q.id] ?? 0) >= 0)
        .sort((a,b) => Number(b.faction === p.faction) - Number(a.faction === p.faction) ||
          (p.relations[b.id] ?? 0) - (p.relations[a.id] ?? 0))[0]
      if (peer) link(people, p, peer, 'circle')
    }
  }
}

// Positive and negative second-hand information is kept separate from
// first-hand relations. This makes a no-rumours comparison a pure query.
export function affinity(p, id, rumors = true) {
  if (!p.network) return 0
  let score = strength[kin(p,id)?.kind] || 0
  if (rumors) for (const r of p.ripples) if (r.target === id) score += r.delta
  return clamp(score, -48, 48)
}

function recent(rows, entry) {
  if (rows.length >= 3) rows.shift()
  rows.push(entry)
}
function learn(p, e, key, toward, reason) {
  if (!p) return
  const before = p.mind[key]
  // The same shock leaves a different mark on a risk taker and a careful
  // saver. Keep a little temperament even after a lifetime of repetition.
  const target = (4 * toward + startingMind(p)[key]) / 5
  const after = clamp(before + Math.round((target - before) / 3), 0, 100)
  if (before === after) return
  p.mind[key] = after
  recent(p.turns, { day:e.day, eventId:e.id, title:e.title, key, before, after, reason })
}
function tell(people, via, target, e, delta, reason) {
  if (!via || !target || via === target) return
  // One hop only. Do not turn reports into a self-reinforcing cascade.
  for (const edge of via.network) {
    if (edge.id === target.id) continue
    const p = people.get(edge.id)
    if (!p) continue
    const old = p.ripples.findIndex(r => r.via === via.id && r.target === target.id)
    if (old >= 0) p.ripples.splice(old, 1)
    const n = edge.kind === 'circle' ? delta : Math.round(delta * 1.25)
    recent(p.ripples, { day:e.day, eventId:e.id, title:e.title, via:via.id, target:target.id, delta:n, reason })
  }
}

function business(people, e, owner, other) {
  switch (e.deal.type) {
    case 'bankrupt': case 'default': {
      const loss = e.deal.type === 'bankrupt'
      learn(owner, e, 'fear', 98, '一笔债到期却缺现钱，下一回得多留些活钱。')
      learn(owner, e, 'resolve', 82, '这次栽了跟头，落下的事还想补回来。')
      if (loss) learn(owner, e, 'ambition', 15, '破了产，先不想着扩张买卖了。')
      learn(other, e, 'fear', loss ? 91 : 74, loss ? '借出去的钱没能如数收回。' : '这回得等对方变卖家当才能收齐欠款。')
      tell(people, other, owner, e, loss ? -29 : -12, loss ? '债主吃了亏，搭伙得再掂量。' : '虽已还清欠款，周转却不宽裕。')
      if (other && loss) cut(owner, other)
      break
    }
    case 'repay':
      learn(owner, e, 'fear', 26, '欠款清了，手上敢留一点余地。')
      tell(people, other, owner, e, 16, '借款如约归还，办事有交代。')
      break
    case 'hire': case 'job': {
      const worker = e.deal.type === 'hire' ? other : owner
      const boss = e.deal.type === 'hire' ? owner : other
      learn(worker, e, 'ambition', 71, '挣到一份工钱，也想攒下自己的本钱。')
      learn(boss, e, 'duty', 76, '雇人一起做事，得顾着搭手的人。')
      tell(people, worker, boss, e, 12, '付清工钱，伙计肯再来。')
      if (worker && boss) link(people, worker, boss, 'circle', e)
      break
    }
    case 'buy': case 'sell':
      learn(owner, e, 'ambition', 89, '做成一笔买卖，想试试更大的生意。')
      link(people, owner, other, 'circle', e)
      break
    case 'borrow': learn(owner, e, 'fear', 73, '借来的本钱要按时归还。'); break
    case 'produce': learn(owner, e, 'resolve', 73, '手里有了货，想把这门营生做下去。'); break
    case 'retail': learn(owner, e, 'ambition', 86, '货物有了销路，想多做几趟。')
  }
}

export function afterDay(w, today) {
  if (!(w.rules >= 4)) return
  const people = roster(w.people)
  for (const e of today) {
    const a = people.get(e.actors[0])
    if (!a) continue
    const b = people.get(e.actors[1] || e.recipient || e.deal?.lender || e.deal?.counterparty)
    switch (e.tag) {
      case 'plan':
        if (e.arc.outcome === 'lost') {
          learn(a,e,'fear',91,'花了工夫没见回报，下回先试稳妥的法子。')
          learn(a,e,'resolve',99,'眼看只差最后一步，放不下这门活。')
          learn(a,e,'ambition',27,'这回没成，先收一收铺大摊子的心思。')
        } else if (e.arc.outcome === 'done') {
          learn(a,e,'fear',15,'办成一桩事，心里的顾虑少了些。')
          learn(a,e,'resolve',27,'先前的事有了着落，腾得出手试别的。')
          learn(a,e,'ambition',92,'尝到甜头，愿意再多迈一步。')
        } else if (e.arc.stage === 2) {
          learn(a,e,'resolve',88,'碰了钉子，宁可再重做一遍。')
        }
        if (b && e.arc.stage >= 2) link(people,a,b,'circle',e)
        break
      case 'business': business(people, e, a, b); break
      case 'gift':
        learn(b,e,'duty',98,'有人肯在急处伸手，自己也想帮人。')
        learn(a,e,'duty',82,'替人解了一回急，往后更愿意搭手。')
        tell(people,b,a,e,23,'手紧时受过接济，愿替恩人说句好话。')
        break
      case 'return':
        learn(a,e,'fear',22,'还清了旧债，不用时时绷紧钱袋。')
        tell(people,b,a,e,13,'垫的钱还了，这份信用值得记下。')
        break
      case 'pact':
        learn(a,e,'ambition',82,'有了合伙的人，想把买卖做大。')
        learn(b,e,'ambition',82,'合伙开张，多了一份盼头。')
        link(people,a,b,'circle',e)
        break
      case 'breach':
        learn(b,e,'fear',99,'合伙散了，再把家底交给旁人要多想想。')
        learn(b,e,'duty',25,'被人背约，少了几分替人担待的念头。')
        learn(a,e,'duty',17,'散了伙，把自家利益放到了前头。')
        tell(people,b,a,e,-31,'亲近的人吃了背约的亏。')
        if (b) cut(a,b)
        break
      case 'echo':
        if (e.origin?.tag === 'gift') {
          learn(a,e,'duty',97,'时隔多年，仍想把当年的好意传下去。')
          tell(people,b,a,e,18,'隔年还记得旧恩，是个长情的人。')
        } else learn(a,e,'fear',85,'不肯再试当年拆伙的险。')
        break
      case 'peace': case 'letter':
        learn(a,e,'duty',87,'肯先低头，仍看重彼此的交情。')
        learn(b,e,'fear',30,'旧怨有了转圜，松了一口气。')
        tell(people,b,a,e,9,'愿意主动消解旧怨。')
        break
      case 'part':
        learn(a,e,'fear',76,'归还红绳，心里多了些顾虑。')
        learn(b,e,'resolve',77,'旧约散了，想把自己的事先做起来。')
        break
      case 'love':
        learn(a,e,'duty',86,'约好往后的日子，心里又添了牵挂。')
        learn(b,e,'duty',86,'往后的事，得给两个人都想一想。')
        break
      default:
        if (e.kind === '山水' && !e.player) learn(a,e,'fear',97,'亲见水旱之苦，惦记起防灾的事。')
        else if (e.kind === '心愿') {
          learn(a,e,'resolve',92,'心愿有人支持，更想做到底。')
          learn(a,e,'ambition',39,'街坊出了力，不必急着攒钱了。')
        } else if (e.kind === '生计' && e.player) learn(a,e,'ambition',87,'凭手艺见了进项，还想再挣一笔。')
        else if (e.kind === '纷争') {
          learn(b,e,'fear',77,'遇到争执，往后得多留个心眼。')
          learn(b,e,'duty',35,'为了几文钱闹僵，往后少揽旁人的事。')
        }
    }
  }
}
