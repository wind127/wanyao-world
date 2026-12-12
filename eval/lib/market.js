import { digest } from './core.js'

const sum=(rows,key)=>rows.reduce((v,x)=>v+x[key],0)
const okInt=n=>Number.isSafeInteger(n)&&n>=0
const totalCash=w=>sum(w.people,'coins')+sum(w.factions,'coins')
const totalFood=w=>sum(w.places,'food')+sum(w.market.assets,'stock')
const classes=['雇工','小户','东家','大户']
const audit=(name,label,value,note)=>({id:'market.'+name,label,value,op:'==',unit:'处',limit:0,severity:'hard',note})

// Independent reconstruction from deeds and outstanding notes. Production can
// create food. A land harvest is the only permitted net increase within a trade.
export function auditBooks(w,commerce,series) {
  const {assets,loans,stats}=w.market
  const ids=new Set(w.people.map(p=>p.id))
  const types=new Set(w.places.flatMap(l=>['shop','land','boat'].map(k=>l.id+'-'+k)))
  const seen=new Set(),borrowers=new Set(),notes=new Set()
  const errors=[]
  for(const a of assets){
    if(!types.delete(a.place+'-'+a.kind)||!ids.has(a.owner)||!a.id||seen.has(a.id)||
      !okInt(a.stock)||a.stock>12||!okInt(a.price)||!a.price||a.worker&&!ids.has(a.worker))errors.push('产契或库存 '+a.id)
    seen.add(a.id)
  }
  if(types.size || stats.made-stats.retailed!==sum(assets,'stock'))errors.push('产量与存货不符')
  for(const l of loans){
    if(!l.id||notes.has(l.id)||borrowers.has(l.borrower)||!ids.has(l.lender)||!ids.has(l.borrower)||
      l.lender===l.borrower||!okInt(l.principal)||!l.principal||!okInt(l.amount)||l.amount<l.principal||
      !okInt(l.due)||l.due<=w.day)errors.push('借据 '+l.id)
    borrowers.add(l.borrower)
    notes.add(l.id)
  }
  if(!Object.values(stats).every(okInt)||stats.loans!==loans.length+stats.repaid+stats.defaults||
    stats.bankruptcies>stats.defaults||stats.jobs>stats.production||stats.wages!==stats.jobs*5)errors.push('累计流水不符')
  if(series){
    const capital=sum(w.people,'coins')+sum(w.people,'invested')+sum(assets,'price')
    if(series.day!==w.day||series.net!==capital||series.cash!==sum(w.people,'coins')||
      series.net!==w.people.reduce((s,p)=>s+commerce.bookValue(w,p),0)||
      series.food!==sum(w.places,'food')||series.wealth.reduce((a,b)=>a+b,0)!==100||
      classes.some((k,i)=>series.wealth[i]!==w.people.filter(p=>p.social===k).length)||
      digest(series.power)!==digest(w.factions.map(f=>f.power)))errors.push('月末净值或快照失配')
  }
  return errors
}

// Replay an isolated order without the ordinary wages, meals or expenditure
// from the rest of the day. Do not mistake those independent flows for a leak.
function stress({engine,commerce},seed){
  const errors=[],orders=[]
  const record=()=>({})
  const invest=(w,p,kind)=>{
    const cmd=commerce.businessChoices(w,p).find(a=>a.id.split('-')[1]===kind)
    if(!cmd){ errors.push('无可执行的 '+kind); return }
    const cash=totalCash(w),food=totalFood(w)
    const purses=new Map([...w.people,...w.factions].map(p=>[p,p.coins]))
    const crops=w.market.stats.crops
    w.day++
    const {deal}=commerce.businessAction(w,p,cmd.id,record)
    orders.push(kind)
    const payee=(kind==='produce'?w.factions:w.people).find(a=>a.id===deal.payee)
    const payer=(kind==='retail'?w.factions:w.people).find(a=>a.id===deal.payer)
    const wages=['hire','job'].includes(kind)
    if(!payee||!payer||payee.coins-purses.get(payee)!==deal.amount||
       purses.get(payer)-payer.coins!==deal.amount+(wages?deal.bill:0)||
       totalCash(w)!==cash||totalFood(w)!==food+w.market.stats.crops-crops||
       (['buy','sell'].includes(kind)&&w.market.assets.find(a=>a.id===deal.asset)?.owner!==deal.payer))errors.push('收支不符 '+kind)
  }
  for(const route of [['buy'],['sell'],['job'],['hire','retail'],['produce'],['borrow','repay']]){
    const w=engine.createWorld(seed)
    for(const kind of route)invest(w,w.people[0],kind)
  }
  const w=engine.createWorld(seed)
  const p=w.people.find(p=>!w.market.assets.some(a=>a.owner===p.id)&&commerce.businessChoices(w,p).some(o=>o.id==='biz-borrow'))
  invest(w,p,'borrow')
  const note=w.market.loans[0]
  // External shock in the intervention only. Take the comparison *after* it.
  p.coins=2
  w.day=note.due
  const cash=totalCash(w),creditor=w.people.find(a=>a.id===note.lender),prior=creditor.coins
  commerce.tradeDay(w,record,0)
  const barred=commerce.businessChoices(w,p).some(a=>a.id==='biz-borrow')
  const failed=w.market.loans.length!==0||w.market.stats.bankruptcies!==1||w.market.stats.losses!==note.amount-2||
    totalCash(w)!==cash||creditor.coins-prior!==2||p.coins!==0||!p.insolventUntil||barred
  return {errors,orders,failed,loss:w.market.stats.losses}
}

