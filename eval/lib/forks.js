import {digest} from './core.js'

function state(g) {
  return digest([g.w,g.years,g.bells,g.role,g.stars,g.actions,g.lives,g.series,[...g.checkpoints.keys()]])
}
const key = e=>JSON.stringify([e.day,e.kind,e.place,e.title,e.text,e.actors,e.recipient])
const ordered = events=>events.map(key).sort()
const summary = arm=>({choice:arm.action.label,coins:arm.final.coins,place:arm.final.place,
  name:arm.final.name,localFood:arm.final.localFood,plan:arm.final.plan,first:arm.events.find(e=>e.player)?.text,
  distinct:arm.only.length,last:arm.chain.at(-1)?.event.text})

export async function evaluate({session,fork,seeds,quick}) {
  const samples=[],checks=[]
  const times=quick?[30]:[30,90,360]
  for (const seed of seeds) {
    const original=session.start(seed)
    const last=quick?60:785
    while(original.w.day<last) {
      if(original.w.day%61===0)session.step(original,'shi','work')
      else session.step(original)
    }
    const source=session.pack(original), stamp=state(original)
    for (const [i,days] of times.entries()) {
      const day=quick?50:[719,720,last][i]
      const personId=['pei','shi','zhi'][i]
      const left=['work','repair','work'][i],right=['repair','watch','watch'][i]
      const trial=fork.compareForks(original,{day,personId,left,right,days})
      const row={seed,day,personId,days,left:summary(trial.left),right:summary(trial.right),
        shared:trial.common.events.length,weather:trial.common.sameRiver,
        divergence:digest(trial.left.final)!==digest(trial.right.final),bad:0,split:0}
      for (const arm of [trial.left,trial.right]) {
        const control=session.restore(source,day)
        const cmd=arm===trial.left?left:right
        control.role=cmd==='watch'?'':personId
        if(control.role)session.step(control,personId,cmd)
        else session.step(control)
        const first=control.w.people.find(p=>p.id===personId)
        if(arm.first.coins!==first.coins || arm.first.place!==first.place) row.bad++
        while(control.w.day<day+days)session.step(control)
        if(state(control)!==state(arm.game) || session.pack(control)!==session.pack(arm.game)) row.bad++
        const resumed=session.restore(session.pack(arm.game))
        session.step(resumed)
        session.step(control)
        if(state(control)!==state(resumed))row.bad++
        const all=[...trial.common.events,...arm.only]
        if(digest(ordered(arm.events))!==digest(ordered(all)) ||
          arm.events.some(e=>e.day<=day || e.day>day+days)) row.split++
      }
      const overlap = new Set(ordered(trial.left.only))
      if(trial.right.only.some(e=>overlap.has(key(e))))row.split++
      // Play on in A, then check source and B even after one more mutation.
      const untouched=state(trial.right.game)
      session.step(trial.left.game,'pei','work')
      row.changed=state(original)!==stamp || source!==session.pack(original) || state(trial.right.game)!==untouched
      samples.push(row)
    }
  }
  const total=samples.length
  const sum=k=>samples.reduce((n,s)=>n+Number(s[k]),0)
  function gate(id,label,key,note) {
    checks.push({id:'fork.'+id,label,value:sum(key),op:'==',limit:0,unit:'处',note:total+' 对。'+note,severity:'hard'})
  }
  gate('replay','双卷与独立重演分歧','bad','从存档按原选择重演至分岔日，分别按正常行动重走两卷，核对钱、地点、完整世界、命书、年鉴与再读档续行。')
  gate('split','共同与独有事件划分错误','split','合并共同与独有记录应还原各卷事实，两卷独有部分不重合。')
  gate('isolation','原卷或另一卷被改写','changed','甲卷多走一天，乙卷和原卷完整状态应不变。')
  checks.push({id:'fork.impact',label:'期末仍有可见差异的配对',value:Math.round(10000*sum('divergence')/total)/100,
    op:'>=',limit:50,unit:'%',severity:'quality',note:'比较两卷期末当事人的收支、计划、人情和七地状态。'+sum('divergence')+'/'+total+' 对仍有差异。含后续天气与偶遇的影响。'})
  return {checks,samples}
}
