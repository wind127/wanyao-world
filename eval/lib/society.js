import { digest } from './core.js'

const percent=(a,b)=>b?Math.round(a*10000/b)/100:0
const inverse={family:'family',mentor:'student',student:'mentor',circle:'circle'}
const axes=['fear','duty','ambition','resolve']
const sum=(rows,k)=>rows.reduce((a,b)=>a+b[k],0)
const identity=d=>[d.kind,d.method,d.cost,d.companion].join('/')
const source=(log,r)=>log.get(r.eventId)
const actor=(e,id)=>e.actors.includes(id)||[e.recipient,e.deal?.lender,e.deal?.counterparty].includes(id)

// Look at both directions of each named relationship. Count each undirected
// edge once, including a teacher and learner who give it different names.
export function network(w,log){
  const index=new Map(w.people.map(p=>[p.id,p]))
  const graph={day:w.day,family:0,mentor:0,circle:0,cross:0,linked:0,largest:0,components:0,bad:0}
  const seen=new Set()
  for(const p of w.people){
    const neighbors=new Set()
    if(p.network.length)graph.linked++
    for(const edge of p.network){
      const q=index.get(edge.id)
      const mirror=q?.network.find(r=>r.id===p.id)
      if(!q||q===p||neighbors.has(q.id)||!inverse[edge.kind]||mirror?.kind!==inverse[edge.kind]||
        mirror?.eventId!==edge.eventId||mirror?.day!==edge.day||
        (edge.kind==='mentor'&&q.age<p.age+8)||(edge.kind!=='circle'&&p.partner===q.id))graph.bad++
      if(!q)continue
      if(edge.day){
        const e=source(log,edge)
        if(!e||edge.day!==e.day||!actor(e,p.id)||!actor(e,q.id))graph.bad++
      }
      neighbors.add(q.id)
      if(p.id<q.id){
        graph[edge.kind==='student'?'mentor':edge.kind]++
        if(q.faction!==p.faction)graph.cross++
      }
    }
    if(!seen.has(p.id)){
      const stack=[p]
      let n=0
      while(stack.length){
        const q=stack.pop()
        if(!q||seen.has(q.id))continue
        seen.add(q.id)
        n++
        for(const r of q.network)stack.push(index.get(r.id))
      }
      graph.largest=Math.max(graph.largest,n)
      graph.components++
    }
  }
  return graph
}

function observe({engine,intent,days},seed){
  const w=engine.createWorld(seed),log=new Map(),changed=new Set()
  const sample={seed,trials:0,mind:0,choices:0,links:0,rumors:0,errors:0,graphs:[],effects:0,untraced:0}
  const initial=w.people.map(p=>({...p.mind}))
  for(let day=1;day<=days;day++){
    const events=day===1?w.events:engine.advance(w)
    for(const e of events){
      log.set(e.id,e)
      const r=e.arc?.influence
      if(r){
        sample.effects++
        if(r.day&&(!source(log,r)||source(log,r).day!==r.day||r.day>=day))sample.untraced++
      }
    }
    if(day!==1&&day%15!==0)continue
    const graph=network(w,log)
    if(day===1||day%360===0||day===days)sample.graphs.push(graph)
    sample.errors+=graph.bad
    const before=[w.rng,w.serial]
    for(const [i,p] of w.people.entries()){
      for(const key of axes){
        if(!Number.isInteger(p.mind[key])||p.mind[key]<0||p.mind[key]>100)sample.errors++
        if(p.mind[key]!==initial[i][key])changed.add(p.id)
      }
      for(const t of [...p.turns,...p.ripples]){
        const e=source(log,t)
        if(!e||e.day!==t.day||e.title!==t.title||!t.reason||
          (t.via ? (t.via===p.id||t.target===p.id||t.via===t.target||!actor(e,t.via)||!actor(e,t.target)||!t.delta) :
            (!axes.includes(t.key)||!actor(e,p.id)||t.before===t.after)))sample.errors++
      }
      if(day===1)continue
      const real=intent.decidePlan(w,p)
      if(real.stage===3)continue
      sample.trials++
      const plain=intent.decidePlan(w,p,{mind:false})
      if(identity(real)!==identity(plain)){
        sample.mind++
        sample.example??={day,person:p.name,actual:real,initial:plain}
      }
      const alone=intent.decidePlan(w,p,{network:false})
      const quiet=intent.decidePlan(w,p,{rumors:false})
      if(real.companion||alone.companion||quiet.companion)sample.choices++
      if(real.companion!==alone.companion)sample.links++
      if(real.companion!==quiet.companion)sample.rumors++
    }
    if(w.rng!==before[0]||w.serial!==before[1])sample.errors++
  }
  sample.changed=changed.size
  return sample
}

