import assert from 'node:assert/strict'
import { start, history, step, pack, restore, LIMIT } from '../src/session.js'
import { edition, chapter } from '../src/story.js'

const game=start()
const snapshots = new Map()
const stats = { total:0, kinds:new Set(), weather:new Set(), tags:{pact:0,breach:0,love:0} }
const startTime = performance.now()
for(;;){
  const w=game.w
  stats.weather.add(w.weather)
  for(let i=w.events.length-1; i>=0 && w.events[i].day===w.day; i--){
    const e=w.events[i]
    stats.total++
    if (Object.hasOwn(stats.tags,e.tag))stats.tags[e.tag]++
    stats.kinds.add(e.kind)
    assert.ok(e.title.length>=8 && e.title.length<=16 && !/undefined|NaN/.test(e.text))
  }
  if(w.day%1739===0 || w.day===1 || w.day%9000===0) snapshots.set(w.day,[edition(w),chapter(w)])
  if(w.day===LIMIT)break
  step(game)
}
const ms=Math.round(performance.now()-startTime)
assert.equal(game.years.length,100)
assert.equal(game.years.reduce((acc,y)=>acc+y.count,0),stats.total)
for(const [day,reference] of snapshots) {
  const old = history(game,day)
  assert.deepEqual([edition(old,day),chapter(old,day)],reference)
}
const save = pack(game)
const replay=restore(save)
assert.deepEqual(replay.w,game.w)
assert.deepEqual(replay.years,game.years)
assert.deepEqual(replay.lives,game.lives)
assert.equal(game.series.length,1201)
assert.deepEqual(replay.series,game.series)
assert.throws(()=>step(replay))
console.log({seed:game.w.seed,days:game.w.day,ms,events:stats.total,kinds:stats.kinds.size,
  weather:stats.weather.size,...stats.tags,issuesChecked:snapshots.size,bytes:Buffer.byteLength(save)})
