import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chapter, edition } from '../src/story.js'
import { advance, createWorld } from '../src/engine.js'
import { bellScene, ringBell } from '../src/bell.js'

function news(day, fields = {}) {
  return {
    id: 'e' + day, day, place: 'town', kind: '交游', actors: ['a', 'b'],
    weather: '江雾', water: 51, title: '桥头有人相会', text: '两人在桥头喝了一盏茶。', weight: 3,
    ...fields
  }
}

function world() {
  return {
    seed: 73, day: 5, weather: '大雨', water: 98,
    people: [
      { id: 'a', name: '简行', place: 'ridge', secret: '私事绝不可写进日报' },
      { id: 'b', name: '苏绾', place: 'town' },
      { id: 'c', name: '蒙山月', place: 'ridge' }
    ],
    places: [
      { id: 'town', name: '临山县城' }, { id: 'ridge', name: '赤眉岭' }
    ],
    events: [
      news(1, { actors: ['a'], kind: '行旅', place: 'town', title: '简行下山', text: '简行到了山脚，进了临山县城。' }),
      news(2),
      news(2, { id: 'e2b', actors: [], weight: 5, kind: '山水', title: '鹭江涨水', text: '浪头漫过了堤岸。' }),
      news(5, { actors: ['c'], title: '山月星图', text: '蒙山月点亮了一颗小星。' })
    ]
  }
}

test('往期头条与水情取自当日记录，不能读取角色私事或篡改事件顺序', () => {
  const w = world()
  const copy = structuredClone(w)
  const issue = edition(w, 2)
  assert.deepEqual(issue.items.map(e => e.id), ['e2b', 'e2'])
  assert.equal(issue.headline, issue.items[0].title)
  assert.equal(issue.lead, issue.items[0].text)
  const text = JSON.stringify(issue.columns)
  assert.match(text, /江雾/)
  assert.match(text, /51/)
  assert.doesNotMatch(text, /大雨|98|私事|山月/)
  assert.deepEqual(w, copy)
})

test('人物章优先当日亲历，回溯只收入与主角有关的往事', () => {
  const w = world()
  const a = chapter(w, 2, 'a')
  const b = chapter(w, 2, 'b')
  assert.deepEqual(a.events.map(e => e.id), ['e2', 'e1'])
  assert.deepEqual(b.events.map(e => e.id), ['e2'])
  for (const page of [a, b]) {
    const text = page.paragraphs.join('')
    assert.doesNotMatch(text, /私事|星图|蒙山月|大雨|漫过了堤岸/)
    for (const e of page.events) assert.ok(text.includes(e.text))
  }
  assert.equal(chapter(w, 2).events[0].id, 'e2b')
  assert.match(chapter(w, 5, 'a').title, /旧事/)
  assert.deepEqual(chapter(w, 2, 'c').events, [])
})

test('无记录、无人物与越界日期均有可展示的缺页提示', () => {
  const w = world()
  for (const day of [-1, 0, 3, 53]) {
    assert.deepEqual(edition(w, day).items, [])
    assert.deepEqual(chapter(w, day, 'a').events, [])
    assert.ok(chapter(w, day).paragraphs.length)
  }
  assert.deepEqual(chapter(w, 5, 'not-a-person').events, [])
  w.events = []
  assert.equal(edition(w).items.length, 0)
  assert.equal(chapter(w).events.length, 0)
})

test('所有题材都有首尾，故事复读一致，连续三日同行动有不同场景', () => {
  const w = world()
  for (const kind of ['生计', '交游', '纷争', '行旅', '山水', '势力', '奇遇', '情缘', '心愿', '其他']) {
    const titles = new Set()
    w.events = []
    for (const day of [3, 4, 5]) {
      w.events.push(news(day, { kind, player: true }))
      const page = chapter(w, day)
      titles.add(page.title)
      assert.deepEqual(page, chapter(structuredClone(w), day))
      assert.match(page.paragraphs[0], /^“/)
      assert.doesNotMatch(page.paragraphs.join(''), /@|undefined|null|私事/)
      assert.ok(page.paragraphs.join('').includes(w.events[0].text))
    }
    assert.equal(titles.size, 3)
  }
})

test('角色搬迁、后来的天气与新事件不改写往期', () => {
  const w = world()
  const old = chapter(w, 2, 'a')
  const paper = edition(w, 2)
  w.day = 29
  w.people[0].place = 'town'
  w.weather = '晴'
  w.water = 4
  w.events.push(news(29, { player: true, title: '简行回家', text: '简行回山了。' }))
  assert.deepEqual(chapter(w, 2, 'a'), old)
  assert.deepEqual(edition(w, 2), paper)
})

