import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { BASE, ROOT, count, comparable, judge, evaluatorHash, digest, sha, plans } from './lib/core.js'
import { page as render } from './report.js'

const folder=join(ROOT,'eval','reports')
const read=async name=>JSON.parse(await readFile(join(folder,name+'.json'),'utf8'))
const [base,current,extra]=await Promise.all(['baseline','current','holdout'].map(read))
// These reports describe the archived 1.1 release, never this extension.
// Hash the release bytes without checking out the old game over local work.
const release='880d7599705a767a65abf09dbd1495bc3d6238a6'
const git=(...args)=>execFileSync('git',args,{cwd:ROOT,maxBuffer:8*1024*1024,windowsHide:true})
const readRelease=path=>git('show',release+':'+path)
const paths=git('ls-tree','--name-only',release+':src').toString().trim().split('\n').sort()
const build={version:JSON.parse(readRelease('package.json')).version,
  code:digest(paths.map(path=>[path,sha(readRelease('src/'+path))])),
  html:sha(readRelease('index.html'))}
const evaluator=await evaluatorHash()
assert.equal(base.release,BASE)
assert.deepEqual(current.build,build,'游戏或页面已更新，需复评')
assert.deepEqual(extra.build,build)
comparable(base,current)
for(const data of [base,current,extra]){
  const plan = data===extra ? 'holdout' : 'full'
  assert.equal(data.profile, plan)
  assert.deepEqual(data.plan,plans[plan])
  assert.equal(data.evaluator,evaluator,'评测脚本与原报告不一致')
  const full=plan==='full'
  assert.equal(data.gates.total,full?34:26,'意外的发布门槛数')
  assert.equal(data.gates.watches,full?6:2,'观察项缺漏')
  const sizes={world:13,story:9,save:6,ui:full?8:0,perf:full?4:0}
  for(const [area,size] of Object.entries(sizes)){
    assert.equal(data.checks.filter(m=>m.id.startsWith(area+'.')).length,size,area+' 指标数不符')
  }
  const result=judge(data.checks)
  assert.deepEqual(result,data.checks)
  assert.deepEqual(count(result),data.gates)
  for(const name of ['world','story']) {
    assert.deepEqual(data.samples[name].slice(0,data.plan.seeds.length).map(s=>s.seed),data.plan.seeds)
  }
  assert.deepEqual(Object.keys(data.samples),plan==='holdout'?['world','story','save']:['world','story','save','ui','perf'])
  assert.equal(data.samples.world.length,data.plan.seeds.length)
  for(const s of data.samples.world) {
    assert.equal(s.days,data.plan.days)
    assert.equal(s.wealth.at(-1).day,s.days)
    assert.equal(s.aidTrials,6)
    assert.equal(s.dikeTrials,8)
  }
}
const facts=r=>r.samples.save.find(s=>s.id==='example').pages.map(({day,fact})=>[day,fact])
assert.deepEqual(facts(current),facts(base),'试读对照使用了不同的事件')
const html=await readFile(join(folder,'index.html'),'utf8')
const clean=s=>s.replace(/url\('data:image\/webp;base64,[^']+'\)/,'url(art)')
// PNG -> WebP encoders on other platforms may use different SIMD paths.
assert.equal(clean(html)===clean(await render({base,current,extra})),true,'报告展示内容与原始 JSON 不匹配')

const browser = await chromium.launch({channel:process.env.CHANNEL || (process.platform==='win32'?'msedge':undefined)})
const errors=[]
await mkdir(join(ROOT,'.test-output'),{recursive:true})
try {
  for(const [width,height] of [[1366,880],[390,844]]) {
    const tab=await browser.newPage({offline:true,viewport:{width,height}})
    tab.setDefaultTimeout(4000)
    tab.on('pageerror',e=>errors.push(e.message))
    tab.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
    await tab.goto(pathToFileURL(join(folder,'index.html')).href)
    const find=s=>tab.locator(s)
    const rows=()=>find('tr.row').count()
    assert.equal(await rows(),current.checks.length)
    assert.equal(await find('#facts article').count(),3)
    assert.equal(await find('.prose .source').count(),4)
    await tab.screenshot({path:join(ROOT,'.test-output','report-'+width+'.png')})
    await find('#filter').selectOption('fix')
    const corrected=current.checks.filter((m,i)=>!base.checks[i].pass && m.pass && m.severity!=='watch')
    assert.equal(await rows(),corrected.length)
    await find('#filter').selectOption('all')
    await find('#area').selectOption('save')
    await find('#expand').click()
    assert.equal(await find('.notes:visible').count(),await rows())
    await find('#profile').selectOption('holdout')
    assert.equal(await rows(),extra.checks.length)
    assert.equal(await find('#reading').isVisible(),false)
    await find('#seed').selectOption(String(extra.plan.seeds.at(-1)))
    assert.ok((await find('#samplebody').innerText()).includes(String(extra.plan.seeds.at(-1))))
    await find('#proof summary').click()
    assert.ok(await find('#raw').isVisible())
    assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await tab.close()
  }
} finally {await browser.close()}
assert.deepEqual(errors,[])
console.log('评测指纹、原始记录与独立 HTML 一致，两种视口的筛选、展开、切组与抽样通过。')
assert.deepEqual([...current.gates.failed,...extra.gates.failed],[],'本次仍有未过门槛')
