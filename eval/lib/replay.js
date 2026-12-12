import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ROOT, BASE, digest } from './core.js'

const state = s=>digest([s.w,s.years,s.bells])
const reading = (story,w,d)=>digest([story.edition(w,d),story.chapter(w,d),story.chapter(w,d,'pei')])
const same = (a,b)=>digest(a)===digest(b)
const invalid = [
  ['截断','{"version":'],['空文档',''],['空值','null'],
  ['版本',{version:'other'}],['负种子',{seed:-1}],['种子上界',{seed:2**32}],
  ['未知人物',{role:'shan'}],['未知关注',{stars:['!']}],['空日',{day:0}],
  ['越过百年',{day:36001}],['非整数日',{day:2.5}],['错误行动形状',{actions:[['2','pei','work']]}],
  ['两次行动同日',{actions:[[2,'pei','work'],[2,'shi','work']]}],
  ['倒序',{actions:[[3,'pei','work'],[2,'pei','work']]}],
  ['跨级听铃',{actions:[[2,'bell','bank']]}],
  ['越过相邻水道',{actions:[[2,'pei','move-ridge']]}],
  ['未来行动',{actions:[[20,'pei','work']]}],
  ['冒名',{actions:[[2,'none','work']]}]
]

export async function evaluate({seeds,days,session,engine,story,storage,bell}) {
  const samples=[],checks=[]
  function gate(id,label,rows,note) {
    const bad=rows.filter(r=>!r.ok)
    checks.push({id:'save.'+id,label,value:bad.length,limit:0,op:'==',unit:'处',severity:'hard',
      note:note+'。核验 '+rows.length+' 例。'})
    samples.push({id:'save.'+id,total:rows.length,failures:bad.slice(0,6)})
  }
  const fixtures=JSON.parse(await readFile(join(ROOT,'eval','fixtures.json'),'utf8'))
  if (fixtures.from!==BASE || fixtures.fixtures.length!==4) throw Error('旧档样本来源不符')
  const archived=fixtures.fixtures.map(({save,signature,nextMonth})=>{
    const row={seed:save.seed,day:save.day}
    try {
      const s=session.restore(JSON.stringify(save))
      row.worldMatch=state(s)===signature
      row.formatMatch=same(JSON.parse(session.pack(s)),save)
      for(let n=0;n<30;n++) session.step(s)
      row.monthMatch=state(s)===nextMonth
      row.ok=row.worldMatch && row.formatMatch && row.monthMatch
    } catch (e) {row.error=e.message}
    return row
  })
  gate('legacy','原版存档不兼容',archived,'由指定 1.0 提交生成四份存档，含跨年听铃。验导出字段、全世界与年鉴摘要和再过三十日的一致性')

  // A fixed 1.0 timeline lets readers compare two renderers on identical facts.
  const illustration=session.restore(JSON.stringify({
    version:'lujiang/1',seed:7321,day:6,actions:[2,3,4,5,6].map(day=>[day,'pei','work']),
    role:'pei',stars:[]}))
  const pagesOfWork=[3,6].map(day=>{
    const {paragraphs,events}=story.chapter(illustration.w,day,'pei')
    return {day,paragraphs,fact:events[0].text}
  })
  samples.push({id:'example',seed:7321,pages:pagesOfWork})

  const reloads=[],rewinds=[],pages=[]
  for(const seed of seeds) {
    const game=session.start(seed)
    game.role='pei'
    const end=Math.min(800,days)
    const branchAt=end-30
    let branchHash
    const snapshots=new Map()
    for(let day=1;day<=end;day++) {
      if (day!==1) {
        if (day>=end-84 && !bell.bellScene(game.w).ending) {
          const opts=bell.bellScene(game.w).options
          session.step(game,'bell',opts[seed%opts.length].id)
        } else if (day%5===0) {
          const actor=game.w.people[(day+seed)%game.w.people.length]
          const options=engine.choices(game.w,actor.id)
          session.step(game,actor.id,options[(day+seed)%options.length].id)
        } else session.step(game)
      }
      if([1,30,45,60,90,358,695,704,717,719,720,721,728,end-30,end].includes(day))
        snapshots.set(day,reading(story,game.w,day))
      if(day===branchAt)branchHash=state(game)
    }
    const text=session.pack(game)
    const resumed=session.restore(text)
    const fork=session.restore(text,branchAt)
    const matched=state(resumed)===state(game) && text===session.pack(resumed)
    const exact=state(fork)===branchHash
    for(const day of [...snapshots.keys()].reverse()) {
      const source=session.history(resumed,day)
      pages.push({seed,day,ok:reading(story,source,day)===snapshots.get(day)})
    }
    session.step(fork,'pei','work')
    rewinds.push({seed,branchAt,ok:exact && fork.w.day===branchAt+1 && session.pack(game)===text})
    session.step(resumed,'shi','work')
    session.step(game,'shi','work')
    reloads.push({seed,day:end,ok:matched && state(game)===state(resumed)})
  }
  gate('repeat','读档或续行分歧',reloads,'每个世界每五日发出不同指令，夹入听铃，读档后再由石大有行动，核对世界、年鉴和铜铃记忆')
  gate('rewind','回溯错位或污染原卷',rewinds,'回到终点前三十日，比对当时完整摘要，另选一项行动并复查原卷')
  gate('archive','缓存与实时记录不符',pages,'在同一次游戏沿途记下报纸和两种话本，读档后倒序查阅，完整组覆盖第 720 日快照两侧')
  const base={...JSON.parse(session.pack(session.start())),day:10}
  gate('reject','错误存档被接受',invalid.map(([type,data])=>{
    try {session.restore(typeof data==='string'?data:JSON.stringify({...base,...data}));return {type,ok:false}}
    catch {return {type,ok:true}}
  }),'覆盖语法、版本、边界、身份、行动次序和支线路径')

  let content=null, full=false
  const disk={getItem(){return content},setItem(k,s){if(full)throw Error('容量不足');content=s}}
  const a=storage.openShelf(disk), b=storage.openShelf(disk)
  const first=a.load(), second=b.load()
  session.step(first)
  a.save(first)
  const before=content
  const conflict=!b.save(second) && before===content && !!b.issue
  full=true
  const quota=!a.swap(first,second) && content===before && a.prior()===session.pack(first)
  content='bad'
  const bad=storage.openShelf(disk)
  const damaged=!bad.save(bad.load()) && bad.damaged==='bad' && content==='bad'
  const missing=storage.openShelf({getItem(){throw Error('不可用')}})
  const memory=!missing.save(missing.load()) && !!missing.issue
  gate('shelf','双卷保护失效',Object.entries({conflict,quota,damaged,memory}).map(([mode,ok])=>({mode,ok})),
    '模拟两窗口交错写入、容量不足、损坏内容和禁止访问，核对原始数据或恢复提示')
  return {checks,samples}
}
