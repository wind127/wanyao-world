import { advance } from './engine.js'
import { afterDay } from './social.js'

// Only decisions go into the save. Routes, prices and possible companions
// are checked again when the player returns from another person's story.
const find = (rows, id) => rows.find(row => row.id === id)
const lines = (...parts) => parts.join('\n')
const cap = n => Math.max(0, Math.min(100, n))
const page = (title, text, options = []) => ({ title, text, options, ending: !options.length })
const option = (id, label, detail, next, report, action = null, cost = 0) =>
  ({ id, label, detail, next, report, action, cost })

const endings = {
  'reed-bank': ['芦梢上有一条江',
    '过船的都知道旧桩旁少了个泊位。空出来的地方长起一蓬芦苇，穗子一低，便有几尾鱼影从穗尖上游过去。',
    '小迟趴在最矮的那棵上头数。数到六十七，裴野等不及了，“齐了么？”\n“嘘。六十八走得慢。”'],
  'reed-deck': ['迟一篙',
    '跳板底下的芦根扎住了泥。头一个来轮值的船工拿篙轻轻一点，听见底下有人应了一声，“再等一等。”',
    '篙子提起来。一只小螺推着另一只更小的，慢吞吞越过了篙尖的影子。\n打这天起，白龙渡的头班船总迟一篙。'],
  'kiln-bank': ['一寸宽的月亮',
    '旧泊位让给了水。裴野蹲在空桩旁，看见一弯月亮落进碎瓦槽里，刚好一寸宽。',
    '小迟爬在最末尾，背上还驮着半弯。裴野用手比了比。\n“够宽么？”\n“再宽些就好了。它们老爱并排走。”'],
  'kiln-deck': ['夜里收的船钱',
    '跳板下铺了瓦，散船轮着来掏泥。收工时，瓦上一片叮叮当当，活像有人在数铜钱。',
    '裴野伏下身。小迟领着一串小螺，一只挨一只，路过船底便拿壳轻轻碰一下。\n“过路钱。”它说，“一人一响。你点点。”']
}

function closing(s) {
  const [title, first, last] = endings[s.ending]
  const vessel = s.vessel === 'bowl' ? '那只八文钱的碗' : '那只削了整整一天的葫芦瓢'
  return page(title, lines('裴野把' + vessel + '斜搁在沟口。第一线水漫过干泥，小迟从沿口爬下来。',
    '“这回我能自己走回去了。”',
    '一声铜铃轻轻地响过。裴野低头去看，瓢大的水洼里，万妖山的倒影正慢慢移进鹭江。', first, last))
}

// Every two sites in this valley are at most two roads apart. Walk one
// actual edge per choice, even if the player took Pei elsewhere mid-quest.
function approach(w, here, target, stage) {
  const direct = here.roads.includes(target)
  const via = direct ? target : here.roads.find(id => find(w.places, id).roads.includes(target))
  const stop = find(w.places, via).name
  const to = find(w.places, target).name
  const why = {
    survey: '小迟指的那洼水，在白龙渡旧桩脚下。',
    route: '旧桩处的水线量好了，得回白龙渡挑一条开沟的路。',
    stock: '先前看中的料还留在' + to + '，得亲自去取。',
    build: '护沟的料已经齐了，就等裴野回白龙渡动工。'
  }
  return page('往' + to + '去', lines(why[stage],
    '裴野人在' + here.name + '。小迟从水里探出两只角，正好架住他画路的那根手指。'), [
    option('via-' + via, '赶往' + stop, direct ? '带上小迟，走完这段路。' : '先到' + stop + '，再往' + to + '去。',
      stage, '裴野赶到' + stop + '，先给小迟换了水。它爬上沿口，朝' + (via === 'ferry' ? '旧桩' : '白龙渡') + '的方向伸了伸角。', 'move-' + via)
  ])
}

