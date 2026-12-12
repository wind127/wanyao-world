import { choices } from './engine.js'
import { LIMIT, rewind, step } from './session.js'
import { bookValue } from './commerce.js'

const watch = { id: 'watch', label: '旁观一日', detail: '不替他人做决定，让所有人照常生活。' }
const find = (items, id) => items.find(item => item.id === id)
const actions = (w, id) => [watch, ...choices(w, id)]
const periods = day => [...new Set([30, 90, 360].map(n => Math.min(n, LIMIT - day)))]

function copySession({ checkpoints, recent, ...data }) {
  // Checkpoint values are immutable JSON strings. Copy the map without
  // duplicating its contents. A cached issue from another date is irrelevant.
  return { ...structuredClone(data), checkpoints: new Map(checkpoints) }
}

// A historical issue contains stories, not a snapshot of the people in them.
// Use the session's checkpoint replay, including its archives and decision log.
export function forkBase(game, day = game.w.day) {
  if (!Number.isInteger(day) || day < 1 || day > game.w.day) throw new RangeError('请选择已经历的日期。')
  if (day === game.w.day) return copySession(game)
  const prior = rewind(game, day)
  if (prior.lives && day >= 720) prior.lives = structuredClone(prior.lives)
  return prior
}

function snapshot(w, personId, origin) {
  const p = find(w.people, personId)
  const loc = find(w.places, origin)
  return {
    day: w.day, name: p.name, place: p.place, coins: p.coins, invested: p.invested ?? 0,
    ...(w.market ? {net:bookValue(w,p),class:p.social,assets:w.market.assets.filter(a=>a.owner===p.id).length,
      debt:w.market.loans.filter(l=>l.borrower===p.id).reduce((n,l)=>n+l.amount,0)} : {}),
    wishes: p.wishes, progress: p.progress, plan: p.plan?.label ?? '', outcome: p.plan?.outcome ?? '',
    ally: p.ally, partner: p.partner, relations: { ...p.relations },
    food: w.places.reduce((n, place) => n + place.food, 0),
    hungry: w.people.filter(person => person.hunger > 0).length,
    pairs: w.people.filter(person => person.partner).length / 2,
    prosperity: loc.prosperity, levee: loc.levee, localFood: loc.food,
    power: find(w.factions, p.faction).power
  }
}

function simulate(game, personId, action, days, origin) {
  const { w } = game
  const events = [], river = []
  let first
  game.role = action.id === watch.id ? '' : personId
  for (let i = 0; i < days; i++) {
    if (!i && game.role) step(game, personId, action.id)
    else step(game)
    if (!i) first = snapshot(w, personId, origin)
    // Collect each day's actual records before the engine's 45-day window rolls.
    let start = w.events.length
    while (start && w.events[start - 1].day === w.day) start--
    events.push(...w.events.slice(start))
    river.push({ day: w.day, weather: w.weather, water: w.water })
  }
  return { game, action, first, final: snapshot(w, personId, origin), events, river }
}

// Event serials may coincide across parallel histories even when facts differ.
// Match a multiset of public facts, keeping weather as a separate comparison.
const factKey = e => JSON.stringify([e.day, e.place, e.actors, e.recipient, e.kind, e.title, e.text])
function splitEvents(a, b) {
  const unmatched = new Map()
  for (const e of b) {
    const key = factKey(e)
    unmatched.set(key, (unmatched.get(key) ?? 0) + 1)
  }
  const common = [], only = []
  for (const e of a) {
    const key = factKey(e)
    if (unmatched.get(key)) {
      common.push(e)
      unmatched.set(key, unmatched.get(key) - 1)
    } else only.push(e)
  }
  return { common, only }
}

