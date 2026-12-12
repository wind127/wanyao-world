import { icon } from './icons.js'
import { btn, face } from './views.js'
import { dateOf, LIMIT } from './session.js'

const pageSize = 4
const titles = { all: '往事', plans: '筹划', memory: '恩怨', mine: '亲历' }
const stageLabel = ['待启程', '筹办', '转折', '收尾']
const debtTags = new Set(['gift', 'breach', 'return', 'echo'])
const join = (items, render) => items.map(render).join('')
const diary = (id, focus = 'all~0') => 'fate:' + id + ':' + focus
const month = day => {
  const { year, date } = dateOf(day)
  return year + date
}
const read = (day, label) => btn('news:' + day, label, 'link')
const place = (w, id) => w.places.find(loc => loc.id === id)?.name ?? '鹭江'
const stateOf = arc => arc.outcome === 'done' ? '办成' : arc.outcome === 'lost' ?
  '未成' : stageLabel[arc.stage] ?? '筹办中'

// A project belongs to the person who started it. A helper's own book only
// tells the part witnessed in person. Never borrow a later outcome as theirs.
function entries(log, id) {
  const groups = []
  const projects = new Map()
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i]
    const own = e.tag === 'plan' && e.arc && e.actors[0] === id
    const group = own && projects.get(e.arc.id)
    if (group) {
      group.events.unshift(e)
    } else {
      const entry = { events: [e], day: e.day, arc: own ? e.arc : null }
      if (own) projects.set(e.arc.id, entry)
      groups.push(entry)
    }
  }
  return groups
}

function portrait(game, p) {
  const { w } = game
  return `<header class="fate-cover">
    ${btn('person:' + p.id, face(p), 'fate-portrait', 'aria-label="查看' + p.name + '小传"')}
    <div class="fate-title">
      <h2>${p.name}<small>${place(w, p.place)} · ${p.role}</small></h2>
      <p>“${p.goal}。”</p>
    </div>
    <div class="fate-actions">
      <label>换人<select id="fate-person" aria-label="切换命书人物">
        ${join(w.people, person => `<option value="${person.id}" ${p.id === person.id ? 'selected' : ''}>${person.name}</option>`)}
      </select></label>
      ${btn('fork:' + p.id, '平行推演' + icon('right'), 'link')}
    </div>
  </header>`
}

function current(w, p, groups) {
  const a = p.plan
  if (!a) return `<section><h3>眼下</h3><p>${p.name}还在${place(w, p.place)}，先顾着手边的营生。那桩心愿，得等个合适的时机。</p></section>`
  const groupIndex = groups.findIndex(group => group.arc?.id === a.id)
  const trace = groupIndex === -1 ? '' :
    btn(diary(p.id, 'plans~' + Math.floor(groupIndex / pageSize)), '看这桩事的来路' + icon('right'), 'link')
  return `<section class="fate-plan">
    <h3>${a.stage === 3 ? '最近一桩事' : '眼下的打算'}</h3>
    <strong>${a.label}</strong>
    <ol class="fate-steps" aria-label="筹划进展，${stateOf(a)}">
      ${join([1,2,3], stage => `<li class="${stage <= a.stage ? 'inked' : ''} ${stage === 3 && a.outcome === 'lost' ? 'lost' : ''}">
        ${stage === 3 && a.stage === 3 ? stateOf(a) : stageLabel[stage]}</li>`)}
    </ol>
    ${a.reason ? `<p>${a.reason}</p>` : ''}${trace}
    ${w.day<LIMIT ? `<div class="fate-next">
      ${btn('follow:'+p.id,'推演 '+Math.min(360,LIMIT-w.day)+' 日再看','soft')}
      <small>将推进当前世界</small></div>` : ''}
  </section>`
}

function keeps(p, people) {
  if (!p.keeps?.length) return ''
  // No claim that a turn has already happened unless the debt explicitly says so.
  const rows = [...p.keeps].sort((a, b) => b.day - a.day)
  const render = k => {
    const other = people.get(k.from)
    if (!other) return ''
    const name = btn(diary(k.from), other.name, 'link')
    return `<li>
      ${k.tag === 'gift' ? '受过' + name + '的接济' : name + '曾经背约'}
      <div>${read(k.day, '第 ' + k.day + ' 日')}
        ${k.answered ? read(k.answered, '第 ' + k.answered + ' 日回音') : '<small>记在心里</small>'}
      </div></li>`
  }
  return `<section class="fate-keeps"><h3>还记着的人</h3><ul>${join(rows.slice(0,2), render)}</ul>
    ${rows.length > 2 ? `<details><summary>另有 ${rows.length - 2} 桩</summary><ul>${join(rows.slice(2), render)}</ul></details>` : ''}
  </section>`
}