export async function market(ctx){
  const {seeds,days,session,commerce}=ctx
  const samples=seeds.map(seed=>{
    const g=session.start(seed),w=g.w
    const initial=w.people.map(p=>p.social),moved=new Set(),errors=[]
    const snapshots=[]
    let bad=0,meals=0,assistance=0
    for(let d=1;d<=days;d++){
      if(d>1)session.step(g)
      const entry=d===1||d%30===0
      const issues=auditBooks(w,commerce,entry?g.series.at(-1):null)
      if(entry && g.series.length!==1+Math.floor(d/30))issues.push('缺失月度记录')
      if(issues.length&&errors.length<4)errors.push({day:d,issues})
      bad+=issues.length
      for(const [i,p] of w.people.entries()){
        if(p.social!==initial[i])moved.add(p.id)
        if(p.relief?.day===d){
          meals++
          assistance+=p.relief.aid
          if(!okInt(p.relief.self)||!okInt(p.relief.aid)||p.relief.self+p.relief.aid!==p.relief.price)bad++
        }
      }
      if(d===1||d%360===0||d===days)snapshots.push(g.series.at(-1))
    }
    return {seed,bad,errors,stats:w.market.stats,outstanding:w.market.loans.length,
      moved:moved.size,meals,assistance,snapshots,stress:stress(ctx,seed)}
  })
  const quality=(id,label,value,limit,unit,note)=>({id:'market.'+id,label,value,limit,unit,note,op:'>=',severity:'quality'})
  const breadth=keys=>Math.min(...samples.flatMap(s=>keys.map(k=>s.stats[k])))
  const checks=[
    audit('books','产契、借据或快照失配',sum(samples,'bad'),'每天查产权、产销库存、工钱、借据与到期处置。每月独立加总净资产、阶层、声势与存粮。'),
    audit('cash','单笔收支不平',samples.reduce((v,s)=>v+s.stress.errors.length,0),'隔离买卖、做工、雇佣、生产、入仓、借款和清偿，核对双方、六方公账与粮物。'),
    audit('shock','资不抵债处置异常',samples.filter(s=>s.stress.failed).length,'另开副本，让无产者到期仅余两文，当日不分配见闻名额。核对债权人收入、损失记账和破产禁借。'),
    quality('activity','三项经营最小发生数',breadth(['production','jobs','sales']),ctx.quick?1:10,'次','统计各世界自主生产、雇工、产权买卖次数，取所有世界三项中的最小值。'),
    quality('credit','放贷与正常清偿最小发生数',breadth(['loans','repaid']),1,'次','无干预轨迹内，所有世界须有借有还。拍卖清偿列入违约。'),
    quality('mobility','身份改变最少人数',Math.min(...samples.map(s=>s.moved)),ctx.quick?3:10,'人','至少一次日终阶层与开局不同的人数，重复变动只计一人。')
  ]
  const defaults=samples.reduce((a,s)=>a+s.stats.defaults,0)
  const settled=defaults+samples.reduce((a,s)=>a+s.stats.repaid,0)
  checks.push({id:'market.defaultRate',label:'到期及提前结清借据的违约占比',value:Math.round(10000*defaults/Math.max(1,settled))/100,
    op:'<=',limit:25,unit:'%',severity:'watch',note:'以已结算的 '+settled+' 笔为分母，违约 '+defaults+' 笔，包含拍卖后还清的借据。另记录紧急合付 '+sum(samples,'meals')+' 餐。'})
  return {samples,checks}
}

export async function endurance({session,commerce}){
  const g=session.start(7321),w=g.w
  const samples=[]
  let prior={sales:0,jobs:0,production:0}
  while(w.day<session.LIMIT){
    session.step(g)
    if(w.day%360!==0)continue
    const stats=w.market.stats
    const row={year:w.day/360,day:w.day,errors:auditBooks(w,commerce,g.series.at(-1)),net:g.series.at(-1).net,
      outstanding:w.market.loans.length,defaults:stats.defaults}
    for(const key of ['sales','jobs','production'])row[key]=stats[key]-prior[key]
    samples.push(row)
    prior={...stats}
  }
  const checks=[
    {id:'endurance.balances',label:'百年年末账簿失配',value:samples.filter(s=>s.errors.length).length,
      severity:'hard',limit:0,op:'==',unit:'年',note:'种子 7321，连续旁观 36,000 日。每年末独立核对产契、库存、借款、净值、阶层与月度快照。'},
    {id:'endurance.trade',label:'买卖、生产和雇工均活跃',value:samples.filter(s=>s.sales&&s.jobs&&s.production).length,
      severity:'quality',limit:100,op:'==',unit:'年',note:'每年单独计算三种业务的新增次数。累计成交不能掩盖后期停摆。'}
  ]
  return {checks,samples}
}
