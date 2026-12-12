import { initPlans, pursue } from './intent.js'
import { remember, decline, gratitude } from './keeps.js'
import { residents } from './cast.js'
import { initCommerce, businessChoices, businessAction, tradeDay } from './commerce.js'
import { initSocial, afterDay } from './social.js'

// The river and encounters share this generator. A save consists entirely of
// JSON data, including the generator cursor. Reading options never draws a roll.
function random(w) {
  w.rng = (Math.imul(w.rng, 1664525) + 1013904223) >>> 0
  return w.rng / 4294967296
}
const roll = (w, n) => Math.floor(random(w) * n)
const pick = (w, xs) => xs[roll(w, xs.length)]
const clamp = (x, lo = 0, hi = 100) => Math.max(lo, Math.min(x, hi))
const byId = (xs, id) => xs.find(x => x.id === id)
const present = (w, id) => w.people.filter(p => p.place === id)
const opinion = (a, b) => a.relations[b.id] || 0
const season = w => Math.floor((w.day - 1) / 90) % 4

const valley = [
  ['gorge', '黑石峡', '上游两壁如削，分水祠前的石刻量着下游七处的安危。', 66, 49, ['ridge', 'ferry']],
  ['ridge', '赤眉岭', '山道旁茶棚林立，驮队带下山货，换回盐和布。', 82, 48, ['gorge', 'town', 'reed']],
  ['reed', '芦荡', '北岸芦苇深处藏着莲塘与盐滩，水鸟比过路人更认得小径。', 97, 56, ['ridge', 'ferry', 'dye']],
  ['town', '临山县城', '县衙、义仓和百工铺子隔街相望，东门一开便能听见船歌。', 112, 76, ['ridge', 'ferry', 'kiln']],
  ['ferry', '白龙渡', '鹭江在城东拐了个弯。船棚挨着旧祠，水边一排木桩拴着散船。', 62, 68, ['gorge', 'town', 'reed', 'kiln', 'dye']],
  ['kiln', '南岸窑场', '沿山起窑，火昼夜不熄。瓷坯顺岸装船，赶往下游各埠。', 63, 62, ['town', 'ferry', 'dye']],
  ['dye', '青衣埠', '渡口下游三十里，桑树下有半圆的灶。新染的布一竿竿晾到江边。', 83, 65, ['reed', 'ferry', 'kiln']]
]
const houses = [
  ['boat', '渡口散船', '靠一支篙走江，力保船家的系船地。', 41],
  ['guild', '临山船行', '掌揽货源与泊位，看重运价和商路。', 67],
  ['dye', '青禾染坊', '沿水开坊，替染工争一条干净的活水。', 49],
  ['court', '巡江所', '管水路、义仓和巡河差事，肩上还有县衙的考成。', 62],
  ['wild', '山泽盟', '山林与水泽间的松散同盟，护着百灵栖息之地。', 46],
  ['sky', '司天台', '掌管祠祀、雨税和调水之术，重视各处水情。', 74]
]

function change(a, b, delta, back = delta) {
  a.relations[b.id] = clamp(opinion(a, b) + delta, -100)
  b.relations[a.id] = clamp(opinion(b, a) + back, -100)
}
function record(w, kind, place, participants, title, text, weight, player = false, tag = '') {
  const e = {
    id: 'e' + ++w.serial, day: w.day, weather: w.weather, water: w.water,
    kind, place, actors: participants.map(p => p.id), title, text, weight, player, tag
  }
  w.events.push(e)
  for (const p of participants) {
    p.memories.push(e)
    if (p.memories.length > 12) p.memories.shift()
    p.last = w.day
  }
  return e
}

export function createWorld(seed = 7321, rules = 4) {
  if (!Number.isSafeInteger(seed)) throw new RangeError('山河种子须为整数')
  if (![1,2,3,4].includes(rules)) throw new RangeError('未知的世界规则')
  const w = {
    seed, rng: seed >>> 0, serial: 0, day: 1, weather: '晴', water: 47,
    places: valley.map(([id, name, desc, food, prosperity, roads]) =>
      ({ id, name, desc, food, prosperity, roads: [...roads], price: 3, levee: 0 })),
    factions: houses.map(([id, name, desc, power]) => ({ id, name, desc, power, coins: power * 5 })),
    events: [], people: []
  }
  w.people = residents(w.places).map(p => ({
    ...p, job: p.role, place: p.home, coins: 40 + roll(w, 160), partner: null, ally: null,
    memories: [], relations: {}, last: 0, progress: 0, wishes: 0,
    // Hunger and personal priorities steer the next encounter.
    hunger: 0, bold: /好强|好胜|精明|急性子|泼辣|果断|火爆|固执/.test(p.trait),
    generous: /热心|仗义|厚道|护短|心软|温厚|大方|豪爽/.test(p.trait)
  }))
  // Existing saves replay the exact 1.0 data shape and sequence of RNG calls.
  if (rules >= 2) {
    w.rules = rules
    for (const p of w.people) Object.assign(p, {
      outlay: 0, invested: 0, lastInvestment: 0, strains: {}
    })
  }
  for (const p of w.people) {
    const neighbours = present(w, p.home).filter(b => b !== p)
    for (let i = 0; i < 3; i++) {
      const q = neighbours.splice(roll(w, neighbours.length), 1)[0]
      change(p, q, p.faction === q.faction ? 15 : roll(w, 42) - 15)
    }
  }
  const [pei, shi, zhi, shen, hu] = w.people
  pei.coins = 1780
  shi.coins = 324
  change(pei, shi, 74, 80)
  change(pei, hu, -51, -36)
  change(pei, zhi, 18, 12)
  change(pei, shen, 9, 4)
  pei.coins -= 6
  shi.coins -= 18
  byId(w.places, 'ferry').food += 12
  record(w, '生计', 'ferry', [pei, shi], '顺风船捎来救急粮',
    '“裴老二，这趟算我请！”石大有把留着开铺的一串钱拍在船头。裴野扶好跳板，把人和粮都送上岸，自己倒贴了六文脚钱。', 5)
  record(w, '势力', 'dye', [zhi], '青禾染坊开门收新徒',
    '白栀把一匹花了色的布裁成了十二条围裙。“怕染坏了？这匹便是我昨儿染的。”', 4)
  record(w, '奇遇', 'town', [shen], '县衙旧图多了一道河',
    '沈雁回揭开县志上粘住的两页，指腹一抹，细细一道青线从纸缝里伸出来，绕过了整座县城。', 4)
  if (rules>=3) {
    for (const p of w.people) p.keeps=[]
    if (rules>=4) initSocial(w)
    initPlans(w)
    if (rules>=4) initCommerce(w)
  }
  dailyScenes(w, null)
  if (rules>=3) remember(w,w.events)
  if (rules>=4) {
    tradeDay(w,record,0)
    afterDay(w,w.events)
  }
  return w
}

