import { digest } from './core.js'

const percent = (a,b)=>Math.round(a*10000/b)/100
const actor = (w,id)=>w.people.find(p=>p.id===id)
const byTag=new Set(['plan','echo','gift','return','love','part','pact','breach','letter','peace','bell','business'])
const short = e=>({id:e.id,day:e.day,title:e.title,text:e.text})
const sum = (xs,key)=>xs.reduce((acc,s)=>acc+s[key],0)
const min = (xs,key)=>Math.min(...xs.map(s=>s[key]))

// Same pre-decision snapshot, including residence, money, relationships and
// random cursor. Only the temperament flags change. Ignore wording entirely.
export function personality(w,decide) {
  const before=digest(w)
  let changed=0, responses=0, costGap=0
  const byStrategy={}
  for(const p of w.people) {
    const decideFor=(bold,generous)=>decide(w,{...p,bold,generous})
    const a=decideFor(true,false), b=decideFor(false,true), real=decide(w,p)
    const signature=c=>[c.kind,c.method,c.cost,c.companion].join('/')
    if(signature(a)!==signature(b))changed++
    if(a.companion!==b.companion || a.cost!==b.cost) responses++
    costGap+=a.cost-b.cost
    byStrategy[real.method]=(byStrategy[real.method]??0)+1
  }
  if(before!==digest(w)) throw Error('读取筹划改变了世界')
  return {changed,responses,costGap,byStrategy}
}

// Intervene long after an actual player gift. The control still knows the
// giver, retains ordinary memories and has the exact same cash and RNG.
export function memoryPair(engine,seed,giver='pei') {
  const w=engine.createWorld(seed)
  const gift=engine.advance(w,{personId:giver,id:'help'}).find(e=>e.player && e.tag==='gift')
  if(!gift)throw Error('未产生接济事件')
  const recipient=gift.actors[1]
  while(w.day<gift.day+330)engine.advance(w)
  const p=actor(w,recipient), index=p.keeps.findIndex(k=>k.id===gift.id)
  const clean=!w.events.some(e=>e.id===gift.id)&&!p.memories.some(e=>e.id===gift.id)
  const other=structuredClone(w)
  const notes=actor(other,recipient).keeps
  if(index>=0) notes.splice(index,1)
  const until=gift.day+450
  const trace=branch=>{
    while(branch.day<until) {
      const e=engine.advance(branch).find(x=>x.tag==='echo' && x.origin?.id===gift.id)
      if(e) return { ...short(e), valid:e.actors[0]===recipient && e.recipient===giver &&
        e.origin.day===gift.day && e.day-gift.day>=360 && e.amount===6 }
    }
    return null
  }
  const real=trace(w),control=trace(other)
  return {giver,recipient,gift:short(gift),before:gift.day+330,until,clean,retained:index>=0,real,control}
}

function observe(ctx,seed) {
  const {session,days,intent,engine,quick}=ctx
  const g=session.start(seed),w=g.w
  const traits=personality(w,intent.decidePlan)
  const samples={seed,days,traits,errors:[],bad:0,chains:0,won:0,lost:0,links:0,ordered:0,persons:0,
    echoes:0,refusals:0,gifts:0,oldest:0,known:0,controls:0,broken:0,cases:[],kinds:[],starts:0}
  const log=new Map(),byPerson=new Map(w.people.map(p=>[p.id,[]]))
  const arcs=new Map(),finished=new Map(),themes=new Set()
  function fail(reason,event){
    samples.bad++
    if(samples.errors.length<6)samples.errors.push({day:w.day,reason,id:event?.id})
  }
  for(let day=1;day<=days;day++){
    if(day>1)session.step(g)
    let begin=w.events.length
    while(begin && w.events[begin-1].day===day)begin--
    for(const e of w.events.slice(begin)) {
      if(!byTag.has(e.tag) && !e.player)continue
      if(log.has(e.id))fail('编号重复',e)
      log.set(e.id,e)
      for(const id of new Set([...e.actors,e.recipient].filter(Boolean)))byPerson.get(id).push(e.id)
      if(e.tag==='plan') {
        samples.ordered++
        const arc=e.arc
        if(!arc || !arc.id){fail('筹划无编号',e);continue}
        const prev=arcs.get(arc.id)??[],last=prev.at(-1)
        if(arc.stage!==prev.length+1 || arc.stage>3 || arc.previous!==(last?.id??'') ||
          !arc.kind || !arc.label || !arc.reason || !arc.method || !Number.isInteger(arc.cost) || arc.cost<0 ||
          (arc.stage<3 ? arc.outcome!=='open' : !['done','lost'].includes(arc.outcome)) ||
          (last && (last.actors[0]!==e.actors[0] || last.day>=e.day || last.arc.kind!==arc.kind ||
            last.arc.label!==arc.label || last.arc.outcome!=='open')))fail('前序或结局不符',e)
        if(last)samples.links++
        else samples.starts++
        prev.push(e)
        arcs.set(arc.id,prev)
        if(arc.stage===3) {
          themes.add(arc.kind)
          samples.chains++
          samples[arc.outcome==='done'?'won':'lost']++
          if(!finished.has(e.actors[0]))finished.set(e.actors[0],arc.label+'/'+arc.outcome)
          if(!samples.example || (e.actors[0]==='pei' && samples.example.actor!=='pei')){
            samples.example={actor:e.actors[0],name:actor(w,e.actors[0]).name,label:arc.label,outcome:arc.outcome,
              scenes:prev.map(node=>({...short(node),reason:node.arc.reason}))}
          }
        }
      }
      if(e.tag==='echo') {
        samples.echoes++
        const o=e.origin, old=log.get(o?.id)
        if(!old || !['gift','breach'].includes(old.tag) || o.tag!==old.tag || o.day!==old.day ||
          o.place!==old.place || e.recipient!==old.actors[0] || o.from!==e.recipient ||
          e.actors[0]!==old.actors[1] || e.day-old.day<(o.tag==='gift'?360:60) ||
          (o.tag==='gift' && e.amount!==6))fail('回音溯源失败',e)
        else {
          samples.oldest=Math.max(samples.oldest,e.day-old.day)
          samples[o.tag==='gift'?'gifts':'refusals']++
        }
      }
    }
  }
  for(const [id,expected] of byPerson){
    const events=g.lives[id]
    if(!events || events.length!==expected.length || events.some((e,i)=>e!==log.get(expected[i])))fail('命书漏记或误收 '+id)
    const p=actor(w,id)
    if(p.keeps.length>6 || p.keeps.some(m=>{
      const o=log.get(m.id)
      return !o || o.day!==m.day || o.actors[1]!==id || o.actors[0]!==m.from || o.tag!==m.tag
    }))fail('长期记忆与历史不符 '+id)
  }
  if(samples.example)for(const e of samples.example.scenes) {
    const old=session.history(g,e.day)
    const exact=old.events.find(o=>o.id===e.id)
    if(!exact || digest(exact)!==digest(log.get(e.id)))fail('旧报来源不符',e)
  }
  samples.persons=finished.size
  samples.kinds=[...themes].sort()
  samples.first=Object.fromEntries(finished)
  for(const giver of quick?['pei']:['pei','shi','zhi']) {
    const trial=memoryPair(engine,seed,giver)
    samples.cases.push(trial)
    if(trial.real?.valid)samples.known++
    if(trial.control)samples.controls++
    if(!trial.clean || !trial.retained || (trial.real&&!trial.real.valid))samples.broken++
  }
  return samples
}

