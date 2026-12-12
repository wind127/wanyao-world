import { createWorld, advance, choices } from './engine.js'
import { ringBell, bellScene } from './bell.js'
import { capture } from './trend.js'

// Saves contain decisions only. All display text and computed state are replayed
// from trusted rules. An imported file never supplies markup, stats or events.
const VERSION = 'lujiang/4'
const SECOND = 'lujiang/2'
const LEGACY = 'lujiang/1'
const versions = [null, LEGACY, SECOND, 'lujiang/3', VERSION]
const lifeTags = new Set(['plan','echo','gift','return','love','part','pact','breach','letter','peace','bell','business'])
export const LIMIT = 36000
export const DEFAULT_SEED = 7321
export function start(seed = DEFAULT_SEED, version = VERSION) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw new Error('种子须为 0 到 4294967295 的整数')
  if (versions.indexOf(version)<1) throw new Error('未知的存档版本')
  const game = { w: createWorld(seed,versions.indexOf(version)), actions: [], role: '', stars: ['pei', 'shi', 'zhi', 'shen'],
    years: [], bells: [], checkpoints: new Map() }
  if (game.w.rules>=3) game.lives = Object.fromEntries(game.w.people.map(p=>[p.id,[]]))
  if (game.w.rules>=4) game.series = []
  chronicle(game, game.w.events)
  return game
}

// The archive keeps one turning point per month, including the date needed
// to open the original paper. Everything here can be rebuilt from decisions.
function chronicle(game, events) {
  const { w, years } = game
  if (game.series && (w.day===1 || w.day%30===0)) game.series.push(capture(w))
  const year = Math.floor((w.day - 1) / 360)
  const month = Math.floor((w.day - 1) / 30) % 12
  const record = years[year] ??= { days: 0, count: 0, pact: 0, breach: 0, love: 0, player: 0, months: [] }
  record.days++
  record.count += events.length
  const row = record.months[month] ??= { low: 100, high: 0, score: 0 }
  row.low = Math.min(row.low,w.water)
  row.high = Math.max(row.high,w.water)
  // The paper covers every incident. The yearbook also looks for changes of
  // subject and location, so a run of weddings won't hide a flood or a pact.
  const previous = record.months.slice(Math.max(0,month-4),month)
  for (const event of events) {
    // Keep the original record, including letters received at a distance.
    // The index is rebuilt on import and never becomes part of a save.
    if (game.lives && (event.player || lifeTags.has(event.tag))) {
      for (const id of event.actors) game.lives[id].push(event)
      if (event.recipient && !event.actors.includes(event.recipient)) game.lives[event.recipient].push(event)
    }
    if (event.tag === 'bell') game.bells.push(event)
    if (['pact','love','breach'].includes(event.tag)) record[event.tag]++
    if (event.player) record.player++
    const repeated = previous.some(m => m.event.kind === event.kind)
    const samePlace = previous.at(-1)?.event.place === event.place
    const rerun = !event.player && event.weight >= 4 &&
      record.months.some(m => m !== row && m.event.title === event.title)
    const personal = event.player && !previous.some(m => m.event.player && m.event.title === event.title)
    const score = event.weight + (personal ? 4 : 0) + (event.sceneEnding ? 4 : 0) +
      (['love','wonder'].includes(event.tag) || event.kind === '山水' ? 0.5 : 0) -
      (repeated ? 2.6 : 0) - (samePlace ? 0.3 : 0) - (rerun ? 1 : 0)
    if (!row.event || score > row.score) {
      row.event = event
      row.score = score
    }
  }
  // Bound the cost of consulting very old issues without bloating save files.
  if (w.day % 720 === 0) game.checkpoints.set(w.day, JSON.stringify(w))
}

function decision(w, id, choice) {
  if (id === 'bell') {
    if (!bellScene(w).options.some(c => c.id === choice)) throw new Error('铜铃支线的进度有误')
    return ringBell(w, choice)
  } else {
    if (!choices(w, id).some(c => c.id === choice)) throw new Error('行动和当日情形不符')
    return advance(w, { personId: id, id: choice })
  }
}

export function step(session, id, choice) {
  const { w, actions } = session
  if (w.day >= LIMIT) throw new Error('百年已过，请导出此卷再开新局')
  if (id) {
    chronicle(session, decision(w, id, choice))
    actions.push([w.day, id, choice])
  } else chronicle(session, advance(w))
}