// Personal projects also depend on the purse of the patron. Keeping the
// coffers full conflicts with spending them for one district's well-being.
const projects = {
  pei: ['送一趟平安渡', '叫熟识的船家一起免了这趟渡钱。摆渡的空船也没闲着，回程捎来满舱米', 'food'],
  shi: ['摆摊试卖热粉', '跟摊主借了口锅，先给排队的脚夫一人烫一碗。整条街都闻见葱油味', 'market'],
  zhi: ['挂出新染的春青', '将一匹春青裁成七幅，挂得满街都是。几个远道来的布商当场便问起了价', 'market'],
  shen: ['勘验旧水痕', '蹲到水边量了旧痕，比着旧簿画了道墨线。人们照着这条线迁走低处的米袋', 'levee'],
  hu: ['筹办一场船市', '把船家和收货商请到一处，茶还没凉，十几笔生意已经谈妥', 'market'],
  fan: ['引水疏渠', '算好水势，借上游来水带走了渠内淤沙。两岸的田埂总算出了一口气', 'levee'],
  tao: ['开仓平粜', '让人把存粮抬到街心，当场定下平价，肯卖给小户的商家都能领一份新粮', 'food'],
  jiang: ['查清公仓账目', '对着蜡烛重算了三遍旧账。少掉的粮袋，原来叫搬运的错送到了东仓', 'food'],
  boat: ['接应满载的客船', '带人腾出栈桥上的空地，让满载粮食的客船早早卸完了货', 'food'],
  guild: ['盘活一条商路', '请来两地的客商，一起画了条绕过险滩的商路。明早便能发第一趟货', 'market'],
  dye: ['张罗布市', '拿出当季新货，借着一串灯笼的亮光，硬是把早市做到了天黑', 'market'],
  court: ['巡视河堤', '沿堤走了一圈，在土坡上发现了几道细缝。天黑前，细缝全给填实了', 'levee'],
  wild: ['寻山泽野粮', '照着鸟群觅食的方向，领街坊找到一处结满野果的林子，挑熟的摘了半树', 'food'],
  sky: ['立石记水', '叫人就地刻下几道水尺，每处低洼地都派了人看守', 'levee']
}
const effects = { food: '添十八份粮', market: '繁荣增八，自己得六文', levee: '加固堤防抵御十二日水旱' }
const project = a => projects[a.id] || projects[a.faction]

// Players take one active turn. A choice is rebuilt from the current state
// at execution time, so imported or stale input cannot invent an outcome.
function menu(w, actor) {
  const loc = byId(w.places, actor.place)
  const friends = present(w, actor.place).filter(p => p !== actor)
    .sort((a, b) => opinion(actor, b) - opinion(actor, a))
  const best = friends[0]
  const poor = [...friends].sort((a, b) => a.coins - b.coins)[0]
  const rival = friends.at(-1)
  const work = actor.id === 'pei' ? '撑船挣脚钱' : '做一趟营生'
  const actions = [
    { id: 'work', label: work, detail: '接下' + loc.name + '的急差，另赚十二文，心愿向前一步。' },
  ]
  const org = byId(w.factions, actor.faction)
  if (org.coins >= 18) {
    const [label, , effect] = project(actor)
    actions.push({ id: 'skill', label, detail: '取' + org.name + '公帑十八文，' + effects[effect] + '，势力声望增三。' })
  }
  actions.push({ id: 'repair', label: '修堤护粮', detail: '垒高石堤抵挡水旱，添六份存粮，当地繁荣增三。' })
  if (best) actions.push({ id: 'visit', label: '拜访' + best.name, detail: '与' + best.name + '说句知心话，交情加深。', target: best })
  if (poor && actor.coins >= 8) actions.push({ id: 'help', label: '接济' + poor.name, detail: '送八文给手头最紧的' + poor.name + '。这份人情日后也许有回音。', target: poor })
  if (rival && opinion(actor, rival) < 0) actions.push({ id: 'peace', label: '与' + rival.name + '和解', detail: '请街坊作证，道个歉，把旧怨放一放。', target: rival })
  if (loc.food >= 5) actions.push({ id: 'trade', label: '赶集售粮', detail: '替粮铺卖出五份米，赚' + (loc.price * 2) + '文。势力公账也有进项。' })
  for (const id of loc.roads) {
    const dst = byId(w.places, id)
    actions.push({ id: 'move-' + id, label: '前往' + dst.name, detail: '离开' + loc.name + '，去' + dst.name + '结交当地人。', dst })
  }
  if (w.rules>=4) actions.push(...businessChoices(w,actor))
  return actions
}

export function choices(w, personId) {
  const actor = byId(w.people, personId)
  return actor ? menu(w, actor).map(({ id, label, detail }) => ({ id, label, detail })) : []
}