function eventRow(w, people, p, e) {
  // An off-site addressee can appear in the life archive without being on
  // scene. The source chapter must open on an actual participant that day.
  const reader = e.actors.includes(p.id) ? p.id : e.actors[0]
  const contacts = [...new Set([...e.actors, e.recipient])].filter(id => id !== p.id && people.has(id))
  const reason = e.arc?.reason
  const cause = e.arc?.influence
  const tag = e.arc ? stateOf(e.arc) : e.tag === 'echo' ? '旧事回音' : e.player ? '亲历' : e.kind
  const links = join(contacts, id => btn(diary(id), people.get(id).name + '的命书', 'link'))
  return `<li class="fate-node">
    <div class="fate-meta"><b>${tag}</b><small>第 ${e.day} 日 · ${month(e.day)} · ${place(w,e.place)}</small></div>
    <h4>${e.title}</h4>
    ${reason && !e.text.includes(reason) ? `<div class="fate-reason">${reason}</div>` : ''}
    <p>${e.text}</p>
    <div class="fate-sources">${read(e.day, icon('news') + '当日日报')}
      ${reader ? btn('book:' + e.day + ':' + reader, icon('book') +
        (p.id === reader ? '当日话本' : people.get(reader).name + '话本'), 'link') : ''}
      ${cause?.day ? read(cause.day,'缘起 · 第 '+cause.day+' 日') : ''}
      ${w.market && (cause || e.deal) ? btn('lab:'+reader+':'+(e.deal?'estate':'network'),e.deal?'查今日家业':'查今日人脉','link') : ''}
      ${e.origin ? read(e.origin.day, '翻回第 ' + e.origin.day + ' 日') : ''}${links}
    </div>
  </li>`
}

function groupView(w, people, p, group) {
  const { events, arc } = group
  const first = events[0]
  const last = events.at(-1)
  const span = first === last ? '' : `<small>第 ${first.day} 至 ${last.day} 日</small>`
  return `<article class="fate-entry ${arc?.outcome === 'lost' ? 'unfinished' : ''}">
    ${arc ? `<div class="fate-caption">${icon('quill')}<strong>${arc.label}</strong>${span}</div>` : ''}
    <ol class="fate-chain">${join(events, e => eventRow(w, people, p, e))}</ol>
  </article>`
}

function pagination(id, filter, groups, index) {
  const last = Math.ceil(groups.length / pageSize) - 1
  if (last < 1) return ''
  const go = (target, text, cls='link') => btn(diary(id, filter + '~' + target), text, cls,
    target < 0 || target > last ? 'disabled' : '')
  const years = new Map()
  for (let i = 0; i < groups.length; i++) {
    const y = Math.ceil(groups[i].day / 360)
    if (!years.has(y)) years.set(y, Math.floor(i / pageSize))
  }
  return `<div class="fate-jump">
    <div>${go(index - 1, icon('back') + '晚近')}
      <small>${index + 1} / ${last + 1}</small>
      ${go(index + 1, '更早' + icon('right'))}
    </div>
    ${years.size > 1 ? `<details><summary>按年份翻阅</summary><div>${join([...years], ([year, target]) =>
      go(target, '第' + year + '年'))}</div></details>` : ''}
  </div>`
}

export function fateView(game, page) {
  const { w } = game
  if (!(w.rules >= 3)) return '<p>此卷没有命书。新开一局即可翻阅。</p>'
  const people = new Map(w.people.map(p => [p.id, p]))
  const p = people.get(page.arg)
  if (!p) return '<p>未找到此人，请到众生录中另选一位。</p>'
  const [key, requested] = String(page.focus || '').split('~')
  const filter = Object.hasOwn(titles, key) ? key : 'all'
  const all = entries(game.lives?.[p.id] ?? [], p.id)
  const plans = all.filter(group => group.arc)
  const filters = { all, plans,
    memory: all.filter(group => debtTags.has(group.events[0].tag)),
    mine: all.filter(group => group.events.some(e => e.player))
  }
  const groups = filters[filter]
  const index = Math.max(0, Math.min(Math.ceil(groups.length / pageSize) - 1, Math.floor(Number(requested) || 0)))
  const pager = pagination(p.id, filter, groups, index)
  const rows = groups.slice(index * pageSize, (index + 1) * pageSize)
  const recent = p.memories.at(-1)
  const blank = filter !== 'all' ? '<p>这个门类还没记下什么事。</p>' : recent ?
    `<p>还没有记入命书的大事。最近一次见到${p.name}，是在${place(w,recent.place)}。</p>
      ${groupView(w,people,p,{events:[recent]})}` :
    `<p>${p.name}的这一页还空着。等江上过几日，再来看那桩心愿有了什么眉目。</p>`
  return `<div class="fate">
    ${portrait(game,p)}
    <div class="fate-spread">
      <div class="fate-notes">${current(w,p,plans)}${keeps(p,people)}</div>
      <section class="fate-history">
        <div class="fate-filters" role="group" aria-label="命书分类">
          ${join(Object.entries(titles), ([id, title]) => btn(diary(p.id,id + '~0'), title +
            `<span>${filters[id].length}</span>`, '', 'aria-pressed="' + (id === filter) + '"'))}
        </div>
        ${pager}
        ${join(rows, group => groupView(w,people,p,group)) || blank}
        ${(index + 1) * pageSize < groups.length ? btn(diary(p.id, filter + '~' + (index + 1)),
          '翻下一页' + icon('right'), 'link fate-more') : ''}
      </section>
    </div>
  </div>`
}