// Follow named people, never inferring that one incident caused the next.
function follow(events, personId) {
  const chain = []
  let event = events.find(e => e.actors.includes(personId))
  let via = personId
  while (event && chain.length < 3) {
    chain.push({ via, event })
    const people = event.actors.filter(id => id !== via).concat(via)
    const next = events.filter(e => e.day > event.day &&
      people.some(id => e.actors.includes(id)) && !chain.some(item => e.title === item.event.title))
    // Prefer recorded links, then follow a participant into a new incident.
    const link = next.find(e => e.arc?.previous === event.id || e.origin?.id === event.id)
    event = link || next.find(e => e.actors.includes(people[0]) && ['plan','echo','return','pact','part'].includes(e.tag)) ||
      next.find(e => e.actors.includes(people[0])) || next[0]
    if (event) via = people.find(id => event.actors.includes(id))
  }
  return chain
}

export function compareForks(game, { day = game.w.day, personId = game.role || 'pei',
  left = 'work', right = 'watch', days = 30 } = {}) {
  if (!Number.isInteger(days) || days < 1 || days > 360 || day >= LIMIT) throw new RangeError('推演须在终卷前开始，时长为 1 至 360 日。')
  const start = forkBase(game, day)
  const p = find(start.w.people, personId)
  if (!p) throw new RangeError('找不到这位居民。')
  const options = actions(start.w, personId)
  if (left === right || !find(options, left) || !find(options, right)) throw new RangeError('请选两种当时可做的不同决定。')
  const span = Math.min(days, LIMIT - day)
  const base = snapshot(start.w, personId, p.place)
  const copy = copySession(start)
  const a = simulate(start, personId, find(options, left), span, base.place)
  const b = simulate(copy, personId, find(options, right), span, base.place)
  const pair = splitEvents(a.events, b.events)
  a.only = pair.only
  b.only = splitEvents(b.events, a.events).only
  for (const branch of [a, b]) branch.chain = follow(branch.only, personId)
  const sameRiver = a.river.filter((r, i) => r.weather === b.river[i].weather && r.water === b.river[i].water).length
  return { day, end: day + span, days: span, personId, base, left: a, right: b,
    common: { events: pair.common, sameRiver } }
}

const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const button = (cmd, label, primary = false, disabled = false) =>
  `<button type="button" class="${primary ? 'primary' : 'soft'}" data-do="forkdo:${cmd}" ${disabled ? 'disabled' : ''}>${label}</button>`
const field = (id, label, entries, selected) =>
  `<label>${label}<select id="fork-${id}">${entries.map(([v, name]) =>
    `<option value="${escape(v)}" ${v === selected ? 'selected' : ''}>${escape(name)}</option>`).join('')}</select></label>`

function initial(game, page) {
  const day = game.w.day === LIMIT ? LIMIT - 30 : game.w.day
  const personId = find(game.w.people, page.arg)?.id || game.role || 'pei'
  return { day, personId, left: 'work', right: 'watch', days: periods(day)[0] }
}

function worldAt(game, state) {
  if (state.day === game.w.day) return game.w
  if (state.past?.day !== state.day) state.past = forkBase(game, state.day).w
  return state.past
}

function form(game, state) {
  const { day, personId, left, right, days } = state
  const w = worldAt(game, state)
  const p = find(w.people, personId)
  const menu = actions(w, personId)
  const dates = []
  for (let d = Math.min(game.w.day, LIMIT - 1); d >= Math.max(1, game.w.day - 90); d--) {
    const ago = game.w.day - d
    dates.push([d, '第 ' + d + ' 日 · ' + (ago ? ago + ' 日前' : '今日')])
  }
  const side = (id, title, value) => `<div>
    ${field(id, title, menu.map(a => [a.id, a.label]), value)}
    <p>${escape(find(menu, value).detail)}</p></div>`
  const roster = w.people.map(person => [person.id, person.name + ' · ' + person.role])
  return `<p class="fork-intro">从同一天出发，看看一个决定会把日子带向哪儿。</p>
    <div class="fork-inputs">
      ${field('day','从哪一天出发',dates,day)}
      ${field('person','看谁的际遇',roster,personId)}
      ${field('days','往后推演',periods(day).map(n => [n,n+' 日']),days)}
    </div>
    <p class="fork-context">${escape(p.name)}在${escape(find(w.places,p.place).name)}，手头有 ${p.coins} 文。眼下想${escape(p.plan?.outcome==='open' ? p.plan.label : p.goal)}。</p>
    <div class="fork-columns">${side('left','甲卷 · 明日的决定',left)}${side('right','乙卷 · 明日的决定',right)}</div>
    <div class="fork-run">${button('run','推演至第 '+(day+days)+' 日',true,left===right)}
      <small role="status">${left===right?'两卷的决定相同，请换一项。':'只在头一天做决定，此后各自旁观。试演期间，原卷停在第 '+game.w.day+' 日。'}</small>
    </div>`
}