function play(w, a, { id, target: b, dst }) {
  if (id.startsWith('biz-')) return businessAction(w,a,id,record,w.day-1)
  const loc = byId(w.places, a.place)
  const org = byId(w.factions, a.faction)
  const who = a.name
  const emit = (kind, title, text, tag) => record(w, kind, a.place, b ? [a, b] : [a], title, text, 5, true, tag)
  a.progress += 5
  if (dst) {
    a.place = dst.id
    emit('行旅', who + '动身去往' + dst.name, who + '在' + loc.name + '收好行囊，赶在暮色落下前到了' + dst.name + '。连落脚的地方都还没找，先跟街边摊主问了米价。')
  } else if (id === 'work') {
    a.coins += 12
    a.progress += 8
    emit('生计', who + '接下了一桩急差', who + '把同行推掉的活儿赶在收摊前做完，挣了十二文。离“' + a.goal + '”又近了一步。')
  } else if (id === 'skill') {
    const [label, story, effect] = project(a)
    org.coins -= 18
    org.power = clamp(org.power + 3)
    if (effect === 'food') loc.food += 18
    if (effect === 'levee') loc.levee = Math.max(12, loc.levee)
    if (effect === 'market') {
      a.coins += 6
      loc.prosperity = clamp(loc.prosperity + 8)
    }
    emit(effect === 'levee' ? '山水' : '势力', who + '出面' + label, who + story + '。', 'project')
  } else if (id === 'repair') {
    loc.food += 6
    loc.levee = Math.min(14, loc.levee + 5)
    loc.prosperity = clamp(loc.prosperity + 3)
    emit('山水', who + '领人把险堤补牢', who + '带人顺着水痕砌好一截护堤，还从干燥的夹墙里抢出六份完好的米。')
  } else if (id === 'trade') {
    a.coins += loc.price * 2
    loc.food -= 5
    org.coins += 3
    emit('生计', who + '把五份米卖出了手', who + '吆喝到嗓子发哑，一笔生意落袋' + loc.price * 2 + '文。' + org.name + '也分得三文。')
  } else if (id === 'help') {
    change(a, b, 5, 24)
    a.coins -= 8
    b.coins += 8
    if (w.rules>=4) b.visitUntil = w.day+18
    emit('交游', who + '为' + b.name + '解了急', who + '将八文钱搁在' + b.name + '掌心，合上那几根手指。“有余钱再还。”', 'gift')
  } else if (id === 'peace') {
    change(a, b, 32, 28)
    emit('交游', who + '与' + b.name + '解旧怨', who + '当街给' + b.name + '赔了个礼。两个人一个递凳，一个倒茶，脸上总算有了点笑。', 'peace')
  } else {
    change(a, b, 18, 14)
    emit('交游', who + '去寻' + b.name + '说话', who + '把惦记多日的心愿说给' + b.name + '听。“' + a.goal + '，这事儿要是办成了，头一个请你吃酒。”')
  }
}

const skies = [
  ['晴', '多云', '细雨', '江雾', '大雨', '细雨', '晴'],
  ['晴', '多云', '大雨', '酷暑', '大雨', '酷暑', '细雨'],
  ['晴', '多云', '细雨', '江雾', '北风', '晴', '晴'],
  ['晴', '多云', '北风', '落雪', '北风', '江雾', '落雪']
]
function weather(w) {
  const s = season(w)
  w.weather = pick(w, skies[s])
  const flow = { 大雨: 16, 细雨: 6, 晴: -3, 酷暑: -12, 北风: -5, 落雪: 2, 江雾: 1, 多云: 0 }
  w.water = clamp(w.water + Math.round(([45, 53, 52, 46][s] - w.water) * .16) + flow[w.weather] + roll(w, 5) - 2)
}

// Food has already been paid for. Keep household spending separate from
// savings earmarked for the resident's wish. A missed meal can unlock savings.
function settle(w, p, loc) {
  const lodging = p.home !== loc.id && (w.day + p.age) % 3 === 0
  const charcoal = season(w) === 3 && (w.day + p.age) % 5 === 0
  // When the purse falls below a month's grain bill, neighbours share
  // oil and firewood. Travellers still have to cover their lodging.
  const pool = p.coins < 30 * loc.price && (w.day + p.age) % 2 === 1
  const cost = Number(!pool) + Number(lodging) + Number(charcoal)
  // Households defer nonessential spending before using their last two meals.
  p.outlay = Math.min(Math.max(0, p.coins - 2 * loc.price), cost)
  p.coins -= p.outlay
  const spare = Math.max(0, p.coins - 10 * loc.price)
  p.lastInvestment = w.day % 30 ? 0 : Math.floor(spare / 5)
  p.coins -= p.lastInvestment
  p.invested += p.lastInvestment
}

// The morning roster stays valid until journey(). Build it after any player
// travel and preserve resident order, since it controls the sequence of rolls.
function morningRoster(w) {
  const groups = new Map()
  for (const loc of w.places) groups.set(loc.id, [])
  for (const resident of w.people) groups.get(resident.place).push(resident)
  return groups
}

