import { affinity as socialAffinity, startingMind } from './social.js'

// Every undertaking has a portable object. A merchant can take a pot along
// if daily travel moves them between chapters. Each row contains a purpose,
// an opening, a concrete snag, an attempted remedy and two possible ends.
const scenes = {
  trade: [
    ['试卖一锅粉', '借来缺耳的瓦锅，熬了半锅虾皮汤', '头一把粉刚下锅就黏成了团', '把粉过了一遍凉水，漏勺底下垫层竹篾', '最后一位客人连碗底的葱花也捞干净了', '汤倒是喝完了，锅底还黏着半壁粉'],
    ['试销青布', '拿一匹旧样布裁出二十方手巾，四角都绣了小鱼', '茶客擦了把汗，鼻尖上留下半条蓝鱼', '把剩下的样布拿去固色，在井水里漂了两遍', '那位鼻尖染蓝的客人带了一桌人来，连样巾也买走了', '摊前挂着几条干干净净的白手巾，鱼全洗没了'],
    ['代送鲜果', '借来两只带盖的藤篓，往篓底铺了厚厚的软草', '打开篓盖，最底下一层果子已经压出了汁', '拿竹片给篓子隔出两层，一颗挨一颗排好', '揭盖时连果蒂上的叶子都还挺着，买主当场又订了两篓', '收货人捏到一手果汁，摇头退回了篓子'],
    ['赶集卖香', '把碎香末调成膏，装进拇指大的蚌壳里', '摆到日头底下，膏子从壳缝里淌了一桌子', '多添一味蜂蜡，改用布帘遮住摊子', '走了半条街还闻得见香味，转身来买的人排到了桥头', '收摊时摊布香透了，蚌壳里倒空空的']
  ],
  craft: [
    ['修一片旧帆', '找出一片破帆，拿炭条圈了八处漏风眼', '才缝好第一处，旁边的旧线又绷断了', '沿裂口压上一条新布边，拿双股麻线走针', '试帆时兜住了满满一肚子风，船家隔水比了个大拇指', '帆一起，风从旧针眼里钻出来，吹得人睁不开眼'],
    ['织双踏水鞋', '从芦秆里挑出细韧的那一批，编成两只鞋底', '第一只鞋浸过水，竟比另一只短了一寸', '把芦秆泡软，两只鞋套在同一副楦头上晾', '挑夫穿着新鞋踏过湿石板，担子里的水一滴没洒', '鞋倒合脚了，磨出的血泡却有蚕豆大'],
    ['补一把旧伞', '拆开一把破油伞，伞骨上还挂着一小块旧花纸', '撑开时有根伞骨总往里弯', '削了片薄竹夹住断口，再用细线一圈圈绑紧', '一瓢水当头泼下，伞底那方新写的字仍干干爽爽', '伞柄底下淌出一道水，接伞的人湿了袖口'],
    ['试烧茶盏', '拎着一小块细泥找窑工借地方，捏出三只小盏', '风干的泥坯沿口裂成了梅花瓣', '磨细泥里的粗砂，再给坯子裹上湿布', '三只小盏摞成一叠，手指轻轻一敲，响了三声清音', '出窑的三只盏黏成了一座小塔']
  ],
  food: [
    ['晒一批干粮', '张开竹席，摊上拌了芝麻的薄米饼', '席子才铺开，一群麻雀便来抢食', '支起四根竹竿，罩上一面旧渔网', '掰开米饼，里外都是脆的，赶路的人一人分了一包', '收网一看，只剩下几粒芝麻和一根鸟毛'],
    ['替邻里存米', '向邻里收来几小袋碎米，挨个系上不同颜色的线', '袋角透出一股潮气，几绺红线都洇成了粉色', '把碎米摊到日头底下晒，另缝一层干燥的内袋', '开袋时米粒从指缝里直往下漏，一粒都没结块', '翻到袋底，碎米已经结出一层青毛，只得全倒进肥窖'],
    ['留一坛咸菜', '把芥菜洗好摊凉，在坛沿写下入盐的日子', '坛口没封严，飞进了一只小黑虫', '换了个干净坛子，拿层层荷叶封住口', '坛盖一掀，睡在灶下的老猫都给酸味激得打了个滚', '坛里只剩一汪浑水，夹起来的菜叶软得挂不住筷子'],
    ['寻耐涝的谷种', '带着一只空葫芦，挨户问哪家的谷子泡过水还能出芽', '两把谷子掺在一处，纸包上的字又给水泡花了', '把谷种分在几只浅碟里，垫上湿布试芽', '上年泡过水的那一碟先冒出白芽，农户带了新谷来换种', '一排碟子只长出了霉斑，谷壳捏上去都是空的']
  ],
  water: [
    ['试做报汛铃', '借来两片薄铜，拴在一只空心葫芦上', '铜片挨得太近，风一吹就响个没完', '改用细绳吊住一片，另一片跟着浮子升降', '水刚漫过低处的红线，铜铃就响了，岸上的人来得及搬粮', '浮子都升到顶了，岸边却只听见一声闷响'],
    ['探出浅水路', '把长绳染出一红一白的刻度，绳尾坠一小块青砖', '水底的乱石咬住了砖头，绳子越拽越紧', '用空竹筒托住主绳，另系一截短绳探底', '沿新画的水线试了一遍，最窄处也够一条小船掉头', '试路的小船才过头一道弯便搁了浅，水图只得卷回去'],
    ['扎一道分水篱', '把参差的细竹分成三捆，试着编一道能拆走的水篱', '浇下两桶水，篱脚便歪向一边', '把细竹斜着交叉编过，在底下压上扁石', '急水绕过篱脚，旁边的一窝鱼卵安稳地挂在草根上', '水篱拦住了一蓬浮草，接着便叫水推翻了']
  ],
  trace: [
    ['辨一方旧印', '蒙了层薄纸在旧印上，拿半块冷墨沿边轻轻拓', '印角缺了一块，里头两个字只剩一半', '借来几张老渡票，把残字逐笔对照', '两张残印一拼，露出一家早就改了名的船号', '渡票上三家船号都用同一个字，残印只好先收起来'],
    ['寻一条旧驿路', '收下半张油纸地图，图上画着一排朝西的树', '问了三位赶路人，指的竟是三个方向', '拿树影比着桥头的旧碑，重新标出南北', '按新标记往前数了七块青石，果然找到一处废驿亭', '走到图纸尽头才看清，那一排小树原来画的是云'],
    ['替人寻失物', '接了只落单的银耳坠，把上面的花样描在掌心', '来认领的人一口气报出三种花名', '把花样藏好，请人说说背后的暗记', '一位老人摸出另一只耳坠，背面同样刻着一对小鱼', '连着等了三场集，还是没人说得出背后的暗记']
  ]
}
const kinds = Object.keys(scenes)
const subjects = {
  trade: /铺|生意|钱|买|卖|商|攒|货|布庄|贩|客|食摊/,
  craft: /织|伞|刻|烧|手艺|做|修|匠|陶|鞋|瓷|绳|编|舟|船/,
  food: /粮|米|酒|宴|饭|食|菜|药|田|茶|种|饼|吃|饱|仓|农/,
  water: /河|渡|水|闸|巡|滩|船|石阶|纤道|洪|波|渔/,
  trace: /问|认|找|旧|归|图|字|记|路|信|查|寻|回|画|志|抄/
}
const affinity = {
  pei: ['trade', 'water'], shi: ['trade', 'food'], zhi: ['trade', 'craft'], shen: ['trace', 'water'],
  fan: ['water', 'trace'], hu: ['trade', 'trace'], tao: ['food', 'water'], jiang: ['trace', 'trade']
}
const signature = { pei: ['craft', 0], shi: ['trade', 0], zhi: ['trade', 1], shen: ['trace', 0], fan: ['water', 0], tao: ['food', 3] }
const here = (w, p) => w.places.find(l => l.id === p.place)
const adverse = w => w.water > 77 || w.water < 24
const clip = n => Math.max(-100, Math.min(100, n))
const cny = cost => (cost <= 10 ? '零一二三四五六七八九十'[cost] : '十' + '零一二三四五六七八九'[cost - 10]) + '文'

