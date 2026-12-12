import test from 'node:test'
import assert from 'node:assert/strict'
import { start, step, history, pack, restore } from '../src/session.js'
import { chapter, edition } from '../src/story.js'
import { fateView } from '../src/fate.js'

const render = (game, arg = 'pei', focus = '') => fateView(game, { arg, focus })

test('新卷首日有心愿、打算和换人入口，前版保留话本但不显示新命书', () => {
  const game = start()
  const fresh = render(game)
  const pei = game.w.people.find(p => p.id === 'pei')
  assert.ok(fresh.includes(pei.goal))
  assert.ok(fresh.includes(pei.plan.label))
  assert.equal(fresh.match(/<option /g).length, game.w.people.length)
  assert.match(fresh, /data-do="book:1:pei"/)
  assert.match(fresh, /data-do="fork:pei"/)
  assert.doesNotMatch(render(game, 'unknown'), /undefined|NaN/)
  const old = start(7321, 'lujiang/2')
  assert.doesNotMatch(render(old), /fate-person/)
  assert.equal(chapter(old.w).title, '顺风船上的六文钱')
  assert.equal(edition(old.w).headline, '顺风船捎来救急粮')
})

test('已收尾的筹划按发生顺序整桩呈现，旧报、话本、相关人物可以互证', () => {
  const game = start(7321)
  for (let i = 0; i < 200; i++) step(game)
  const end = Object.values(game.lives).flat().find(e => e.arc?.stage === 3 && e.day < game.w.day - 45)
  assert.ok(end)
  const owner = end.actors[0]
  const chain = game.lives[owner].filter(e => e.arc?.id === end.arc.id)
  assert.deepEqual(chain.map(e => e.arc.stage), [1,2,3])
  const html = render(game, owner, 'plans~0')
  let pos = -1
  for (const event of chain) {
    assert.ok(html.indexOf(event.text) > pos)
    pos = html.indexOf(event.text)
    assert.ok(html.includes('data-do="news:' + event.day + '"'))
    assert.ok(html.includes('data-do="book:' + event.day + ':' + owner + '"'))
    const day = history(game, event.day)
    assert.ok(edition(day, event.day).items.some(e => e.id === event.id))
    const book = chapter(day, event.day, owner)
    assert.equal(book.events[0].id, event.id)
    assert.ok(book.paragraphs.includes(event.text))
    if (book.events[1]) {
      assert.equal(book.events[1].id, event.arc.previous)
      assert.equal(book.events[1].arc.id, event.arc.id)
    }
    assert.doesNotMatch(book.paragraphs.join(''), /@|undefined|NaN/)
    if (event.actors[1]) assert.ok(html.includes('data-do="fate:' + event.actors[1] + ':all~0"'))
  }
  assert.equal(render(restore(pack(game)), owner, 'plans~0'), html)
})

test('超过直接回看的跨度后，不引用已从旧报缓冲中消失的前一段', () => {
  const game = start()
  const sample = (day,stage) => ({
    id: 'e' + day, day, place: 'ferry', actors: ['pei'], title: '补帆', text: '记下第' + day + '日的帆。',
    weight: 4, kind: '生计', tag: 'plan',
    arc: { id:'pei-1', label:'修一片旧帆', stage, previous:'e1', outcome:stage === 3 ? 'lost' : 'open' }
  })
  const w = game.w
  w.events = [sample(1,2), sample(21,3)]
  w.day = 21
  const page = chapter(w)
  assert.equal(page.events.length, 1)
  assert.match(page.title, /未竟/)
  w.events.shift()
  w.day += 29
  assert.deepEqual(chapter(w, 21), page)
})

test('受恩者异地回信时，收信人命书仍能查到旧因和真正执笔人的话本', () => {
  const game = start(0)
  const e = {
    id:'e5001', day:413, title:'石大有还记得那八文钱', text:'石大有托人给裴野捎去六文钱。',
    kind:'交游', weight:3, tag:'echo', actors:['shi'], recipient:'pei', place:'dye',
    origin:{id:'e8',from:'pei',place:'ferry',tag:'gift',day:2}
  }
  game.w.day = e.day
  game.w.events = [e]
  game.lives.pei = [e]
  const html = render(game,'pei','memory~0')
  assert.match(html, /data-do="news:2"/)
  assert.match(html, /data-do="book:413:shi"/)
  assert.doesNotMatch(html, /data-do="book:413:pei"/)
  const text = chapter(game.w).paragraphs.join('')
  assert.ok(text.includes(e.text))
  assert.match(text, /脚夫/)
  assert.doesNotMatch(text, /摊在跟前的纸/)
  e.actors.push('pei')
  e.origin.tag = 'breach'
  e.text = '石大有把合铺的契纸退给裴野。'
  assert.match(chapter(game.w).paragraphs.join(''), /笔尖还干着/)
})

test('百年纪事按组分页，末页与越界命令回退可用，卷终保留平行推演', () => {
  const game = start()
  game.w.day = 36000
  game.lives.pei = Array.from({length: 3600}, (_, i) =>
    ({ ...game.w.events[0], id:'r' + i, day:10*i + 1, tag:'gift', text:'旧事' + i + '。' }))
  const first = render(game)
  assert.ok(first.includes('旧事3599。'))
  assert.ok(!first.includes('旧事0。'))
  assert.match(first, /第100年/)
  assert.match(first, /data-do="fork:pei"/)
  assert.equal(render(game, 'pei', 'all~99999'), render(game,'pei','all~899'))
  assert.match(render(game,'pei','all~899'), /旧事0。/)
  assert.equal(render(game,'pei','__proto__~-1'), first)
  assert.equal(render(game,'pei','all~oops'), first)
})