// The valley trades beyond its borders. Nearby farms, passing merchants and
// patrons supply food and wages. Scarcity changes prices, pay and power.
function economy(w, groups, morningFood) {
  const risk = w.water > 77 || w.water < 24
  const short = []
  const losses = []
  for (const loc of w.places) {
    const group = groups.get(loc.id)
    const harm = risk && !loc.levee
    if (loc.levee) loc.levee--
    const loss = harm ? 6 : 0
    const imports = (loc.price - 3) * 2
    const harvest = 11 + roll(w, 7) - 3 + imports - loss + (season(w) === 2 ? 2 : 0)
    loc.food = clamp(loc.food + harvest, 0, 180)
    // Rotate the first place in line. No single household bears every shortage.
    const offset = roll(w, group.length)
    for (let i = 0; i < group.length; i++) {
      const p = group[(i + offset) % group.length]
      const org = byId(w.factions, p.faction)
      const pay = 2 + roll(w, 5) + (loc.prosperity >= 70 ? 1 : 0) - (harm ? 2 : 0)
      p.coins += pay
      if (w.rules >= 2 && p.hunger && p.coins < loc.price && loc.food && p.invested) {
        const emergency = Math.min(p.invested, 3 * loc.price - p.coins)
        p.coins += emergency
        p.invested -= emergency
        p.drawn = (p.drawn ?? 0) + emergency
      }
      if (loc.food > 0 && p.coins >= loc.price) {
        loc.food--
        p.coins -= loc.price
        p.hunger = Math.max(0, p.hunger - 1)
        if (random(w) < .25) org.coins++
      } else {
        // If a household still hasn't eaten after a missed meal, the other
        // houses can buy food on the open market. Keep one project's cost
        // in reserve and charge the actual sponsor, never conjure free food.
        const donor = w.rules >= 2 && p.hunger > 0 && org.coins < loc.price
          ? w.factions.reduce((a,b) => a.coins >= b.coins ? a : b)
          : org
        if (donor.coins >= loc.price + (donor === org ? 0 : 18)) {
          donor.coins -= loc.price
          if (donor !== org) donor.relief = (donor.relief ?? 0) + 1
          p.hunger = w.rules >= 2 ? Math.max(0, p.hunger - 1) : Math.min(8,p.hunger)
          if (random(w) < .2) donor.power = clamp(donor.power - 1)
        } else if (w.rules >= 4 && p.hunger >= 1 && loc.food > 0 &&
          w.factions.reduce((sum,f) => sum + f.coins, p.coins) >= loc.price) {
          // Support recovery after a missed meal too. Requiring two missed
          // meals would strand people alternating between hunger 1 and 2.
          // The household and its own house contribute first.
          const self = p.coins, aid = loc.price - self
          const local = Math.min(aid, org.coins)
          org.coins -= local
          let owed = aid - local
          if (owed) {
            const others = w.factions.filter(f => f !== org).sort((a,b) => b.coins - a.coins)
            // Spend other houses' spare cash before touching project reserves.
            for (const reserve of [18, 0]) {
              for (const f of others) {
                const paid = Math.min(owed, Math.max(0, f.coins - reserve))
                f.coins -= paid
                owed -= paid
                if (!owed) break
              }
              if (!owed) break
            }
          }
          p.relief = { day:w.day, place:loc.id, price:loc.price, self, aid }
          p.coins = 0
          loc.food--
          p.hunger--
        } else p.hunger = Math.min(p.hunger + 1, 9)
      }
      if (w.rules >= 2) settle(w, p, loc)
      if (!p.hunger && (p.coins > 40 || p.generous)) p.progress += random(w) < .25 ? 1 : 0
    }
    loc.price = clamp(3 + Math.round((group.length * 5 - loc.food) / 26), 2, 8)
    const trend = loc.food < group.length * 2 ? -2 : loc.food >= 100 ? 1 : 0
    const drift = Math.round((56 - loc.prosperity) / 20)
    loc.prosperity = clamp(loc.prosperity + trend + drift + roll(w, 5) - 2 - (harm ? 3 : 0))
    // A damaged village with full granaries needn't displace a hungry one
    // on the relief route. Allow a three-day safety margin after a disaster.
    // In 2.0 the relief boat sets out before workers finish repairing the
    // bank. Use the morning stock and common forecast, so protecting a
    // village doesn't cancel a delivery already on its way.
    const needsAid = w.rules>=3 && risk ? morningFood.get(loc.id) < group.length * 3 :
      w.rules >= 2 ? loc.food < group.length * (harm ? 3 : 1) : harm || loc.food < group.length
    if (needsAid) short.push(loc)
    if (harm) losses.push(loc)
  }
  for (const org of w.factions) {
    org.coins = Math.max(0, org.coins - Math.floor(org.coins / 45))
    if (w.day % 3 === 0) org.power = clamp(org.power + Math.round((50 - org.power) / 15) + (org.coins > 280 ? 1 : org.coins < 25 ? -1 : 0))
  }
  return { short, losses }
}

export function advance(w, action = null, bellTurn = false) {
  const actor = action && byId(w.people, action.personId)
  const selected = actor && menu(w, actor).find(x => x.id === action.id)
  if (action !== null && !selected) throw new RangeError('当下无法采取这个行动')
  const start = w.events.length
  w.day++
  weather(w)
  const morningFood = w.rules>=3 && (w.water>77 || w.water<24) ?
    new Map(w.places.map(l=>[l.id,l.food])) : null
  if (actor) play(w, actor, selected)
  const groups = morningRoster(w)
  const { short, losses } = economy(w, groups, morningFood)
  // A frequently controlled resident would never enter the automatic cast.
  // Incorporate the reward into this very turn so the player needn't wait.
  if (actor && actor.progress >= 100) {
    grant(w, actor)
    w.events[start].text += '街坊还替' + actor.name + '的心愿凑了三十六文。'
  }
  if (losses.length) {
    const loc = pick(w, losses)
    const observer = pick(w, groups.get(loc.id).filter(a => a.last !== w.day))
    if (observer) {
      const flood = w.water > 77
      record(w, '山水', loc.id, [observer],
        loc.name + (flood ? '水涨漫过石阶' : '水落露出浅滩'),
        observer.name + (flood ? '看着水漫过头两级石阶，赶紧招呼街坊把米袋搬高。' : '在沟底翻起一块石头，底下一滴水都没了。') +
          '这回' + loc.name + '少收了六份粮。', 4)
    }
  }
  dailyScenes(w, actor, short, groups)
  if (w.rules>=4) {
    const reserve = Number(bellTurn && !action)
    tradeDay(w, record, Number(w.events.length - start + reserve < 16))
  }
  const today = w.events.slice(start)
  if (w.rules>=3) remember(w,today)
  // The bell story rewrites today's title before anyone remembers its effect.
  if (w.rules>=4 && !bellTurn) afterDay(w,today)
  // Reports append in chronological order, so only a prefix can expire.
  let first = 0
  while (first < start && w.events[first].day <= w.day - 45) first++
  if (first) w.events = w.events.slice(first)
  return today
}

function select(w, list, score) {
  let best
  let high = -Infinity
  for (const p of list) {
    const value = score(p) + random(w) * 12
    if (value > high) {
      high = value
      best = p
    }
  }
  return best
}