const change = n => (n > 0 ? '+' : '') + n
function table(result) {
  const { base, left, right, personId } = result
  const w = left.game.w
  const origin = find(w.places, base.place).name
  const name = id => escape(find(w.people,id)?.name || '无')
  const head = (label, branch) => `<th scope="col">${label}卷<small>${escape(branch.action.label)}</small></th>`
  function row(label, start, a, b, delta = false) {
    const cell = value => `<td>${escape(value)}${delta && value !== start ? '<small>'+change(value-start)+'</small>' : ''}</td>`
    return `<tr><th scope="row">${escape(label)}<small>原为 ${escape(start)}</small></th>${cell(a)}${cell(b)}</tr>`
  }
  const line = (label, key, delta = false) => row(label, base[key], left.final[key], right.final[key], delta)
  const place = data => find(w.places, data.place).name
  const relations = w.people.filter(p=>p.id!==personId).map(p=>{
    const values = [base, left.final, right.final].map(s=>s.relations[p.id] ?? 0)
    return { name:p.name, values, gap:Math.abs(values[1]-values[2]) }
  }).sort((a,b)=>b.gap-a.gap)
  const tie = relations[0]
  const plan = s => s.plan ? s.plan + ({ done:'（办成）', lost:'（未成）', open:'（筹办中）' }[s.outcome] || '') : '未定'
  return `<table><thead><tr><th scope="col">第 ${result.end} 日</th>${head('甲',left)}${head('乙',right)}</tr></thead>
    <tbody>${row('首日现钱 · 文',base.coins,left.first.coins,right.first.coins,true)}
    ${line('期末现钱 · 文','coins',true)}
    ${w.market ? line('净家底 · 文','net',true)+line('名下产业 · 处','assets',true)+
      line('待还本息 · 文','debt',true)+line('身份','class') : ''}
    ${w.rules>=2 ? line('心愿积蓄 · 文','invested',true) : ''}
    ${row('所在之处',place(base),place(left.final),place(right.final))}
    ${line('心愿获资助 · 回','wishes',true)}
    ${(base.plan || left.final.plan || right.final.plan) ? row('手头的事',plan(base),plan(left.final),plan(right.final)) : ''}
    ${tie.gap ? row('与'+tie.name+'的交情',...tie.values,true) : ''}
    ${base.ally||left.final.ally||right.final.ally ? row('合伙人',name(base.ally),name(left.final.ally),name(right.final.ally)) : ''}
    ${base.partner||left.final.partner||right.final.partner ? row('伴侣',name(base.partner),name(left.final.partner),name(right.final.partner)) : ''}
    ${line(origin+'存粮 · 份','localFood',true)}
    ${line(origin+'繁荣','prosperity',true)}
    ${line('七地存粮 · 份','food',true)}
    ${line('挨饿人数','hungry',true)}
    ${line('结缘伴侣 · 对','pairs',true)}
    </tbody></table>`
}