export async function society(ctx){
  const samples=ctx.seeds.map(seed=>observe(ctx,seed)),checks=[]
  const metric=(key,label,value,limit,unit,note,hard=false)=>checks.push({id:'society.'+key,label,value,limit,unit,note,
    op:hard?'==':'>=',severity:hard?'hard':'quality'})
  metric('truth','关系、心境或来源失真',sum(samples,'errors')+sum(samples,'untraced'),0,'处',
    '每半月查逆向关系、亲属边界、心境范围、消息原文与当事人。所有筹划若引用过往事件，都须能按编号和日期找回。',true)
  metric('living','心境变化最少人数',Math.min(...samples.map(s=>s.changed)),ctx.quick?50:90,'人',
    '将每半月四项心境与开局对照，至少有一项发生过变化即计入。')
  metric('mind','经历改变决策',percent(sum(samples,'mind'),sum(samples,'trials')),5,'%',
    '只将四项心境恢复为先天值，核对筹划种类、做法、花费、同伴。每半月询问一次，排除已到收尾阶段的选择。共 '+sum(samples,'trials')+' 人次。')
  metric('network','关系网改变同行者',percent(sum(samples,'links'),sum(samples,'choices')),1,'%',
    '每半月同一快照中关闭人脉与转述加成，保留直接交情。以任一组会选择同伴的 '+sum(samples,'choices')+' 人次为分母。')
  metric('rumor','转述单独改变同行者',sum(samples,'rumors'),1,'人次',
    '保留先天和后天心境、直接关系与普通交情，只关掉转述对同行者的加成。计不同人选，不比较措辞。')
  return {samples,checks}
}

// Only one order separates A and B. A separately executed, untreated twin
// checks deterministic replay, including the entire event window, each year.
function experiment({engine,commerce,quick},seed){
  const a=engine.createWorld(seed),b=engine.createWorld(seed),twin=engine.createWorld(seed)
  const option=engine.choices(a,'pei').find(c=>c.id.startsWith('biz-buy-'))
  const sample={seed,action:option?.id,years:[],bad:0}
  if(!option){sample.bad++;return sample}
  const days=quick?120:3600
  for(let day=2;day<=days;day++){
    const out=engine.advance(a,day===2?{personId:'pei',id:option.id}:null)
    engine.advance(b)
    engine.advance(twin)
    if(day===2){
      const e=out.find(e=>e.player)
      if(!e||e.deal?.type!=='buy'||!a.market.assets.some(v=>v.id===e.deal.asset&&v.owner==='pei'))sample.bad++
      sample.first=e?.text
    }
    if(day%360===0||day===days){
      if(digest(b)!==digest(twin))sample.bad++
      const gap=k=>a.people.filter((p,i)=>p[k]!==b.people[i][k]).length
      const apart=fn=>a.people.filter((p,i)=>fn(p)!==fn(b.people[i])).length
      const net=w=>commerce.bookValue(w,w.people[0])
      sample.years.push({day,wealth:[net(a),net(b)],place:gap('place'),coins:gap('coins'),
        plan:apart(p=>p.plan.label),relations:apart(p=>JSON.stringify(Object.entries(p.relations).sort())),
        ownership:a.market.assets.filter((v,i)=>b.market.assets[i].owner!==v.owner).length})
    }
  }
  return sample
}

export async function branch(ctx){
  const samples=ctx.seeds.map(seed=>experiment(ctx,seed))
  const period=ctx.quick?'120 日':'十年'
  const checks=[
    {id:'branch.control',label:period+'实验起点或空白对照异常',value:sum(samples,'bad'),op:'==',limit:0,unit:'处',severity:'hard',
      note:'甲卷第 2 日买产，乙卷与对照卷一直旁观。查契据并每年核对后两卷完整世界摘要。'},
    {id:'branch.trace',label:period+'后仍有差异的世界',value:samples.filter(s=>s.years.at(-1)?.coins>0).length,
      op:'>=',limit:1,unit:'个',severity:'quality',note:'只改变裴野第一笔交易。记录两卷同期同名居民的现钱、筹划、交情和地点差异。不据此推断每件事的直接原因。'}
  ]
  return {checks,samples}
}