// A favour lasts until repaid, forgotten or too distant in time. More recent
// memories supersede old ones. Store immutable facts; never edit an old issue.
function owed(a, b, day) {
  for (let i = a.memories.length - 1; i >= 0; i--) {
    const e = a.memories[i]
    if (e.day < day - 18) break
    if (e.tag === 'return' && e.actors[0] === a.id && e.actors[1] === b.id) return false
    if (e.tag === 'gift' && e.actors[1] === a.id && e.actors[0] === b.id) return true
  }
  return false
}

// Recycle a scene only after other scenes from the same group have run.
// Pick once even when a particular character's scene takes precedence.
function scene(w, group, options, preferred = null) {
  const offset = roll(w, options.length)
  const recent = new Set()
  for (let i = w.events.length - 1; i >= 0 && w.events[i].day >= w.day - 2; i--) recent.add(w.events[i].tag)
  if (preferred && !recent.has(preferred[2])) return preferred
  for (let i = 0; i < options.length; i++) {
    const j = (offset + i) % options.length
    if (!recent.has(group + j)) return [...options[j], group + j]
  }
  return [...options[offset], group + offset]
}

// Personal details and the actual site matter more than the price of the day.
// These are scenes two people could witness. Private secrets stay off the wire.
function localScene(w, a, b, loc) {
  if (b.lead && !a.lead) return localScene(w, b, a, loc)
  const x = a.name
  const y = b.name
  const here = {
    pei: ['裴野替一条小船作保', y + '问裴野，怎么敢给陌生船家作保。裴野掸掉裤腿上的泥，“他那船底补了九回，赖账的人哪有这么心疼船。”'],
    shi: ['石大有摆起了试吃摊', '石大有把两碗米粉推到' + y + '跟前，非要分出高下。等两碗都见了底，才承认用的是同一锅汤。'],
    zhi: ['白栀剪开一匹上好青绸', y + '还在替这匹绸心疼，白栀已扯出夹层里一股发霉的线。“这点亏我吃了。卖到外头去，坏的可就不止一匹。”'],
    shen: ['沈雁回循泥痕问路', '沈雁回请' + y + '认认一块鞋底泥。听说泥里夹的是染坊的蓝靛，转身就向布商借了张货单。'],
    hu: ['胡三魁暂免半日船钱', y + '夸胡三魁难得大方。胡三魁笑着拿算盘一拨，“空船来，空船去，我挣谁的钱？”'],
    fan: ['范承泽给水图补上两笔', y + '在图上点出一条只够鱼虾穿过的细沟。范承泽算了半晌，亲手把行水线移开了两寸。'],
    tao: ['陶照下街问起粮价', '陶照拦住' + y + '问今日米价，听罢回头看了看跟班。跟班忙把手里那张写着旧价目的纸折了起来。'],
    jiang: ['蒋延年从旧账找出余钱', '蒋延年发现一笔脚钱记了两回，拉着' + y + '重数铜钱。三遍数下来，还真多出两碗米粉的钱。']
  }
  if (a.lead) return [...here[a.id], 'lead-' + a.id]
  if ((w.day + a.age) % 4 === 0) {
    return [x + '为心愿寻来帮手', '“' + a.goal + '，最缺什么？”' + y + '捋起袖子。' + x + '把磨得光亮的一张小凳递过去，先请这位帮手坐下。', 'goal-help']
  }
  if (a.kind === '妖' && w.day % 3 === 0) {
    return [x + '露出原身解围', '卖画的说从没见过会说话的' + a.species + '。' + x + '当场现了原身，' + y + '替画摊接过笔，写下六个大字，“看画不要挤人”。', 'shape']
  }
  const places = {
    ridge: [x + '帮山客送回迷途的骡子', '山腰的茶客听见' + x + '吹了三声口哨。' + y + '循声拐过石壁，果然瞧见走丢的骡子在打着转儿嚼草。'],
    town: [x + '替街坊认出伪印', x + '拿一张告示迎着光，指给' + y + '看。县里的印少了半个角，这张印出来的倒周周正正。'],
    ferry: [x + '为来客挑中一条船', '渡头的船挤得找不见岸，' + x + '偏指着最旧的那条。' + y + '踩上去跺了两脚，船稳得连舱里的豆子都没滚。'],
    reed: [x + '领人寻回两筐菱角', x + '认出浮在苇根上的半片竹篾。' + y + '脱鞋下水摸索，竟从水草底下扯出了两筐菱角。'],
    dye: [x + '赶在涨潮前收布', x + '扯住长布一头，' + y + '接住另一头。两人一气收完了临水三排晾架，袖子一边蓝一边青。'],
    kiln: [x + '在碎瓷堆里挑出宝贝', '窑工倒出一筐碎瓷，' + x + '从中挑出几片颜色最亮的。' + y + '拿湿泥一拼，小小一尾游鱼跃上了墙。'],
    gorge: [x + '沿峡谷找出一条近道', x + '和' + y + '顺着石缝里的青苔爬了半日，回头看，旧祠那两棵树已经到了脚底下。']
  }
  return [...places[loc.id], 'street-' + loc.id]
}

