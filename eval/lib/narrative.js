// Black-box tests: read a given release through its own public API. In particular
// this evaluator never imports the current checkout's story data or templates.
const month = 30
const near = 0.60
const roles = ['pei', 'zhi', 'shen', 'shi']
const routine = ['work', 'visit', 'trade', 'help', 'skill', 'repair', 'move']
const pct = (a, b) => b ? Math.round(a * 10000 / b) / 100 : 0
const counter = () => ({ hits: 0, total: 0 })
function tally(bucket, yes) {
  bucket.total++
  if (yes) bucket.hits++
}

// Remove credited facts verbatim before looking for repeated *fiction*.
// Ignore surface substitutions such as names, dates, prices and punctuation.
// A shorter scene copied in full still counts if padded with unrelated text.
function normalizer(w) {
  const names = [...w.people, ...w.places, ...w.factions].map(p => p.name)
    .sort((a, b) => b.length - a.length)
  const entities = new RegExp(names.join('|'), 'gu')
  return text => text.replace(entities, '')
    .replace(/[^\p{Script=Han}]|[〇零一二两三四五六七八九十百千万亿初廿卅]/gu, '')
}
function signature(page, normalize) {
  let prose = page.paragraphs.join('')
  for (const source of page.events) prose = prose.replaceAll(source.text, '')
  const body = normalize(prose)
  const grams = new Set()
  for (let i = 4; i < body.length; i++) grams.add(body.slice(i - 4, i + 1))
  return { opening: normalize(page.paragraphs[0] ?? ''), grams, day: page.events[0]?.day }
}
function overlap(a, b) {
  if (a.size > b.size) return overlap(b, a)
  if (!a.size) return 1
  let shared = 0
  for (const token of a) if (b.has(token)) shared++
  return shared / a.size
}
function reader(w, bucket, openers, sample) {
  const normalize = normalizer(w)
  const history = []
  return page => {
    const current = signature(page, normalize)
    let reused = false
    let repeated = false
    for (const prior of history) {
      if (prior.opening === current.opening) reused = true
      if (repeated) continue
      const ratio = overlap(prior.grams, current.grams)
      if (ratio >= near) {
        repeated = true
        if (!sample.firstPair) sample.firstPair = [prior.day, current.day, pct(ratio, 1)]
      }
    }
    tally(bucket, repeated)
    if (openers) tally(openers, reused)
    history.push(current)
    if (history.length === month) history.shift()
  }
}

function validPaper(issue, today) {
  const top = issue.items[0]
  const ids = new Set(issue.items.map(e => e.id))
  const priority = today.filter(e => e.player)
  const contenders = priority.length ? priority : today
  return top && top.title === issue.headline && top.text === issue.lead &&
    contenders.some(e => e.id === top.id) && top.weight === Math.max(...contenders.map(e => e.weight)) &&
    issue.items.length === today.length && today.every(e => ids.has(e.id)) &&
    issue.items.every(item => today.some(e => e.id === item.id && item.text === e.text && item.title === e.title))
}

function validPage(w, page, actor) {
  const main = page.events[0]
  const body = page.paragraphs.join('')
  return main?.day === w.day && (!actor || main.actors.includes(actor)) &&
    !!page.title && !/@|undefined|null/.test(body) &&
    page.events.every(e => e.day <= w.day && body.includes(e.text) &&
      w.events.some(record => record.id === e.id && record.text === e.text && record.day === e.day &&
        record.place === e.place && record.actors.join() === e.actors.join()))
}

function bellRoutes({ engine, bell, story }, seed, check, errors) {
  for (const vessel of ['bowl', 'sleeve']) for (const route of ['reed', 'kiln']) {
    for (const cost of ['earn', 'pay']) for (const ending of ['bank', 'deck']) {
      const w = engine.createWorld(seed)
      let valid = true
      const choices = [vessel, route, cost, ending]
      const path = []
      for (let step = 0; step < 12; step++) {
        const view = bell.bellScene(w)
        if (view.ending) break
        const options = view.options.map(o => o.id)
        const id = choices.find(key => options.includes(key)) ?? options[0]
        path.push(id)
        bell.ringBell(w, id)
        const page = story.chapter(w)
        valid &&= validPage(w, page, 'pei') && page.events[0].optionId === id &&
          page.events[0].id === story.edition(w).items[0].id
      }
      const page = story.chapter(w)
      const scene = page.paragraphs.at(-1) ?? ''
      const rightMaterial = route === 'reed' ? /芦|苇/.test(scene) && !/瓦/.test(scene)
        : /瓦/.test(scene) && !/芦|苇/.test(scene)
      const rightPlace = ending === 'bank' ? /泊位/.test(scene) : /跳板|掏泥|轮值/.test(scene)
      valid &&= choices.every(c => path.includes(c)) && bell.bellScene(w).ending &&
        page.events[0]?.sceneEnding === route + '-' + ending && rightMaterial && rightPlace &&
        page.events.some(e => e.optionId === 'listen')
      tally(check, valid)
      if (!valid) errors.push({ mode: 'bell', seed, path })
    }
  }
}

