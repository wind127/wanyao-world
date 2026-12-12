// Compare the extension with the archived 1.1 runs on identical seeds and rules.
// Use --collect only after running the full and holdout evaluations locally.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ROOT, plans, fingerprint, evaluatorHash, comparable, judge, count } from './lib/core.js'

const load = async path => JSON.parse(await readFile(join(ROOT,path),'utf8'))
const collect = process.argv[2] === '--collect'
assert.equal(process.argv.length,collect?3:2)
const target = 'eval/homecoming-results.json'
const data = collect ? {} : await load(target)
const build = await fingerprint(ROOT)
const evaluator = await evaluatorHash()
for (const profile of ['full','holdout']) {
  const prior = await load('eval/reports/'+(profile==='full'?'current':'holdout')+'.json')
  if (collect) data[profile] = await load('.test-output/eval/'+profile+'/current.json')
  const run = data[profile]
  assert.equal(run.profile,profile)
  assert.equal(prior.build.version,'1.1.0')
  assert.deepEqual(run.build,build,'页面或源码发生变化，请重新评测')
  assert.equal(run.evaluator,evaluator)
  assert.deepEqual(run.plan,plans[profile])
  comparable(prior,run)
  assert.deepEqual(judge(run.checks),run.checks)
  assert.deepEqual(count(run.checks),run.gates)
  assert.deepEqual(run.gates.failed,[])
  assert.equal(run.gates.total,profile==='full'?34:26)
  for(const area of ['world','story']) {
    assert.deepEqual(run.samples[area].slice(0,run.plan.seeds.length).map(row=>row.seed),run.plan.seeds)
  }
  const deltas=run.checks.filter((m,i)=>m.severity!=='watch'&&m.value!==prior.checks[i].value)
  console.log(profile,run.gates.passed+'/'+run.gates.total,'与 1.1 数值不同的门槛',deltas.map(m=>m.id))
}
if (collect) await writeFile(join(ROOT,target),JSON.stringify(data,null,2)+'\n')
