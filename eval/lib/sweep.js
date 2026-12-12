// Exploratory, never substituted for the pinned release and holdout cohorts.
// Draw one hundred evenly spaced points from the unsigned 32-bit seed range.
export function sweep({engine}) {
  const rows=[]
  for(let n=0;n<100;n++) {
    const seed=Math.floor((n+.5)*2**32/100)
    const w=engine.createWorld(seed)
    const completed=new Set(), streaks=new Map()
    const row={seed,completedBy:0,residents:0,done:0,lost:0,hungry:0,longest:0,silence:0}
    while(w.day<360) {
      const events=engine.advance(w)
      for(const e of events)if(e.arc?.stage===3) {
        completed.add(e.actors[0])
        if(completed.size===100 && !row.completedBy)row.completedBy=w.day
        row[e.arc.outcome]++
      }
      for(const p of w.people){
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
    rows.push(row)
  }
  const stats={}
  for(const key of ['completedBy','residents','done','lost','hungry','longest','silence']) {
    const arr=rows.map(r=>r[key]).sort((a,b)=>a-b)
    stats[key]={min:arr[0],median:(arr[49]+arr[50])/2,p90:arr[89],max:arr[99]}
  }
  return {days:360,stats,rows}
}