// Local tie-breaks do not consume the engine's random sequence. The same
// person, cycle and seed keep the same market conditions in paired trials.
function draw(w, p, cycle, purpose, size) {
  let value = w.seed >>> 0
  for (const c of p.id + '/' + cycle + '/' + purpose) value = Math.imul(value ^ c.charCodeAt(0), 16777619)
  return ((value ^ (value >>> 16)) >>> 0) % size
}

function objective(w, p, loc, number, mind = w.rules >= 4 ? p.mind : null) {
  const low = p.coins < loc.price * 7
  const demand = loc.food < 36 || loc.price >= 5
  const distressed = adverse(w) && !loc.levee
  const urge = {
    trade: (low ? 7 : 0) + (p.bold ? 3 : 0) + (loc.prosperity >= 70 ? 2 : 0),
    craft: p.home === p.place && !p.bold && !p.generous ? 3 : 0,
    food: (p.generous ? 4 : 0) + (demand || p.hunger ? 6 : 0),
    water: (distressed ? 8 : 0) + (p.generous && !loc.levee ? 2 : 0),
    trace: (p.place !== p.home ? 4 : 0) + (p.kind === '妖' ? 2 : 0)
  }
  if (mind) {
    const { duty, fear, ambition, resolve } = mind
    urge.trade += (ambition - 50) / 5 - (fear - 50) / 9
    urge.craft += (resolve - 50) / 8 + (fear - 50) / 8
    urge.food += (duty - 50) / 5 + (fear - 50) / 9
    urge.water += (fear - 50) / 6 + (duty - 50) / 11
    urge.trace += (resolve - 50) / 6
    if (p.plan?.outcome === 'lost') urge[p.plan.kind] += Math.max(0, (resolve - 50) / 2)
  }
  let best = -Infinity, kind
  for (const k of kinds) {
    const vocation = subjects[k].test(p.goal + p.role) || affinity[p.id]?.includes(k)
    const score = urge[k] + (vocation ? 5 : 0) + draw(w, p, number, k, 5) -
      (p.plan?.stage === 3 && p.plan.kind === k ? 6 : 0)
    if (score > best) { kind = k; best = score }
  }
  let index = draw(w, p, number, 'subject', scenes[kind].length)
  if (number === 1 && signature[p.id] && !(demand || low || distressed)) [kind, index] = signature[p.id]
  const retry = mind && mind.resolve >= 66 && p.plan?.outcome === 'lost' && p.plan.kind === kind
  if (retry && scenes[kind][p.plan.index]) index = p.plan.index
  const reason = {
    trade: low ? '手边的铜钱不够买七日口粮' : p.bold ? '想趁集市抢个头彩' : '想替自己的心愿攒些本钱',
    craft: '想用手艺省下一笔置办钱',
    food: demand ? loc.name + '的米粮吃紧' : '想给街坊留一份过日子的底气',
    water: distressed ? '水势反常，堤边又没有防备' : '想给靠水吃饭的人留条稳当路',
    trace: p.place !== p.home ? '人在外乡，正好找人探听旧事' : '旧物里或许藏着旁人记不清的来路'
  }[kind]
  return { kind, index, reason: retry ? '上回没办成，心里一直放不下，想换个法子再试' : reason,
    label: scenes[kind][index][0] }
}

