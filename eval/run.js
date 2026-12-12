import { mkdir, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { createRequire } from 'node:module'
import { BASE, ROOT, plans, baseline, load, fingerprint, evaluatorHash, judge, count, comparable, names } from './lib/core.js'
import { evaluate as world } from './lib/world.js'
import { evaluate as story } from './lib/narrative.js'
import { evaluate as save } from './lib/replay.js'
import { evaluate as perf } from './lib/performance.js'
import { evaluate as life } from './lib/life.js'
import { evaluate as fork } from './lib/forks.js'
import { sweep } from './lib/sweep.js'
import { page } from './report.js'

const require=createRequire(import.meta.url)
const mode=process.argv[2]??'full'
if (!['quick','full','compare','record','holdout'].includes(mode) || process.argv.length>3)
  throw Error('使用 node eval/run.js [quick|full|compare|record|holdout]')
const compare=['compare','record'].includes(mode)
const output=mode==='record' ? join(ROOT,'eval','reports') : join(ROOT,'.test-output','eval',mode)
await mkdir(output,{recursive:true})
const evaluator=await evaluatorHash()
const env={node:process.version,platform:process.platform,arch:process.arch,
  browser:process.env.CHANNEL || (process.platform==='win32'?'msedge':'chromium'),
  playwright:require('playwright/package.json').version}

async function measure(root,profile,release) {
  const plan=plans[profile]
  const build=await fingerprint(root)
  const ctx={...await load(root),...plan,quick:profile==='quick'}
  const report={schema:2,profile,release,build,plan,evaluator,env,checks:[],samples:{}}
  const suites={world,story,save}
  if(release==='current')Object.assign(suites,{life,fork})
  if(profile==='full') suites.ui=(await import('./lib/browser.js')).evaluate
  if(profile==='full' && release==='current') suites.play=(await import('./lib/play.js')).evaluate
  if(profile!=='holdout') suites.perf=perf
  for(const [id,run] of Object.entries(suites)) {
    console.log('▶',release,profile,names[id])
    const {checks,samples}=await run(ctx)
    if (!checks.length || checks.some(m=>!m.id.startsWith(id+'.')) || !Array.isArray(samples) || !samples.length)
      throw Error('缺少有效指标或样本 '+id)
    report.checks.push(...checks)
    report.samples[id]=samples
  }
  report.checks=judge(report.checks)
  report.gates=count(report.checks)
  const expected=(profile==='full'?34:26)+(release==='current'?(profile==='full'?16:12):0)
  if(report.gates.total!==expected) throw Error('发布指标缺失或计数异常，预期 '+expected+' 项')
  if(profile==='full' && release==='current') {
    console.log('▶ 百种子年度巡检')
    report.sweep=sweep(ctx)
  }
  const {passed,total,watches}=report.gates
  console.log('门槛',passed+'/'+total,'观察项',watches)
  for(const m of report.checks.filter(m=>!m.pass))
    console.log(m.severity==='watch'?'观察':'未过',m.id,m.label,m.value,m.unit,'参考',m.op,m.limit)
  const final=await fingerprint(root)
  if(build.code!==final.code || build.html!==final.html || evaluator!==await evaluatorHash())
    throw Error('源码、页面或评测程序在运行期间发生变化，请重新评测')
  return report
}

const base=compare?await measure(await baseline(),'full',BASE):null
const current=await measure(ROOT,compare?'full':mode,'current')
if(base) comparable(base,current)
const extra=compare?await measure(ROOT,'holdout','current'):null
if(extra && (extra.build.code!==current.build.code || extra.build.html!==current.build.html))
  throw Error('留出组与主评测的版本不符')
for(const [name,data] of Object.entries({baseline:base,current,holdout:extra})) {
  if(data) await writeFile(join(output,name+'.json'),JSON.stringify(data,null,2)+'\n')
}
await writeFile(join(output,'index.html'),await page({current,base,extra}))
console.log('查看',relative(ROOT,join(output,'index.html')))
if(current.gates.failed.length || extra?.gates.failed.length) process.exitCode=1