function scene(w) {
  const pei = find(w.people, 'pei')
  const here = find(w.places, pei.place)
  const s = w.bell ?? { stage: 'found' }
  if (s.ending) return closing(s)
  const { stage, route } = s
  const reeds = route === 'reed'
  const destination = { survey: 'ferry', route: 'ferry', stock: route, build: 'ferry' }[stage]
  const surveyOnArrival = stage === 'survey' && here.roads.includes('ferry')
  if (destination && destination !== here.id && !surveyOnArrival) return approach(w, here, destination, stage)

  switch (stage) {
    case 'found':
      return page('等一等', lines(
        '裴野在' + here.name + '听见一声铜铃响。卖螺的挑子已经拐过街角，地上还剩一只磕破了壳的青螺。',
        '“等一等。”',
        '他收住脚。螺口那点水只剩针尖大，映出一条白晃晃的鹭江。江也在一点点缩。'), [
        option('bowl', '买只粗碗盛水', '花八文，先让它缓口气。', 'voice',
          '裴野花八文买了只粗碗，盛水养住一只破壳的青螺。水一满，螺角便搭上了他的指尖。', null, 8),
        option('sleeve', '撕下衣袖浸湿', '裹着它放进水葫芦。省八文，多用一天改瓢。', 'gourd',
          '裴野撕下半截袖子，蘸水托住青螺，轻轻放进随身的水葫芦。葫芦里冒上来两个小泡。')
      ])
    case 'gourd':
      return page('葫芦里打更', lines(
        '咚。咚。裴野把耳朵贴到葫芦上。里头一声，外头一声，正好跟街上的梆子合拍。',
        '“我瞧不见天了。”葫芦里说。'), [
        option('open', '把旧葫芦剖成瓢', '空出一天，磨平瓢沿，给它留条爬得上来的缓坡。', 'voice',
          '裴野把水葫芦剖成瓢，拿半截湿袖子垫了一道坡。小青螺爬上去，看了好久的天。')
      ])
    case 'voice':
      return page('那两个字', lines(
        '小青螺肯伸出头了。它说自己叫小迟，家在白龙渡，跟着一筐螺颠出来，险些干死在路上。',
        '“等一等。”它又说。',
        '裴野把手缩回来。“成。等你。”'), [
        option('listen', '坐下来，听小迟说完', '给它换上清水。它肯说多少，就听多少。', 'survey',
          '裴野等到灯芯结花，才听小迟亲口说出心愿。它想给白龙渡旧桩底下那洼水开条小沟，让最慢的螺也能自己爬回鹭江。')
      ])
    case 'survey':
      return page('最慢的那一只', lines(
        '“我想请你给白龙渡旧桩底下那洼水，开条通江的小沟。”小迟说。',
        '“水一退，大家就往江里赶。回回我都喊，等一等。虾子等我，小鱼也等我。水不等。”',
        '“能叫最慢的那只也自个儿爬回去么？”'), [
        option('measure', surveyOnArrival ? '带小迟回白龙渡量水' : '接趟短差，趁靠岸量水',
          surveyOnArrival ? '赶路一天，到渡口核对旧桩的位置。' : '挣十二文脚钱，卸货时下去探探沟底。',
          'route', '裴野把旧桩边的浮泥拨开，量出一条通往鹭江的浅槽。槽里一道道细痕，尽头都抵着同一块干泥。',
          surveyOnArrival ? 'move-ferry' : 'work')
      ])
    case 'route':
      return page('一块干泥', lines(
        '裴野拿拇指一抹，那块干泥就掉了。底下又是一层，密密麻麻，全是小螺爬到半道又折回去的印子。',
        '“光挖开，下回还得堵。”他在泥上画了两条线，小迟顺着其中一条走了一遍，回头，又把另一条走了。'), [
        option('reed', '去芦荡取带根的苇', '让芦根护住沟沿。给山泽盟留种，声望额外加二。', 'stock',
          '裴野赶到芦荡，挑中一片快叫水冲走的芦根。根须底下还挂着一粒粒透明的鱼卵。', 'move-reed'),
        option('kiln', '去南岸窑场找旧瓦', '给浅槽铺瓦。余瓦补在白龙渡堤脚，多护三天。', 'stock',
          '裴野在南岸窑场捡了片旧筒瓦。瓦里存着半汪水，小迟从这头一路爬到那头，没停一步。', 'move-kiln')
      ])
    case 'stock':
      return page(reeds ? '芦根上的眼睛' : '瓦上试水', lines(
        reeds ? '裴野把沾着鱼卵的根一棵棵插回泥里。小迟忽然笑起来，“它们也看你呢。”' :
          '小迟走到第三片瓦上，缩起了角。裴野摸了摸瓦口，指肚上一道白印。这些瓦还得一片片磨。',
        '当地人听说要给渡口开沟，答应替他' + (reeds ? '分出干净的芦根' : '把瓦口磨圆') + '。工钱十六文，也能拿一天工来换。'), [
        option('pay', '付工钱，带料回渡口', '花十六文让乡亲搭手，' + here.name + '繁荣加三。当天回白龙渡。', 'build',
          '裴野付了十六文工钱，把乡亲们备好的' + (reeds ? '芦根' : '筒瓦') + '运回白龙渡。小迟扒着沿口，跟一路上的船点头。', 'move-ferry', 16),
        option('earn', '替乡亲修一天堤', '以工换料，护住' + here.name + '的粮。另用一天赶回白龙渡。', 'build',
          '裴野帮' + here.name + '的乡亲修了一天堤。收工时，门口已经码好了送往白龙渡的' + (reeds ? '芦根' : '筒瓦') + '。', 'repair')
      ])
    case 'build':
      return page('给谁让路', lines(
        (reeds ? '带泥的芦根' : '磨圆的筒瓦') + '都到了。浅槽再往前挖三尺，就要穿过散船上下客的跳板。',
        '绕着挖，旧桩边得空出一个泊位。从板下过，鞋底的泥天天落，得有人轮着清。',
        '小迟悄悄往沟里爬了半步，又回过头来，“你们的船也得有地方歇呀。”'), [
        option('bank', '让出旧桩边的泊位', '修堤开沟，渡口繁荣额外减五。山泽盟声望加六。', 'done',
          '裴野同散船商量，空出旧桩边一个泊位，给小迟开了条绕过跳板的水沟。', 'repair'),
        option('deck', '请散船轮值清沟', '出十八文给渡口散船，留住泊位。散船声望加四，山泽盟声望加二。', 'done',
          '裴野出十八文请散船轮值清泥，跳板下多了一条小水沟。泊位照旧，螺也有了路。', 'repair', 18)
      ])
    default:
      throw new RangeError('这段铃声没有下文')
  }
}