function companion(w, p, plan, method, options) {
  let candidate = '', score = -Infinity
  for (const q of w.people) {
    if (q.place !== p.place || q.id === p.id || q.last === w.day) continue
    const trust = Math.min(p.relations[q.id] || 0, q.relations[p.id] || 0)
    if (trust < -10) continue
    const known = q.id === p.ally || q.id === p.partner
    const merit = (q.id === plan.helper ? 120 : 0) + (known ? 22 : 0) + trust / 2 +
      (q.faction === p.faction ? 8 : 0) + (subjects[plan.kind].test(q.role) ? 15 : 0) +
      (method === 'share' && q.coins < 25 ? 36 : 0) +
      (w.rules >= 4 && options.network !== false ? socialAffinity(p, q.id, options.rumors !== false) : 0)
    if (merit > score) { score = merit; candidate = q.id }
  }
  return candidate
}

// Pure and also used by pursue(). No mutations, UI strings or generated
// narrative are required to compare strategy, spending and collaboration.
export function decidePlan(w, p, options = {}) {
  const loc = here(w, p)
  const mind = w.rules >= 4 ? (options.mind === false ? startingMind(p) : p.mind) : null
  const continuing = p.plan?.stage === 1 || p.plan?.stage === 2
  const number = continuing ? p.plan.number : (p.plan?.number || 0) + 1
  const plan = continuing ? p.plan : objective(w, p, loc, number, mind)
  const stage = continuing ? plan.stage + 1 : 1
  const spare = Math.max(0, p.coins - 2 * loc.price)
  const moved = continuing && plan.site !== p.place
  const setback = adverse(w) || moved || loc.price >= 5
  // A shock can overrule temperament. Never spend the food reserve, even
  // for the strongest ambition, and do not rush a second stage in a flood.
  const cautious = mind && mind.fear >= 68
  const share = !cautious && (mind ? mind.duty >= (p.generous ? 45 : 65) : p.generous)
  const rush = !cautious && (mind ? mind.ambition >= (p.bold ? 47 : 69) : p.bold)
  let reason = plan.reason, method, cost = 0
  if (stage === 1) {
    if (spare < 3 || p.hunger) method = 'labor'
    else if (share) method = 'share'
    else if (rush) method = 'rush'
    else method = 'steady'
    cost = Math.min(spare, { labor: 0, share: 5, rush: 8, steady: 3 }[method])
    if (method === 'labor') reason = '手头只够留口粮，得拿工夫抵钱'
  } else if (stage === 2) {
    if (spare < 2 || p.hunger) { method = 'patch'; reason = '钱得留着吃饭，只能利用旧料' }
    else if (share) { method = 'share'; reason = '愿意让帮工也挣一份脚钱' }
    else if (rush && !setback) { method = 'rush'; reason = '不愿把先机让给别人' }
    else if (moved) { method = 'adapt'; reason = '换了地方，旧法子未必合用' }
    else { method = 'steady'; reason = setback ? '眼下行情不稳，宁肯多试一遍' : '上回的纰漏得补齐' }
    cost = Math.min(spare, { patch: 0, share: 4, rush: 2, adapt: 3, steady: 3 }[method])
  } else {
    method = plan.method
    reason = moved ? '换了落脚处，带来的东西得重新试过' :
      adverse(w) ? '水势变了，筹办的事到了见分晓的时候' : {
        trade: '开市了，眼下正是检验销路的时候', craft: '花了两回工夫，得请人验验手艺',
        food: '街坊等着分粮，要看看成色如何', water: '新法子管不管用，得让水来试',
        trace: '新旧线索摆在一起，正好互相印证'
      }[plan.kind]
  }
  const ask = stage === 2 || (stage === 1 && method === 'share') || (stage === 3 && plan.helper)
  const other = ask && !options.skipCompanion ? companion(w, p, plan, method, options) : ''
  return { kind: plan.kind, label: plan.label, index: plan.index, number, stage,
    reason, method, cost, companion: stage === 3 && other !== plan.helper ? '' : other, moved }
}

