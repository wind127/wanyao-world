// A second, isolated timing pass after the release run. Keep both readings.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { ROOT, BASE, baseline, load, plans, fingerprint, judge, evaluatorHash } from './lib/core.js'
import { evaluate } from './lib/performance.js'

const record=process.argv[2]==='--record'
const dir=join(ROOT,'eval','reports')
const output=record?dir:join(ROOT,'.test-output')
await mkdir(output,{recursive:true})
const rows={}
const evaluator=await evaluatorHash()
for(const [name,root] of [['baseline',await baseline()],['current',ROOT]]){
  const build=await fingerprint(root)
  if(record){
    const reference=JSON.parse(await readFile(join(dir,name+'.json'),'utf8'))
    if(build.html!==reference.build.html||build.code!==reference.build.code||evaluator!==reference.evaluator)
      throw Error('复测对象与正式记录不一致，请先核对版本')
  }
  const {session}=await load(root)
  const {checks,samples}=await evaluate({root,session,seeds:plans.full.seeds,quick:false})
  rows[name]={build,checks:judge(checks),samples}
  console.log(build.version,checks.map(c=>c.id+' '+c.value+' '+c.unit).join(' · '))
}
const data={node:process.version,platform:process.platform,base:BASE,evaluator,...rows}
await writeFile(join(output,'timing.json'),JSON.stringify(data,null,2)+'\n')