function encounter(w, a, pool, loc) {
  const b = select(w, pool.filter(q => q !== a), q => {
    const history = Math.abs(opinion(a, q)) / 14
    const bond = a.ally === q.id ? 4 : a.partner === q.id ? 2 : 0
    const need = a.generous && (q.hunger || q.coins < 25) ? 5 : 0
    return history + bond + need + (owed(a, q, w.day) ? 30 : 0)
      - (a.memories.at(-1)?.actors.includes(q.id) ? 7 : 0)
  })
  const x = a.name
  const y = b.name
  const both = x + '与' + y
  const respect = Math.min(opinion(a, b), opinion(b, a))
  const emit = (kind, title, text, weight, tag) => record(w, kind, loc.id, [a, b], title, text, weight, false, tag)
  const rival = (a.faction === 'guild' && b.faction === 'boat') || (a.faction === 'boat' && b.faction === 'guild')
  const pressure = (loc.price >= 5 ? .18 : 0) + (rival ? .20 : 0) + (a.bold ? .09 : 0) + (a.hunger ? .16 : 0)
  a.progress += 2
  b.progress++
  if (owed(a, b, w.day) && a.coins >= 8) {
    a.coins -= 8
    b.coins += 8
    change(a, b, 10, 16)
    return emit('交游', x + '还上了那八文钱', x + '把八枚铜钱一枚枚数给' + y + '听。“欠你的人情还在，钱先清了。”', 4, 'return')
  }
  if (a.ally === b.id && b.coins > 0 && random(w) < .08 + pressure * .4) {
    a.ally = b.ally = null
    change(a, b, -50, -76)
    const sum = Math.min(15, b.coins)
    a.coins += sum
    b.coins -= sum
    loc.prosperity = clamp(loc.prosperity - 4)
    const ending = a.lead ? x + '坚持退了合约，只拿走垫过的' + sum + '文钱。' + y + '看着半扇空柜，转身摘下了两人合挂的牌子。'
      : x + '撇下' + y + '，独吞了合伙铺子里最后的' + sum + '文钱。两半刻着名字的木牌都扔进了水里。'
    return emit('纷争', both + '的旧约作废', ending, 5, 'breach')
  }
  if (!a.lead && !b.lead && !a.partner && !b.partner && respect >= 41 &&
    !(w.rules>=4 && a.network.some(n=>n.id===b.id && n.kind!=='circle')) && random(w) < .5) {
    a.partner = b.id
    b.partner = a.id
    change(a, b, 24)
    return emit('情缘', both + '互赠信物', x + '给' + y + '递了根红绳，伸回来的手腕上竟多了一根一模一样的。两人约好往后的年节一块儿过。', 5, 'love')
  }
  if (!a.ally && !b.ally && respect >= 28 && random(w) < .65) {
    if (w.rules>=3) {
      const refused = decline(w,a,b,record)
      if (refused) return refused
    }
    a.ally = b.id
    b.ally = a.id
    change(a, b, 15)
    loc.prosperity = clamp(loc.prosperity + 3)
    return emit('势力', both + '合伙开张', x + '与' + y + '在铺子门口立了块新牌，两家姓氏各占一半。往后分利也照这个法子。', 4, 'pact')
  }
  if (respect < -20 && random(w) < .42) {
    change(a, b, 34, 20)
    return emit('交游', both + '同桌和解', '僵了好些天，' + x + '先把凳子挪过来。' + y + '没说话，掰了半张热饼推过去。', 3, 'peace')
  }
  if (a.coins >= 8 && (b.hunger || b.coins < 25 || (a.generous && random(w) < .3))) {
    a.coins -= 8
    b.coins += 8
    change(a, b, 6, 19)
    return emit('生计', x + '悄悄垫上八文钱', y + '低头翻钱袋，掌柜的却摇头。“刚才' + x + '已经替你垫了八文。”', 3, 'gift')
  }
  if (random(w) < clamp(.24 + pressure - respect / 160, .05, .86)) {
    change(a, b, -14, -22)
    a.coins += 4
    loc.prosperity = clamp(loc.prosperity - 2)
    const [title, detail, tag] = scene(w, 'dispute-', [
      [x + '半路抢下了急差', x + '挤进人堆，把' + y + '快到手的活计抢了去。雇主多添了四文催人快走。'],
      [both + '为秤争执', x + '从秤砣底下抹出一团泥，讨回四文。' + y + '指着秤杆说，这生意从今日起就算断了。'],
      [both + '闹上街头', x + '靠着先到半步，拿走一份四文的赏钱。' + y + '拦在门口，非要问清这半步到底是谁先迈的。'],
      [x + '截下了熟客的单子', '熟客才递来四文定钱，' + x + '一把接住。' + y + '还举着手，半天没收回来。'],
      [both + '争一处摊位', '两块铺摊的旧布重在一处，' + x + '抢先摆了个满当当。' + y + '想收回那块布，得等这笔四文的小生意做完。'],
      [both + '争论工钱', y + '刚夸口自己干得最卖力，' + x + '便抖开一张工时簿。“那你说说，这四文怎么偏偏发到了我手里？”'],
      [x + '为旧货讨回差价', x + '挑破一层厚漆，露出里头的虫眼，掌柜的只好让了四文。替店家说好话的' + y + '顿时下不来台。'],
      [both + '闹翻了饭桌', '两人凑份子搭伙，' + x + '一口咬定自己该少出四文。' + y + '端着碗就坐到了另一桌。']
    ])
    return emit('纷争', title, detail, respect < -30 ? 4 : 2, tag)
  }
  change(a, b, 11, 9)
  if (a.ally === b.id) {
    a.coins += 9
    b.coins += 9
    return emit('生计', both + '合铺分红', '铺子一天净落十八文。' + x + '数了九文给' + y + '，一枚没多，一枚没少。', 3)
  }
  if (a.partner === b.id) {
    const [title, body] = pick(w, [
      [both + '共赴灯市', both + '逛了一趟小市，出门时说好只看不买，回来时两双手共提一盏纸灯。'],
      [x + '捎来一捧野花', x + '把一把野花塞给' + y + '。花里还夹着一片叶子，叶面上拿细针点出了两个人的名字。'],
      [both + '共听一台戏', x + '攒了两张戏票，约' + y + '听戏。一散场，隔壁的人倒能把两人说的悄悄话背个七七八八。'],
      [y + '多留了一碗热饭', '忙过了饭点，' + x + '回到灶下，锅里坐着一碗温热的米饭。' + y + '趴在桌上，早就睡熟了。']
    ])
    return emit('情缘', title, body, 3)
  }
  const [title, detail, tag] = scene(w, 'friends-', [
    [x + '与' + y + '同分茶钱', x + '把路边一摊凉茶卖了个干净。' + y + '来收碗，才发觉碗底压着分给自己的三文。'],
    [both + '收到谢礼', x + '挡在前头，' + y + '从后面托了一把，总算扶住将倒的米车。车主给两人各塞了三文。'],
    [x + '留出半日的活计', x + '把赶不完的活分给' + y + '，两人恰好赶在收摊前各挣了三文。'],
    [both + '找回失物', x + '捡的荷包，' + y + '寻的失主。失主摸出六文，两人分了，够各吃一碗粉。'],
    [both + '赢了一桌彩', x + '唱上句，' + y + '接下句，硬是把满堂客人逗乐了。一桌人赏下六文，正好对分。'],
    [x + '门前多了一只竹篮', x + '一早推开门，看见阶下的竹篮还冒着热气。' + y + '人在十步开外，回头喊了一声，“明日还我篮子！”'],
    [both + '替人捎信', '来信上没写地名，只有一棵歪脖子树。' + x + '认出了树下的半块碑，' + y + '连夜把信送到了。'],
    [x + '把旧物送到新家', x + '收摊时捡了张断腿的矮桌。' + y + '只用一根竹节就补好了，天黑前送给了隔壁读书的娃娃。'],
    [both + '合送一桌酒席', x + '搬来四张方桌，' + y + '挨家挨户借齐了碗筷。原定只坐八个人的席，后来摆满了半条巷子。'],
    [x + '捡到一本无字书', '书放到灯下一烤，字一行行浮了出来。' + x + '认成了藏宝的口诀，' + y + '看了一眼，“这写的是腌萝卜。”']
  ], localScene(w, a, b, loc))
  a.coins += 3
  b.coins += 3
  loc.prosperity = clamp(loc.prosperity + 1)
  return emit('交游', title, detail, tag.startsWith('lead-') ? 3 : 2, tag)
}