export async function evaluate({ engine, story, bell, seeds, days }) {
  const span = Math.min(360, days)
  const news = counter(), cited = counter(), archive = counter(), player = counter(), ends = counter()
  const observe = counter(), opening = counter(), mixed = counter(), work = counter()
  const samples = []
  const errors = []
  function record(bucket, valid, mode, w) {
    tally(bucket, valid)
    if (!valid && errors.length < 5) errors.push({ seed: w.seed, day: w.day, mode })
  }
  for (const seed of seeds) {
    const w = engine.createWorld(seed)
    const sample = { seed, observe: {}, mixed: {}, work: {} }
    const visit = reader(w, observe, opening, sample.observe)
    const prev = observe.hits
    const saved = []
    for (let i = 0; i < span; i++) {
      if (i) engine.advance(w)
      const today = w.events.filter(e => e.day === w.day)
      const paper = story.edition(w)
      const page = story.chapter(w)
      if (w.day===90) sample.reading=page.paragraphs.join('\n')
      record(news, validPaper(paper, today), 'headline', w)
      record(cited, validPage(w, page) && page.events[0].id === paper.items[0]?.id, 'chapter', w)
      const featured = [...new Set(today.flatMap(e => e.actors))]
      const actor = featured[i % featured.length]
      const focused = story.chapter(w, w.day, actor)
      record(cited, actor && validPage(w, focused, actor), 'focus', w)
      visit(page)
      saved.push({ day: w.day, actor, text: JSON.stringify([paper, page, focused]) })
      if (saved.length === month) {
        const old = saved.shift()
        const reread = JSON.stringify([story.edition(w, old.day), story.chapter(w, old.day),
          story.chapter(w, old.day, old.actor)])
        record(archive, old.text === reread, 'reread', w)
      }
    }
    sample.observe.repeats = observe.hits - prev
    for (const repeated of [false, true]) {
      const bucket = repeated ? work : mixed
      const part = repeated ? sample.work : sample.mixed
      const start = bucket.hits
      for (const personId of repeated ? ['pei'] : roles) {
        const state = engine.createWorld(seed)
        const read = reader(state, bucket, null, part)
        for (let i = 0; i < month; i++) {
          const move = repeated ? 'work' : routine[i % routine.length]
          const options = engine.choices(state, personId)
          const id = options.find(c => move === 'move' ? c.id.startsWith('move-') : c.id === move)?.id ?? 'work'
          const today = engine.advance(state, { personId, id })
          const action = today.find(e => e.player && e.actors[0] === personId)
          const page = story.chapter(state, state.day, personId)
          const top = story.edition(state).items[0]
          record(player, action && action.id === top?.id && action.id === page.events[0]?.id &&
            validPage(state, page, personId), 'action-' + id, state)
          read(page)
        }
      }
      part.repeats = bucket.hits - start
    }
    samples.push(sample)
  }
  bellRoutes({ engine, story, bell }, seeds[0], ends, errors)

  const checks = []
  function metric(id, label, bucket, note, severity = 'hard', limit = 100) {
    checks.push({
      id: 'story.' + id, label, value: pct(bucket.hits, bucket.total), op: severity === 'hard' ? '==' : '<=',
      limit, unit: '%', severity, note: `${note}（${bucket.hits}/${bucket.total}）。`
    })
  }
  metric('news', '日报头条与当日事件一致', news, '每种子前' + span + '日，逐日核对头条权重、标题、正文及全刊事件集合')
  metric('trace', '话本取材与人物可追溯', cited, '每日各验默认篇与一位当日参与者所读篇，记录须原文入篇、无未来事件且焦点人物在场')
  metric('archive', '往期复读一致', archive, '每期相隔29日复读整份日报、默认篇及人物篇，逐字对比')
  metric('action', '连续扮演行动入篇', player, '每种子四位角色轮换行动各30日，裴野连续接活30日，逐日核对行动、头条和取材')
  metric('bell', '铜铃分支与终章一致', ends, '首个种子遍历容器、材料、工钱、让路四项组合，逐步核对取材及终章材料、让路方式和心愿回顾')
  const rule = '去掉取材原文、人地名、势力、数字标点，连续五字集合与此前29篇任一篇重合达较短集合的60%计一次，含首篇'
  metric('observerRepeat', '旁观话本正文雷同率', observe, rule + '，各种子单独计', 'quality', 20)
  metric('roleRepeat', '连续扮演正文雷同率', mixed, '同一判据，裴野、白栀、沈雁回、石大有各轮换行动30日，按角色与种子分组', 'quality', 25)
  metric('workRepeat', '连续接活正文雷同率', work, '同一判据，每种子裴野连续30日接同一类急差，分组统计', 'quality', 65)
  metric('openingRepeat', '旁观话本首段复用率', opening, '首段去名、数字与标点，逐日对比同种子此前29篇，完全相同计一次', 'watch', 25)
  return { checks, samples: [...samples, ...errors] }
}