export function pack({ w, actions, role, stars }) {
  return JSON.stringify({ version: versions[w.rules ?? 1], seed: w.seed, day: w.day, actions, role, stars })
}

export function restore(text, until) {
  const fail = () => { throw new Error('存档内容或版本不符，已保留原进度') }
  if (typeof text !== 'string' || text.length > 4000000) fail()
  let data
  try { data = JSON.parse(text) } catch { fail() }
  if (!data || versions.indexOf(data.version)<1 || !Number.isInteger(data.day) || data.day < 1 || data.day > LIMIT) fail()
  const game = start(data.seed,data.version)
  const { actions, stars, role, day } = data
  const known = id => game.w.people.some(p => p.id === id)
  if (!Array.isArray(stars) || stars.length > 100 || !stars.every(known) || (role !== '' && !known(role))) fail()
  if (!Array.isArray(actions) || actions.length >= day || data.seed !== game.w.seed) fail()
  const target = until ?? day
  if (!Number.isInteger(target) || target < 1 || target > day) fail()
  let prev = 1
  for (const cmd of actions) {
    if (!Array.isArray(cmd) || cmd.length !== 3 || !Number.isInteger(cmd[0]) ||
      cmd[0] <= prev || cmd[0] > day || typeof cmd[2] !== 'string' ||
      (cmd[1] !== 'bell' && !known(cmd[1]))) fail()
    prev = cmd[0]
    if (prev > target) break
    while (game.w.day < prev - 1) step(game)
    step(game, cmd[1], cmd[2])
  }
  while (game.w.day < target) step(game)
  game.stars = [...new Set(stars)]
  game.role = role
  return game
}

// A complete session at the requested date. Checkpoints close on a year
// boundary. Finished event records are append-only and can share the prefix.
// The world itself, action rows and every list that can grow are private.
export function rewind(game, day) {
  if (!Number.isInteger(day) || day<1 || day>game.w.day) throw Error('请选已经度过的一日')
  const base = Math.floor(day/720)*720
  if (!base || !game.checkpoints.has(base)) return restore(pack(game),day)
  const fork = {
    w:JSON.parse(game.checkpoints.get(base)), actions:game.actions.filter(a=>a[0]<=base).map(a=>a.slice()),
    role:game.role, stars:game.stars.slice(), years:structuredClone(game.years.slice(0,base/360)),
    bells:structuredClone(game.bells.filter(e=>e.day<=base)),
    checkpoints:new Map([...game.checkpoints].filter(([d])=>d<=base))
  }
  if (game.series) fork.series=structuredClone(game.series.filter(row=>row.day<=base))
  if (game.lives) {
    fork.lives = {}
    for (const [id,events] of Object.entries(game.lives)) {
      fork.lives[id] = events.filter(e=>e.day<=base)
    }
  }
  for (const [when,actor,choice] of game.actions) {
    if (when<=base) continue
    if (when>day) break
    while (fork.w.day<when-1) step(fork)
    step(fork,actor,choice)
  }
  while (fork.w.day<day) step(fork)
  return fork
}

export function history(game, day) {
  if (day >= game.w.day - 29) return game.w
  if (game.recent && day <= game.recent.day && day >= game.recent.day - 29) return game.recent
  const base = Math.floor(day / 720) * 720
  const world = base ? JSON.parse(game.checkpoints.get(base)) : createWorld(game.w.seed,game.w.rules ?? 1)
  const end = day + 14
  for (const [when, actor, choice] of game.actions) {
    if (when <= world.day) continue
    if (when > end) break
    while (world.day < when - 1) advance(world)
    decision(world, actor, choice)
  }
  while (world.day < end) advance(world)
  game.recent = world
  return world
}

export function dateOf(day) {
  const num = n => n < 10 ? '〇一二三四五六七八九'[n] :
    ((n >= 20 ? '二三'[Math.floor(n / 10) - 2] : '') + '十' + (n % 10 ? num(n % 10) : ''))
  const y = Math.floor((day - 1) / 360) + 1
  const month = Math.floor((day - 1) / 30) % 12 + 1
  const d = (day - 1) % 30 + 1
  return {
    season: '春夏秋冬'[Math.floor((month - 1) / 3)],
    date: (month === 1 ? '正' : num(month)) + '月' + (d <= 10 ? '初' : '') + num(d),
    year: y === 1 ? '元年' : y < 40 ? num(y) + '年' : y + '年'
  }
}