const wonders = {
  gorge: ['旧祠石缝吐出一尾银鱼', '从石缝里救出条银鱼。鱼尾在水面扫了三下，浅滩底下露出一小片能种粮的黑土'],
  ridge: ['山中老茶树一夜开花', '闻着茶香拐上岔路，花树底下一溜脚印，直通猎户留下的干粮窖'],
  reed: ['芦花深处传来唱和声', '试着跟芦苇对了半阙歌。歌声一停，一筐新菱角顺波撞进了怀里'],
  town: ['县城井沿长出一圈新芽', '趴在井沿朝里看，水底一轮弯月托着只小竹篮，捞上来一看，满是能吃的根茎'],
  ferry: ['空船回渡载来稻香', '拿竹篙钩住一只空船。掀开船板，底下整整齐齐码着几袋米，袋口都别着芦花'],
  kiln: ['冷窑灰里冒出金穗', '扫开一层窑灰，底下竟有一捧金色谷穗，凑到耳边一摇，听得见水声'],
  dye: ['染缸倒映半亩荷塘', '在缸面上瞧见一片荷塘，伸手一探，摸出几节脆生生的藕来']
}
function harvest(w, loc, p) {
  loc.food += 7
  p.progress += 4
  const seen = w.events.slice(-140).some(e => e.place === loc.id && e.tag === 'wonder')
  if (!seen && random(w) < .45) {
    const [title, detail] = wonders[loc.id]
    record(w, '奇遇', loc.id, [p], title, p.name + detail + '。', 4, false, 'wonder')
  } else {
    const cargo = pick(w, ['米粮', '豆饼', '干鱼', '麦粉', '栗子'])
    const [title, body, tag] = scene(w, 'supply-', [
      ['为街坊添了' + cargo, '帮人卸下七份' + cargo + '，照着门牌一家家问过去，先给家里有老小的留足。'],
      ['拿旧物换回' + cargo, '收了一车旧家具，换回七份' + cargo + '。担子轻了，再走那段上坡路也不用歇脚了。'],
      ['把' + cargo + '寄存在茶棚', '将七份' + cargo + '交给茶棚的人保管。拿针在布袋上戳了个小记号，认得的尽管来领。'],
      ['在早市淘到' + cargo, '起了个大早，头一个挤进市集，花小钱买了整整七份' + cargo + '。再想买时，摊子都撤了。'],
      ['赌赢一担' + cargo, '跟人打赌，说闭着眼也能绕回家门。七份' + cargo + '到手，才告诉人自己沿路撒了香料。'],
      ['给粮仓补上' + cargo, '趁午后仓里人少，添了七份' + cargo + '。管粮人提笔要记名字，只听见脚步声跑远了。'],
      ['拾回一车散落的' + cargo, '赶到时车轴已经折了，散落的' + cargo + '一路拾回，居然还凑齐了七份。']
    ])
    record(w, '生计', loc.id, [p], p.name + title, p.name + body, 2, false, tag)
  }
}

function journey(w) {
  const free = w.people.filter(p => p.last !== w.day)
  const a = select(w, free, p => p.hunger * 2 + (p.place !== p.home ? 2 : 0))
  if (!a) return
  const from = byId(w.places, a.place)
  const to = select(w, w.places.filter(p => from.roads.includes(p.id)), p =>
    (p.id === a.home ? 6 : 0) + p.prosperity / 24 - p.price + (byId(w.people, a.partner)?.place === p.id ? 6 : 0))
  const returning = to.id === a.home
  a.place = to.id
  const reason = returning ? '在外头绕了一圈，惦记着家里的热饭' :
    to.price < from.price ? '听说那边米价便宜了' + (from.price - to.price) + '文' :
      pick(w, ['搭上了一支赶路的商队', '揣了一张新画的路图', '跟熟客约好了见面的时辰', '想打听一桩旧事'])
  record(w, '行旅', to.id, [a], a.name + (returning ? '收拾行囊回到' : '沿路赶往') + to.name,
    a.name + reason + '，从' + from.name + '动身，入夜便在' + to.name + '落了脚。', 2)
}

