import { Worker, workerData, parentPort } from 'node:worker_threads'
import { availableParallelism } from 'node:os'

// Exploratory, never substituted for the pinned release and holdout cohorts.
// One reproducible, jittered draw per stratum of the unsigned 32-bit space.
export function surveySeeds(n=1000) {
  let state=0x1d79fe36
  return Array.from({length:n},(_,i)=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0
    return Math.floor((i*2**32+state)/n)
  })
}
function batch(engine,seeds) {
  const rows=[]
  for(const seed of seeds) {
    const w=engine.createWorld(seed)
    const completed=new Set(), streaks=new Map()
    const row={seed,completedBy:0,residents:0,done:0,lost:0,hungry:0,longest:0,silence:0,meals:0}
    while(w.day<360) {
      const events=engine.advance(w)
      for(const e of events)if(e.arc?.stage===3) {
        completed.add(e.actors[0])
        if(completed.size===100 && !row.completedBy)row.completedBy=w.day
        row[e.arc.outcome]++
      }
      for(const p of w.people){
        if(p.relief?.day===w.day)row.meals++
        if(p.hunger) {
          row.hungry++
          const days=(streaks.get(p.id)??0)+1
          streaks.set(p.id,days)
          if(days>row.longest) {
            row.longest=days
            row.case={name:p.name,day:w.day,place:p.place}
          }
        } else streaks.delete(p.id)
        row.silence=Math.max(row.silence,w.day-p.last)
      }
    }
    row.residents=completed.size
    const {sales,jobs,loans,defaults,bankruptcies}=w.market.stats
    Object.assign(row,{sales,jobs,loans,defaults,bankruptcies})
    rows.push(row)
    if(rows.length%50===0)parentPort.postMessage({progress:50})
  }
  return rows
}
if(workerData?.type==='survey') {
  const engine=await import('../../src/engine.js')
  parentPort.postMessage({rows:batch(engine,workerData.seeds)})
}

export async function sweep(){
  const size=Math.min(3,availableParallelism())
  const seeds=surveySeeds()
  let done=0
  const parts=await Promise.all(Array.from({length:size},(_,i)=>new Promise((resolve,reject)=>{
    const slice=seeds.slice(Math.floor(1000*i/size),Math.floor(1000*(i+1)/size))
    const worker=new Worker(new URL(import.meta.url),{workerData:{type:'survey',seeds:slice}})
    let result
    worker.on('error',reject)
    worker.on('message',msg=>{
      if(msg.rows)result=msg.rows
      if(msg.progress){
        done+=msg.progress
        if(done%100===0)console.log('巡检完成至少 '+done+'/1000')
      }
    })
    worker.on('exit',code=>{
      if(code||result?.length!==slice.length)reject(Error('巡检未完成'))
      else resolve(result)
    })
  })))
  const rows=parts.flat()
  const stats={}
  for(const key of ['completedBy','residents','done','lost','hungry','longest','silence','sales','jobs','loans','defaults','bankruptcies','meals']) {
    const arr=rows.map(r=>r[key]).sort((a,b)=>a-b)
    stats[key]={min:arr[0],median:(arr[499]+arr[500])/2,p90:arr[899],max:arr[999]}
  }
  return {days:360,stats,rows}
}