test('开局三篇和百人各自的拿手本领都有对应的取材记录', () => {
  const initial = createWorld()
  const first = ['pei', 'zhi', 'shen'].map(id => chapter(initial, 1, id))
  assert.equal(new Set(first.map(s => s.title)).size, 3)
  assert.ok(first.every(s => s.paragraphs.length >= 8))
  for (const person of initial.people) {
    const w = structuredClone(initial)
    advance(w, { personId: person.id, id: 'skill' })
    const paper = edition(w)
    const story = chapter(w)
    assert.equal(paper.items[0].tag, 'project')
    assert.equal(story.events[0].id, paper.items[0].id)
    assert.ok(story.paragraphs.join('').includes(paper.lead))
    assert.doesNotMatch(story.paragraphs.join(''), /@|undefined|null/)
  }
})

test('滚动裁剪四十五日记录后，三十日在架日报与各视角短章仍可原样复读', () => {
  const w = createWorld(5104)
  const cache = []
  function read(day) {
    return JSON.stringify([edition(w, day), chapter(w, day), chapter(w, day, 'shi')])
  }
  while (w.day <= 100) {
    cache[w.day] = read(w.day)
    if (w.day >= 30) assert.equal(read(w.day - 29), cache[w.day - 29])
    advance(w, w.day % 7 ? null : { personId: 'pei', id: 'visit' })
  }
})

test('铜铃支线四种收束互不串线，可追溯所听到的心愿，后续不会改写开头', () => {
  const endings = new Set()
  for (const route of ['reed', 'kiln']) {
    for (const choice of ['deck', 'bank']) {
      const w = createWorld()
      ringBell(w, choice === 'deck' ? 'sleeve' : 'bowl')
      const opening = chapter(w)
      for (let i = 0; i < 10; i++) {
        const view = bellScene(w)
        if (view.ending) break
        const options = view.options.map(o => o.id)
        const id = [route, choice, route === 'reed' ? 'earn' : 'pay'].find(v => options.includes(v)) ?? options[0]
        ringBell(w, id)
        const page = chapter(w)
        assert.equal(page.events[0].optionId, id)
        assert.ok(page.paragraphs.includes(edition(w).lead))
        assert.doesNotMatch(page.paragraphs.join(''), /@|undefined|null/)
      }
      const end = chapter(w)
      endings.add(end.paragraphs.at(-1))
      assert.equal(end.events[0].sceneEnding, route + '-' + choice)
      assert.equal(end.events[1].optionId, 'listen')
      assert.deepEqual(chapter(w, 2), opening)
    }
  }
  assert.equal(endings.size, 4)
})

test('同权头条优先昨日少见的题材，玩家当天的行动仍优先', () => {
  const w = world()
  w.events = [news(4), news(5), news(5, { id: 'trek', kind: '行旅' })]
  assert.equal(edition(w).items[0].id, 'trek')
  assert.equal(chapter(w).events[0].id, 'trek')
  w.events[1].player = true
  assert.equal(edition(w).items[0].id, 'e5')
  assert.equal(chapter(w).events[0].id, 'e5')
})

test('相隔七日的旧事放满三十日仍逐字一致，包含最早一期的前日题材', () => {
  const w = world()
  w.day = 23
  w.events = [news(7), news(8), news(9), news(9, { id: 'alt', kind: '行旅' }),
    news(16, { actors: ['a'] }), news(23, { actors: ['c'] })]
  const page = chapter(w, 23, 'a')
  assert.equal(page.events[0].day, 16)
  assert.match(page.title, /旧事/)
  w.day += 29
  w.events = w.events.filter(e => e.day > w.day - 45)
  assert.equal(w.events[0].day, 8)
  assert.deepEqual(chapter(w, 23, 'a'), page)
})

test('异地传信不会把收信人写成寄件人，旁人回看不会颠倒还钱方向', () => {
  const w = world()
  for (const [tag, kind, text, clue] of [
    ['part', '纷争', '简行把红绳和伞一起寄还苏绾。', '简行抚平了'],
    ['letter', '交游', '简行写信，请苏绾再谈一次。', '简行把笔尖']
  ]) {
    w.events = [news(5, { actors: ['a'], tag, kind, recipient: 'b', text })]
    assert.ok(chapter(w).paragraphs[1].includes(clue))
    assert.deepEqual(chapter(w, 5, 'b').events, [])
  }
  w.events = [news(5, { tag: 'return', text: '简行归还了欠苏绾的八文钱。' })]
  const prose = chapter(w, 5, 'b').paragraphs.join('').replace(w.events[0].text, '')
  assert.match(prose, /简行/)
  assert.doesNotMatch(prose, /苏绾/)
})

test('连续两周接急差时，开场和收束都随活计变化', () => {
  const w = createWorld(37)
  const first = new Set(), last = new Set()
  for (let i = 0; i < 14; i++) {
    advance(w, { personId: 'pei', id: 'work' })
    const page = chapter(w)
    const ending = page.paragraphs.at(-1)
    first.add(page.paragraphs[0])
    last.add(ending.slice(-24))
    assert.ok(page.paragraphs.join('').includes(page.events[0].text))
  }
  assert.equal(first.size, 14)
  assert.equal(last.size, 14)
})