function council(w, short) {
  const available = w.people.filter(p => p.last !== w.day)
  const a = select(w, available, p => short.some(l => l.id === p.place) ? 6 : 0)
  if (!a) return
  const loc = byId(w.places, a.place)
  const org = byId(w.factions, a.faction)
  if (org.coins > 22 && (short.includes(loc) || random(w) < .55)) {
    org.coins -= 22
    org.power = clamp(org.power + 3)
    loc.food += 9
    loc.prosperity = clamp(loc.prosperity + 4)
    loc.levee += 2
    const task = w.water > 77 ? '在高地搭起临时灶棚' : w.water < 24 ? '雇人下井提水煮粥' :
      pick(w, ['把热粥送到巷口', '请街坊吃一席流水饭', '给歇脚的行人添了几锅饭', '替脚夫备好了明日的口粮'])
    record(w, '势力', loc.id, [a], org.name + '拨钱救济' + loc.name,
      a.name + '从' + org.name + '支走二十二文，' + task + '。还剩九份粮食，留在本地应急。', short.includes(loc) ? 4 : 3)
  } else {
    org.coins += 16
    org.power = clamp(org.power - 2)
    loc.prosperity = clamp(loc.prosperity - 2)
    const fee = pick(w, ['铺面钱', '脚力钱', '过路费', '摊位钱'])
    record(w, '势力', loc.id, [a], org.name + '重议' + fee + '的份额',
      a.name + '替' + org.name + '收来十六文' + fee + '。有几家商户不服气，落了门板不肯再做生意。', 3)
  }
}

function grant(w, p) {
  p.progress -= 100
  p.wishes++
  p.coins += 36
  const org = byId(w.factions, p.faction)
  org.power = clamp(org.power + 3)
}

function milestone(w) {
  const p = select(w, w.people.filter(a => a.last !== w.day && a.progress >= 100), a => a.progress)
  if (!p) return
  grant(w, p)
  const sponsors = p.wishes === 1 ? '头一回有人肯为这桩心愿出钱，送来三十六文' : '街坊又凑出三十六文，给这桩心愿添了把火'
  const title = p.name + (p.wishes === 1 ? '的心愿有了眉目' : '又攒下一笔心愿钱')
  record(w, '心愿', p.place, [p], title, '“' + p.goal + '。”' + p.name + '向众人说完这句话，' + sponsors + '。', 4)
}

// A quarrel can heal in ordinary encounters first. After ten unresolved days
// the longest-standing dispute gets a letter, even across the river. Writing
// uses one available scene and never moves the recipient to the sender's town.
function correspondence(w) {
  let oldest = 0, sender, other
  for (const a of w.people) {
    for (const id in a.strains) {
      if ((a.partner !== id && a.ally !== id) || a.relations[id] >= 0) delete a.strains[id]
    }
    for (const id of [a.partner, a.ally]) {
      if (!id || a.relations[id] >= 0) continue
      const since = a.strains[id] ??= w.day
      const delay = w.day - since
      if (delay < 10 || delay <= oldest || a.last === w.day) continue
      const b = byId(w.people, id)
      if (b.last === w.day) continue
      oldest = delay
      sender = a
      other = b
    }
  }
  if (!sender) return false
  const a = sender, b = other
  const present = a.place === b.place ? [a, b] : [a]
  const sever = a.partner === b.id && Math.min(opinion(a,b),opinion(b,a)) <= -20
  const mark = a.ally === b.id && !sever ? '铺子里那场争执' : '上回的气话'
  let event
  if (sever) {
    a.partner = b.partner = null
    const shop = a.ally === b.id
    if (shop) a.ally = b.ally = null
    event = record(w, '纷争', a.place, present, a.name + '寄还了旧日的红绳',
      a.name + '把红绳卷在信里，托人交给' + b.name + '。“往后各过各的。你落在我这儿的那把伞，一道捎回去了。”' +
      (shop ? '两个人合开的铺子也分了账。' : ''), 5, false, 'part')
  } else {
    // A small concession is enough for a slight. A deep grudge takes more
    // than one exchange and can still lead to a breach in the meantime.
    change(a, b, 22, 22)
    event = record(w, '交游', a.place, present, a.name + '请人捎去一封家书',
      a.name + '提笔写起' + mark + '，写了三张纸，最后只给' + b.name +
      '捎去一行字。“我那天也有不对。赶集时，留个空给我说两句。”', 3, false, 'letter')
  }
  event.recipient = b.id
  delete a.strains[b.id]
  delete b.strains[a.id]
  return true
}

// A personal visit can put a return call on the recipient's agenda. It is
// still the actual gift in their memory that identifies a benefactor. Hunger,
// lack of spare cash or a departure prevents the extra initiative.
function returnVisit(w,p,pool,loc) {
  if (!(p.visitUntil>=w.day) || p.hunger || p.coins<8+2*loc.price) return 0
  return pool.some(q=>p!==q && owed(p,q,w.day)) ? 6 : 0
}

function dailyScenes(w, actor, short = [], groups = morningRoster(w)) {
  // Nobody can report a day's work in two places. Once the player has acted,
  // they are excluded from automatic travel and social scenes until tomorrow.
  if (actor) actor.last = w.day
  milestone(w)
  for (const loc of w.places) {
    const pool = groups.get(loc.id).filter(p => p.last !== w.day)
    const a = select(w, pool, p => (w.day - p.last) * .9 + (p.lead ? 3 : 0) + p.hunger * 2 + returnVisit(w,p,pool,loc))
    if (!a) continue
    if (pool.length === 1 || random(w) < (short.includes(loc) ? .36 : .15)) harvest(w, loc, a)
    else encounter(w, a, pool, loc)
  }
  journey(w)
  council(w, short)
  const letter = w.rules >= 2 && correspondence(w)
  let extra = 1 + roll(w, 3) - Number(letter)
  if (w.rules>=3 && w.day>1) {
    const thanks = !letter && gratitude(w,record,change)
    const plans = pursue(w,record,letter || thanks ? 1 : 2)
    extra -= plans.length + Number(thanks)
  }
  for (let i = 0; i < extra; i++) {
    const a = select(w, w.people.filter(p => p.last !== w.day), p => p.lead ? 3 : 0)
    if (!a) break
    const pool = present(w, a.place).filter(p => p.last !== w.day)
    const loc = byId(w.places, a.place)
    if (pool.length > 1 && random(w) > .3) encounter(w, a, pool, loc)
    else harvest(w, loc, a)
  }
}