export function initPlans(w) {
  if (!(w.rules >= 3)) return
  for (const p of w.people) {
    const { kind, index, label, reason } = objective(w, p, here(w, p), 1)
    p.plan = { kind, index, label, reason, id: p.id + '-1', number: 0, stage: 0,
      ready: 2 + draw(w, p, 1, 'first', 190), previous: '', outcome: 'open', spent: 0 }
  }
}

const categories = { trade: '生计', craft: '生计', food: '生计', water: '山水', trace: '奇遇' }
const first = {
  trade: '为集市备下新货', craft: '找来一批旧料', food: '试着备一份余粮',
  water: '替沿岸试个新法子', trace: '打听一桩旧事'
}
const turns = {
  patch: '从边角料里找补', share: '请来帮手解难', rush: '赶在收摊前返工',
  adapt: '换个地方再试', steady: '把旧活重做一遍'
}
const done = {
  trade: '收下了第一笔货钱', craft: '靠手艺换回工钱', food: '替街坊存下口粮',
  water: '给河岸多添一重保障', trace: '寻到了当年的线索'
}
const lost = {
  trade: '这回没挣到货钱', craft: '把成品收回返工', food: '这回没存下余粮',
  water: '试水时吃了苦头', trace: '又断了一条线索'
}

const openers = {
  trade: [
    '“汤钱算我的。要是好吃，再添一碗可得付钱。”',
    '“先摸过再讲价，别把料子攥皱了。”',
    '“这趟要是磕坏一个，我赔两个。”',
    '“闻闻，蚌壳里藏着一座桂花林。”'
  ],
  craft: [
    '“拿去糊窗？我偏让它再吃一回风。”',
    '“石滩上的路，不穿双好鞋走不动。”',
    '“纸还结实，拆了可惜。”',
    '“只借巴掌大一块地方，塞在窑门边就行。”'
  ],
  food: [
    '“一张饼得经得住两天山路。”',
    '“各家余下的那一碗，凑起来够熬几锅粥了。”',
    '“咸一点好，多下两碗饭。”',
    '“谁家还留着去岁涝过的谷子？”'
  ],
  water: [
    '“半夜涨水，总得有个会叫人的。”',
    '“哪一段能走船，量过才算数。”',
    '“水往这边冲，小鱼连歇脚的地方都没了。”'
  ],
  trace: [
    '“借一块墨，旧的也行。”',
    '“这条路要是还在，可少走三十里。”',
    '“先别嚷嚷，认得花样的人自然会来。”'
  ]
}

