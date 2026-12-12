import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { BASE, ROOT, count, comparable, judge, evaluatorHash, fingerprint, plans } from './lib/core.js'
import { page as render } from './report.js'
import { blindPage } from './blind.js'
import { surveySeeds } from './lib/sweep.js'

const folder=join(ROOT,'eval','reports')
const read=async name=>JSON.parse(await readFile(join(folder,name+'.json'),'utf8'))
const [base,current,extra]=await Promise.all(['baseline','current','holdout'].map(read))
const build=await fingerprint(ROOT)
const evaluator=await evaluatorHash()
assert.equal(base.release,BASE)
assert.deepEqual(current.build,build,'游戏或页面已更新，需复评')
assert.deepEqual(extra.build,build)
comparable(base,current)
// Recalculate the new metrics from the per-world records, independently
// of the pass flags, so a stale table cannot validate itself.
function checkEconomy(data) {
  const {market,society,branch,endurance}=data.samples
  const verify=(id,value)=>assert.equal(data.checks.find(m=>m.id===id)?.value,value,'原始样本与 '+id+' 不一致')
  const total=(rows,key)=>rows.reduce((n,s)=>n+s[key],0)
  const rate=(num,den)=>Math.round(10000*total(society,num)/total(society,den))/100
  const least=(...keys)=>Math.min(...market.flatMap(s=>keys.map(k=>s.stats[k])))
  verify('market.books',total(market,'bad'))
  verify('market.cash',market.flatMap(r=>r.stress.errors).length)
  verify('market.shock',market.filter(r=>r.stress.failed).length)
  verify('market.activity',least('production','jobs','sales'))
  verify('market.credit',least('loans','repaid'))
  verify('market.mobility',Math.min(...market.map(r=>r.moved)))
  const defaults=market.reduce((a,r)=>a+r.stats.defaults,0)
  verify('market.defaultRate',Math.round(10000*defaults/market.reduce((a,r)=>a+r.stats.loans-r.outstanding,0))/100)
  verify('society.truth',total(society,'errors')+total(society,'untraced'))
  verify('society.living',Math.min(...society.map(r=>r.changed)))
  verify('society.mind',rate('mind','trials'))
  verify('society.network',rate('links','choices'))
  verify('society.rumor',total(society,'rumors'))
  verify('branch.control',total(branch,'bad'))
  verify('branch.trace',branch.filter(s=>s.years.at(-1).coins>0).length)
  if(endurance){
    verify('endurance.balances',endurance.filter(s=>s.errors.length).length)
    verify('endurance.trade',endurance.filter(s=>s.sales>0&&s.jobs>0&&s.production>0).length)
  }
}
for(const data of [base,current,extra]){
  const plan = data===extra ? 'holdout' : 'full'
  assert.equal(data.profile, plan)
  assert.deepEqual(data.plan,plans[plan])
  assert.equal(data.evaluator,evaluator,'评测脚本与原报告不一致')
  const full=plan==='full', latest=data!==base
  assert.equal(data.schema,3)
  assert.equal(data.gates.total,latest?(full?69:51):50,'意外的发布门槛数')
  assert.equal(data.gates.watches,(full?6:2)+Number(latest),'观察项缺漏')
  const sizes={world:13,story:9,save:6,ui:full?8:0,perf:full?4:0,life:8,fork:4,play:full?4:0,
    market:latest?7:0,society:latest?5:0,branch:latest?2:0,lab:latest&&full?4:0,endurance:latest&&full?2:0}
  for(const [area,size] of Object.entries(sizes)){
    assert.equal(data.checks.filter(m=>m.id.startsWith(area+'.')).length,size,area+' 指标数不符')
  }
  const result=judge(data.checks)
  assert.deepEqual(result,data.checks)
  assert.deepEqual(count(result),data.gates)
  for(const name of ['world','story','life',...(latest?['market','society','branch']:[])]) {
    assert.deepEqual(data.samples[name].slice(0,data.plan.seeds.length).map(s=>s.seed),data.plan.seeds)
  }
  assert.equal(data.samples.save.find(s=>s.id==='save.legacy').total,12)
  assert.deepEqual(Object.keys(data.samples).sort(),Object.keys(sizes).filter(k=>sizes[k]).sort())
  if(latest){
    checkEconomy(data)
    for(const row of data.samples.market){
      assert.equal(row.stats.loans,row.stats.repaid+row.stats.defaults+row.outstanding)
      assert.equal(row.stress.orders.length,9)
      assert.equal(row.snapshots.length,4)
    }
    for(const row of data.samples.society){
      assert.ok(row.trials>0 && row.choices>0)
      assert.equal(row.graphs.length,4)
      assert.ok(row.graphs.every(g=>g.family&&g.mentor&&g.circle&&g.cross))
    }
    for(const row of data.samples.branch){
      assert.deepEqual(row.years.map(e=>e.day),Array.from({length:10},(_,i)=>(i+1)*360))
    }
    if(full)assert.deepEqual(data.samples.endurance.map(r=>r.year),Array.from({length:100},(_,i)=>i+1))
  }
  for(const s of data.samples.life){
    assert.equal(s.cases.length,3)
    assert.equal(s.chains,s.lost+s.won)
    assert.equal(s.example.scenes.length,3)
    assert.equal(s.known,s.cases.filter(c=>c.real?.valid).length)
    assert.deepEqual(data.samples.fork.filter(f=>f.seed===s.seed).map(f=>f.days),[30,90,360])
  }
  assert.equal(data.samples.world.length,data.plan.seeds.length)
  for(const s of data.samples.world) {
    assert.equal(s.days,data.plan.days)
    assert.equal(s.wealth.at(-1).day,s.days)
    assert.equal(s.aidTrials,6)
    assert.equal(s.dikeTrials,8)
    assert.equal(s.disasters.length,8)
    assert.ok(s.disasters.every((e,i)=>e.delta===e.repair-e.work && (e.water>77||e.water<24) &&
      (i===0||e.day-s.disasters[i-1].day>=14)))
    assert.equal(s.disasters.reduce((a,e)=>a+e.delta,0),s.extraFood)
  }
}
assert.deepEqual(current.sweep.rows.map(s=>s.seed),surveySeeds())
assert.equal(current.sweep.days,360)
assert.ok(current.sweep.rows.every(s=>s.residents<=100&&s.loans>=s.defaults&&s.defaults>=s.bankruptcies))
assert.equal(new Set([...surveySeeds(),...plans.full.seeds,...plans.holdout.seeds]).size,1012)
for (const [k,v] of Object.entries(current.sweep.stats)) {
  const a=current.sweep.rows.map(s=>s[k]).sort((a,b)=>a-b)
  assert.deepEqual(v,{min:a[0],median:(a[499]+a[500])/2,p90:a[899],max:a[999]})
}
const html=await readFile(join(folder,'index.html'),'utf8')
assert.equal(await readFile(join(folder,'blind.html'),'utf8')===blindPage(base,current),true,'盲读材料与样本不一致')
const clean=s=>s.replace(/url\('data:image\/webp;base64,[^']+'\)/,'url(art)')
// PNG -> WebP encoders on other platforms may use different SIMD paths.
assert.equal(clean(html)===clean(await render({base,current,extra})),true,'报告展示内容与原始 JSON 不匹配')

const browser = await chromium.launch({channel:process.env.CHANNEL || (process.platform==='win32'?'msedge':undefined)})
const errors=[]
await mkdir(join(ROOT,'.test-output'),{recursive:true})
try {
  for(const [width,height] of [[1366,880],[390,844]]) {
    const tab=await browser.newPage({offline:true,viewport:{width,height}})
    tab.setDefaultTimeout(12000)
    tab.on('pageerror',e=>errors.push(e.message))
    tab.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
    await tab.goto(pathToFileURL(join(folder,'index.html')).href)
    const find=s=>tab.locator(s)
    const rows=()=>find('tr.row').count()
    assert.equal(await rows(),current.checks.length)
    assert.equal(await find('#facts article').count(),3)
    assert.equal(await find('.chain b').count(),3)
    assert.equal(await find('#sweep tr').count(),14)
    assert.equal(await find('#decade tbody tr').count(),10)
    assert.ok((await find('#economy').innerText()).includes(String(current.samples.market[0].stats.jobs)))
    assert.equal(await find('.compare-detail').count(),2)
    assert.equal(await find('tr.row td:nth-child(5)').count(),current.checks.length)
    await tab.screenshot({path:join(ROOT,'.test-output','report-'+width+'.png')})
    await find('#reading').scrollIntoViewIfNeeded()
    await tab.screenshot({path:join(ROOT,'.test-output','reading-'+width+'.png')})
    await find('#filter').selectOption('fix')
    const corrected=current.checks.filter(m=>base.checks.find(b=>b.id===m.id)?.pass===false && m.pass && m.severity!=='watch')
    assert.equal(await rows(),corrected.length)
    await find('#filter').selectOption('all')
    await find('#area').selectOption('save')
    await find('#expand').click()
    assert.equal(await find('.notes:visible').count(),await rows())
    await find('#profile').selectOption('holdout')
    assert.equal(await rows(),extra.checks.length)
    assert.equal(await find('#sweep').isVisible(),false)
    assert.equal(await find('#reading').isVisible(),true)
    await find('#seed').selectOption(String(extra.plan.seeds.at(-1)))
    assert.ok((await find('#samplebody').innerText()).includes(String(extra.plan.seeds.at(-1))))
    assert.ok((await find('#comparison').innerText()).includes(extra.samples.life.at(-1).example.scenes[0].text))
    await find('#proof summary').click()
    assert.ok(await find('#raw').isVisible())
    assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await tab.close()
  }
} finally {await browser.close()}
assert.deepEqual(errors,[])
console.log('评测指纹、原始记录与独立 HTML 一致，两种视口的筛选、展开、切组与抽样通过。')
assert.deepEqual([...current.gates.failed,...extra.gates.failed],[],'本次仍有未过门槛')