export async function evaluate(ctx) {
  const samples=ctx.seeds.map(s=>observe(ctx,s))
  const checks=[]
  function gate(id,label,value,limit,unit,note,mandatory=false) {
    checks.push({id:'life.'+id,label,value,limit,unit,op:mandatory?'==':'>=',severity:mandatory?'hard':'quality',note})
  }
  const n=samples.length, trials=samples.reduce((a,s)=>a+s.cases.length,0)
  const r=sum(samples,'known'),c=sum(samples,'controls')
  let equal=0,total=0
  for(let i=0;i<n;i++)for(let j=0;j<i;j++)for(const [id,result] of Object.entries(samples[i].first)) {
    if(!samples[j].first[id])continue
    total++
    equal+=Number(samples[j].first[id]===result)
  }
  const responses=samples.reduce((v,s)=>v+s.traits.responses,0)
  gate('truth','事件链、回音或命书失真',sum(samples,'bad'),0,'处',
    '逐节点验证主角、顺序、前因、花费、结果、旧恩来源和人物索引，另抽查每个世界一条故事的原始报道。共 '+sum(samples,'ordered')+' 个筹划节点，'+sum(samples,'echoes')+' 次回音。',true)
  gate('coverage','有完整三阶段经历的最少人数',min(samples,'persons'),ctx.quick?25:90,'人',
    '按首位行动者去重，跨种子取最小。合计 '+sum(samples,'chains')+' 条完整故事，其中 '+sum(samples,'lost')+' 条未成。')
  gate('genres','完整故事最少题材数',Math.min(...samples.map(s=>s.kinds.length)),4,'种','只数走到第三阶段的不同题材。')
  gate('both','同时出现成功与受挫的世界',samples.filter(s=>s.won&&s.lost).length,n,'个','每个世界都要出现两种收束。')
  gate('variety','跨世界首次经历差异率',total?percent(total-equal,total):0,10,'%',
    '逐对比较同名人物首次办完的事与结果，任一不同计一次。共 '+total+' 对有结局的记录。')
  gate('trait','性格改变实际投入或同行者',percent(responses,100*n),20,'%',
    '保持开局全状态不变，仅切换好强和热心两项倾向。对照实际决策函数，花费或同行者不同才计入。共 '+responses+'/'+(100*n)+' 人次。')
  gate('source','记忆实验失配或无因回音',sum(samples,'broken')+c,0,'处',
    '第 2 日真实接济，330 日后核验旧报与短期记忆已过期，长期条目仍在。对照组只移除该条目，禁止再对它产生回响。',true)
  gate('long','跨年记恩的回响率增量',percent(r-c,trials),50,'个百分点',
    '观察受助者到赠与后第 450 日，须明确引用原事件且给原出资者六文钱。保留组 '+r+'/'+trials+'，移除组 '+c+'/'+trials+'。')
  return {samples,checks}
}