function settle(w, p, loc, choice, plan) {
  const { kind, method, companion } = choice
  // Material cost is sunk. Extra tests, a familiar helper and suitable local
  // conditions count against the difficulty of this particular commission.
  const fit = {
    trade: loc.prosperity >= 55 ? 1 : -1,
    craft: p.home === p.place ? 1 : 0,
    food: loc.price > 4 ? -1 : 1,
    water: loc.levee > 0 ? 1 : 0,
    trace: p.place !== p.home ? 1 : 0
  }[kind]
  const readiness = plan.prep + fit + Number(!!companion) - Number(choice.moved) -
    Number(adverse(w)) - Number(p.hunger > 0)
  const difficulty = 1 + draw(w, p, choice.number, 'difficulty', 7)
  if (readiness < difficulty) return null
  const bonus = method === 'rush' ? 3 : 0
  const fee = (kind === 'trade' ? 12 : 10) + bonus
  p.progress += 5
  if (kind === 'trade' || kind === 'craft') {
    p.coins += fee
    loc.prosperity = Math.min(100, loc.prosperity + 1)
    return '到手' + cny(fee) + '。'
  }
  if (kind === 'food') {
    loc.food += 5
    return '公仓添了五份粮。'
  }
  if (kind === 'water') {
    loc.levee += 2
    return '这段堤多了两天照应。'
  }
  const org = w.factions.find(f => f.id === p.faction)
  org.power = Math.min(100, org.power + 1)
  p.progress += 3
  return '消息捎回了' + org.name + '。'
}

// Cite only changes that survive a paired test at this exact decision.
// An old report can still guide a decision after the newspaper has expired.
// Store identifiers, never references to another entire scene or person.
function traceChoice(w, p, choice) {
  const { stage, companion: chosen } = choice
  if (stage === 3) return
  const name = id => w.people.find(q => q.id === id).name
  if (chosen && p.ripples.length) {
    const plain = decidePlan(w, p, { rumors:false }).companion
    if (chosen !== plain) {
      for (let i = p.ripples.length - 1; i >= 0; i--) {
        const r = p.ripples[i]
        if (r.target !== (r.delta > 0 ? chosen : plain)) continue
        const note = r.delta > 0 ? '听' + name(r.via) + '夸过' + name(chosen) :
          '听' + name(r.via) + '讲了' + name(plain) + '的事，换请' + name(chosen)
        choice.reason += '。' + note
        return { type:'rumor', day:r.day, eventId:r.eventId, via:r.via, target:r.target, delta:r.delta }
      }
    }
  }
  const edge = chosen && p.network.find(t => t.id === chosen)
  if (edge && chosen !== decidePlan(w,p,{ network:false }).companion) {
    choice.reason += '。有' + edge.label + name(chosen) + '在身边，搭手也放心'
    return { type:edge.kind, day:edge.day, eventId:edge.eventId, target:chosen }
  }
  // Test the latest shift of each trait independently. A fresh change may
  // cancel an older one, so never assign causality by chronology alone.
  const seen = new Set()
  for (let i = p.turns.length - 1; i >= 0; i--) {
    const t = p.turns[i]
    if (seen.has(t.key)) continue
    seen.add(t.key)
    const back = { ...p, mind:{ ...p.mind, [t.key]:t.before } }
    const alt = decidePlan(w,back,{skipCompanion:true})
    if (choice.kind === alt.kind && choice.method === alt.method) continue
    const why = {
      fear:['手里的本钱，还是留点余地好', '心里的顾虑少了些'],
      duty:['也想顾一顾旁人的难处', '眼下得先顾自己'],
      ambition:['有了些底气，还想多挣一份', '不急着挣钱了'],
      resolve:['心里还有些不甘', '旧事放下了，正好换个活计']
    }[t.key][Number(t.after < t.before)]
    choice.reason += '。' + why
    return { type:'mind', day:t.day, eventId:t.eventId, key:t.key, before:t.before, after:t.after }
  }
}