function available(w) {
  const view = scene(w)
  const pei = find(w.people, 'pei')
  view.options = view.options.filter(o => o.cost <= pei.coins)
  return view
}

export function bellScene(w) {
  const { options, ...view } = available(w)
  return { ...view, options: options.map(({ id, label, detail }) => ({ id, label, detail })) }
}

function finish(w, s, id, actors) {
  const ferry = find(w.places, 'ferry')
  const boat = find(w.factions, 'boat')
  const wild = find(w.factions, 'wild')
  const reeds = s.route === 'reed'
  const bank = id === 'bank'
  s.ending = s.route + '-' + id
  wild.power = cap(wild.power + (bank ? 6 : 2) + (reeds ? 2 : 0))
  if (!reeds) ferry.levee += 3
  if (bank) ferry.prosperity = cap(ferry.prosperity - 5)
  else {
    boat.coins += 18
    boat.power = cap(boat.power + 4)
  }
  // A boat hand who worked or travelled elsewhere today cannot also turn up here.
  const helper = w.people.find(p => p.faction === 'boat' && p.place === 'ferry' && p.last !== w.day)
  if (helper) actors.push(helper)
  return (helper ? helper.name + '也来帮忙引水。' : '') +
    (reeds ? '芦根扎在沟沿，多下来的留给山泽盟做种。' : '筒瓦铺了沟底，余瓦补进堤脚。') +
    '小迟跟着最后一只螺爬进鹭江，岸上响了一声铃。'
}

const headlines = {
  bowl: '裴野花八文救下一只青螺',
  sleeve: '裴野撕下半截衣袖救青螺',
  open: '一只旧葫芦给小迟开了天窗',
  listen: '小迟亲口说出那桩心愿',
  measure: '白龙渡旧桩旁藏着半条水路',
  reed: '裴野去芦荡挑选护沟的苇',
  kiln: '小迟在南岸窑场试走旧瓦',
  pay: '裴野带回开沟的材料',
  earn: '裴野出力修堤换来开沟的料'
}

export function ringBell(w, optionId) {
  const view = available(w)
  const choice = find(view.options, optionId)
  if (!choice) throw new RangeError('眼下不能这样续听铃声')
  const pei = find(w.people, 'pei')
  const source = find(w.places, pei.place)
  const s = { ...w.bell, stage: choice.next }
  if (optionId === 'bowl' || optionId === 'sleeve') s.vessel = optionId
  if (optionId === 'reed' || optionId === 'kiln') s.route = optionId

  // The engine skips residents whose last action is already booked today.
  // Reserve Pei for the bedside scenes just as play() does for road work.
  pei.coins -= choice.cost
  if (!choice.action) pei.last = w.day + 1
  const wishes = pei.wishes
  const today = advance(w, choice.action ? { personId: 'pei', id: choice.action } : null, true)
  if (optionId === 'pay') source.prosperity = cap(source.prosperity + 3)
  const actors = [pei]
  const report = choice.report + (s.stage === 'done' ? finish(w, s, optionId, actors) : '')
  w.bell = s
  // When a turn includes travel or work, enrich the existing shared event.
  // It is already in the log and Pei's memory, including after a JSON load
  // because this particular event was created by the advance() above.
  const action = today.find(e => e.player && e.actors[0] === 'pei')
  const event = action ?? {
    id: 'e' + ++w.serial, day: w.day, weather: w.weather, water: w.water, place: pei.place
  }
  const title = s.ending ? '白龙渡 · ' + endings[s.ending][0] :
    headlines[optionId] ?? '裴野带小迟赶到' + find(w.places, pei.place).name
  const wages = choice.action === 'work' ? '裴野接了趟短差，挣了十二文脚钱。' : ''
  const dike = choice.action === 'repair' ? '街坊补牢堤脚，抢出了六份粮。' : ''
  Object.assign(event, {
    kind: s.ending ? '心愿' : '奇遇', actors: actors.map(p => p.id), title,
    text: wages + dike + report + (pei.wishes > wishes ? '街坊还替裴野的心愿凑了三十六文。' : ''),
    weight: 5, player: true, tag: 'bell', optionId
  })
  if (s.ending) event.sceneEnding = s.ending
  if (!action) {
    w.events.push(event)
    today.push(event)
  }
  for (const p of actors) {
    if (p === pei && action) continue
    p.memories.push(event)
    if (p.memories.length > 12) p.memories.shift()
    p.last = w.day
  }
  if (w.rules>=4) afterDay(w,today)
  return today
}
