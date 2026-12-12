import { LIMIT, step } from './session.js'
import { chapter } from './story.js'

// The clock belongs to this browser, never to the portable save. A time span is
// either pending (since !== null) or consumed by the same write as the new day.
export const DAY_MS = 10 * 60 * 1000
export const MAX_DAYS = 30
const timestamp = n => Number.isSafeInteger(n) && n >= 0

export function readClock(raw, game) {
  const enabled = raw?.enabled === true
  const since = enabled && timestamp(raw.since) ? raw.since : null
  const carry = enabled && timestamp(raw.carry) && raw.carry < DAY_MS ? raw.carry : 0
  const row = raw?.receipt
  const valid = game && row && Number.isInteger(row.from) && row.from >= 1 &&
    row.to === game.w.day && row.from < row.to && row.to - row.from <= MAX_DAYS &&
    (game.actions.at(-1)?.[0] ?? 1) <= row.from
  const receipt = valid ? { from: row.from, to: row.to, capped: row.capped === true } : null
  return { enabled, since, carry, receipt }
}

export function settle(clock, day, now) {
  if (!clock.enabled || clock.since === null || !timestamp(now)) return null
  const time = clock.carry + Math.max(0, now - clock.since)
  const days = Math.min(Math.floor(time / DAY_MS), MAX_DAYS, LIMIT - day)
  const capped = time > days * DAY_MS && (days === MAX_DAYS || day + days === LIMIT)
  const receipt = days ? { from: day, to: day + days, capped } : clock.receipt
  const next = { enabled: true, since: null, carry: capped ? 0 : time % DAY_MS, receipt }
  return { days, clock: next }
}

// Copy mutable parts only. A failed write must leave the user's current world
// unchanged, including its RNG, archive, playable character and bell storyline.
export function continueWorld(game, days) {
  if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS || game.w.day + days > LIMIT)
    throw new Error('续演天数超过本卷余日')
  const next = {
    ...game, ...structuredClone({ w:game.w, years:game.years, bells:game.bells }),
    actions:game.actions.slice(), stars:game.stars.slice(), checkpoints:new Map(game.checkpoints)
  }
  for (let i = 0; i < days; i++) step(next)
  return next
}

function change(before, after, unit) {
  if (before === after) return '仍是' + after + unit
  return '从' + before + unit + (after > before ? '涨到' : '降到') + after + unit
}

// Facts come directly from the simulated period. Only the marked excerpt uses
// the fictional dialogue of the matching book, with a direct link to its issue.
export function dispatch(before, game) {
  const {w, role, stars} = game
  const old = before.w
  const events = w.events.filter(e => e.day > old.day)
  const score = e => e.weight + (e.actors.includes(role) ? 6 : 0) +
    (e.actors.some(id => stars.includes(id)) ? 2 : 0)
  const ranked = [...events].sort((a,b) => score(b) - score(a) || b.day - a.day)
  const lead = ranked[0]
  const other = ranked.find(e => e.kind !== lead.kind && e.place !== lead.place)
  const focus = lead.actors.find(id => id === role) || lead.actors.find(id => stars.includes(id)) || lead.actors[0]
  const person = w.people.find(p => p.id === (role || focus || 'pei'))
  const prior = old.people.find(p => p.id === person.id)
  const at = id => w.places.find(p => p.id === id)
  const spot = at(lead.place)
  const start = old.places.find(p => p.id === spot.id)
  const route = prior.place === person.place ? '如今在' + at(person.place).name :
    '离山时在' + at(prior.place).name + '，如今在' + at(person.place).name
  const pocket = person.name + route + '，手头的现钱' + change(prior.coins, person.coins, '文') + '。'
  const market = spot.name + '的粮价' + change(start.price, spot.price, '文') +
    '，存粮' + change(start.food, spot.food, '份') + '。'
  const story = chapter(w, lead.day, focus || null)
  const excerpt = story.paragraphs.slice(0, 2)
  const summary = '离山 ' + (w.day - old.day) + ' 日，鹭江添了 ' + events.length + ' 则见闻。'
  const notice = e => '第 ' + e.day + ' 日 · ' + at(e.place).name + '　' + e.title
  const text = ['万妖山 · 归山札记　原第 ' + old.day + ' 日，今第 ' + w.day + ' 日', summary,
    notice(lead) + '\n' + lead.text, pocket + '\n' + market, other && notice(other) + '\n' + other.text,
    '话本节选（演绎）　《' + story.title + '》\n' + excerpt.join('\n')].filter(Boolean).join('\n\n')
  return { lead, other, summary, person, spot, pocket, market, title:story.title, excerpt, focus, text }
}