function enact(w, p, record) {
  const choice = decidePlan(w, p)
  const influence = w.rules >= 4 && traceChoice(w,p,choice)
  const { kind, index, label, stage, reason, cost, method, number } = choice
  const loc = here(w, p)
  const helper = choice.companion && w.people.find(q => q.id === choice.companion)
  const plan = stage === 1 ? { id: p.id + '-' + number, spent: 0, previous: '', prep: 0 } : p.plan
  const [, start, snag, fix, success, failure] = scenes[kind][index]
  p.coins -= cost
  plan.spent += cost
  let outcome = 'open', title, text
  const wage = method === 'share' && helper && cost >= 2 ? 2 : 0
  if (helper) {
    helper.coins += wage
    p.relations[helper.id] = clip((p.relations[helper.id] || 0) + 3)
    helper.relations[p.id] = clip((helper.relations[p.id] || 0) + (wage ? 5 : 2))
  }
  if (stage === 1) {
    plan.prep = { labor: 1, share: 2, rush: 3, steady: 2 }[method]
    title = p.name + first[kind]
    const terms = helper ? '这' + cny(cost) + '里，有两文给了帮忙的' + helper.name + '。' :
      method === 'labor' ? '手边没有闲钱，拿半日的工抵了材料。' :
      method === 'rush' ? '为赶上头一拨，先垫出去' + cny(cost) + '。' :
      '算了又算，才从钱袋里摸出' + cny(cost) + '。'
    text = openers[kind][index] + p.name + start + '。' + terms
  } else if (stage === 2) {
    plan.prep += { patch: 1, share: 2, rush: 1, adapt: 2, steady: 3 }[method]
    if (helper) plan.prep++
    title = p.name + (method === 'share' && !helper ? '独自把旧活重做' : turns[method])
    const place = choice.moved ? p.name + '带着家当到了' + loc.name + '。' : ''
    const together = helper ? '和' + helper.name + '一起' : ''
    const terms = wage ? '给' + helper.name + '的两文脚钱也算在' + cny(cost) + '开销里。' :
      cost ? '这回又花了' + cny(cost) + '。' : '没添新料，倒搭进一下午。'
    text = place + snag + '。' + p.name + together + fix + '。' + terms
  } else {
    const reward = settle(w, p, loc, choice, plan)
    outcome = reward ? 'done' : 'lost'
    title = p.name + (reward ? done[kind] : lost[kind])
    const joined = helper ? '和' + helper.name : ''
    const closing = reward || (plan.spent ? '先前花掉的' + cny(plan.spent) + '，一文也没收回来。' : '这两趟工夫算是白搭了。')
    const finish = { trade: '把货摆出来', craft: '请人试了试手艺', food: '请街坊来看成色',
      water: '到水边试新法子', trace: '循着新线索又走了一趟' }
    text = p.name + joined + finish[kind] + '。' + (reward ? success : failure) + '。' + closing
  }
  const e = record(w, categories[kind], p.place, helper ? [p, helper] : [p],
    title, text, stage === 3 ? 4 : stage + 1, false, 'plan')
  e.arc = { id: plan.id, kind, label, stage, outcome, reason, previous: plan.previous, method, cost }
  if (influence) e.arc.influence = influence
  const wait = stage === 3 ? 150 + draw(w, p, number, 'cool', 60) : 4 + draw(w, p, number, stage, 5)
  p.plan = { ...plan, kind, label, index, number, stage, method, reason, outcome,
    previous: e.id, ready: w.day + wait, helper: choice.companion, site: p.place }
  return e
}

export function pursue(w, record, limit = 2) {
  const events = []
  if (!(w.rules >= 3) || w.day === 1 || limit < 1) return events
  // Keep the roster in its original order. Plans in motion and pressing
  // needs go first, but a long wait eventually outweighs either priority.
  const due = []
  for (const p of w.people) {
    if (p.last === w.day || w.day < p.plan.ready) continue
    const active = p.plan.stage === 1 || p.plan.stage === 2
    due.push({ p, score: w.day - p.plan.ready + (active ? 40 : 0) + Math.min(p.hunger, 3) })
  }
  due.sort((a, b) => b.score - a.score)
  for (const { p } of due) {
    if (p.last === w.day) continue
    events.push(enact(w, p, record))
    if (events.length >= Math.min(2, limit)) break
  }
  return events
}