function thread(branch, label) {
  const { game: { w }, chain, only } = branch
  const chosen = new Set(chain.map(item=>item.event))
  const extra = only.filter(e => !chosen.has(e)).sort((a,b) => b.weight-a.weight)[0]
  const fact = (e, caption) => `<details>
    <summary><small>第 ${e.day} 日 · ${escape(caption)}</small>${escape(e.title)}</summary>
    <p>${escape(e.text)}</p></details>`
  return `<div><b>${label}卷独有 ${only.length} 则</b>
    ${chain.map(({ event, via })=>fact(event,find(w.people,via).name)).join('')}
    ${extra ? fact(extra,find(w.places,extra.place).name+'见闻') : ''}
    ${only.length ? '' : '<p>本卷所记，另一卷都有。</p>'}</div>`
}

function outcome(r) {
  const shared = r.common.events
  const example = shared.find(e=>e.actors.includes(r.personId)) || shared[0]
  return `<p class="fork-intro">${escape(r.base.name)}的两条路 · 第 ${r.day} 日起，推演 ${r.days} 日</p>
    <small>数字下方的加减值与起点相比。交情取两卷相差最多的一人。后续境遇还受天气和偶遇影响，一次试演无法断定因果。</small>
    ${table(r)}
    <h3>两卷相合处</h3>
    <p>有 ${r.common.sameRiver} 天的天气与水位相同。两卷共有 ${shared.length} 则同日、同地、同人且记述相同的见闻。${example?'如第 '+example.day+' 日的《'+escape(example.title)+'》。':''}</p>
    <h3>各自的后话</h3>
    <small>各取本卷独有的见闻，沿同场人物往后找。点标题可读原文。</small>
    <div class="fork-columns fork-stories">${thread(r.left,'甲')}${thread(r.right,'乙')}</div>
    <p class="fork-warning">选定后从第 ${r.end} 日接续。原卷将存为上一卷，替换旧备份。关闭窗口可保留现状。</p>
    <div class="fork-pick">${button('left','接续甲卷',true)}${button('right','接续乙卷',true)}${button('again','重选条件')}</div>`
}

export function forkView(game, page) {
  const state = page.fork ??= initial(game,page)
  return '<div class="fork">'+(state.result ? outcome(state.result) : form(game,state))+'</div>'
}

export async function forkAction(game, page, arg) {
  const state = page.fork
  if (!state || state.busy) return
  if (arg === 'again') { state.result=null; page.scroll=0; return }
  if (arg === 'left' || arg === 'right') {
    if (!state.result) throw new Error('请先推演两卷。')
    return state.result[arg].game
  }
  if (state.result || (arg !== 'options' && arg !== 'run')) throw new Error('请先重选条件。')
  const read = id => document.getElementById('fork-'+id).value
  const active = document.activeElement.id
  const day = Number(read('day'))
  const personId = read('person')
  const days = Number(read('days'))
  if (day < game.w.day - 90 || day >= LIMIT || !find(game.w.people, personId)) throw new Error('起点已过期，请重选。')
  const spans = periods(day)
  Object.assign(state, { day, personId, days:spans.find(n=>n>=days) ?? spans.at(-1) })
  const menu = actions(worldAt(game,state), personId)
  state.left = find(menu,read('left'))?.id ?? 'work'
  state.right = find(menu,read('right'))?.id ?? 'watch'
  if (arg === 'options') {
    page.scroll = document.querySelector('.inside').scrollTop
    requestAnimationFrame(()=>document.getElementById(active)?.focus({preventScroll:true}))
    return
  }
  state.busy = true
  const run = document.querySelector('.fork-run button')
  const label = run.textContent
  run.textContent = '两卷推演中…'
  run.disabled = true
  try {
    await new Promise(resolve => setTimeout(resolve, 32))
    if (!run.isConnected) return
    state.result = compareForks(game,state)
    page.scroll = 0
  } finally {
    state.busy = false
    run.textContent = label
    run.disabled = false
  }
}
