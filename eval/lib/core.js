import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'

export const ROOT = fileURLToPath(new URL('../../', import.meta.url))
export const LEGACY_BASE = '37266bdbfc7f5fdff37d408d58bc73aded4fca8e'
export const V11 = '880d7599705a767a65abf09dbd1495bc3d6238a6'
export const BASE = '92f376c707458a338cf5a86596a86b1b44957add'
export const plans = {
  full: { days:1080, seeds:[7321,0,42,20261212,8675309,4294967295,137,914003] },
  quick: { days:120, seeds:[7321,0] },
  holdout: { days:1080, seeds:[198451,6925961,249181679,3107497223] }
}
export const level = { hard:'硬性约束', quality:'质量目标', watch:'观察项' }
export const names = {market:'经营与信用', society:'心境与关系网', branch:'长期分化', endurance:'百年压力测试', lab:'实验室试玩',
  life:'人物与因果', fork:'平行推演', play:'命书与分支试玩', world:'山河与人情', story:'日报与话本', save:'存档与回放', ui:'离线交互', perf:'运行成本'}
export const sha = input => createHash('sha256').update(input).digest('hex')
export const digest = o => sha(JSON.stringify(o))

export async function load(root) {
  const files=['engine','story','session','bell','storage']
  files.push('intent','fork')
  if(root===ROOT)files.push('commerce','social')
  const entries=await Promise.all(files.map(async name=>
    [name,await import(pathToFileURL(join(root,'src',name+'.js')).href)]))
  return {root,...Object.fromEntries(entries)}
}

// Materialise exactly the tracked 2.0 code and page. No network and no switch
// of the user's working branch. The fixed commit excludes arbitrary ref input.
export async function baseline() {
  const read=(...args)=>execFileSync('git',args,{cwd:ROOT,maxBuffer:8*1024*1024,windowsHide:true})
  const parent=join(ROOT,'.test-output')
  await mkdir(parent,{recursive:true})
  const folder=await mkdtemp(join(parent,'version-2-'))
  await mkdir(join(folder,'src'))
  const files=read('ls-tree','--name-only','-r',BASE,'--','src','package.json','index.html').toString().trim().split('\n')
  for(const file of files) {
    if(!/^(src\/[a-z]+\.(js|css)|package\.json|index\.html)$/.test(file))throw Error('意外的基线文件 '+file)
    await writeFile(join(folder,file),read('show',BASE+':'+file))
  }
  return folder
}

export async function fingerprint(root) {
  const paths=(await readdir(join(root,'src'))).sort()
  const data=await Promise.all(paths.map(async path=>[path,sha(await readFile(join(root,'src',path)))]))
  const manifest=JSON.parse(await readFile(join(root,'package.json'),'utf8'))
  return {version:manifest.version, code:digest(data), html:sha(await readFile(join(root,'index.html')))}
}

export async function evaluatorHash() {
  const dir=join(ROOT,'eval')
  const files=['run.js','fixtures.json','fixtures-11.json','fixtures-20.json',...(await readdir(join(dir,'lib'))).sort().map(p=>'lib/'+p)]
  return digest(await Promise.all(files.map(async p=>[p,sha(await readFile(join(dir,p)))])))
}

const operations={'==':(x,y)=>x===y,'>=':(x,y)=>x>=y,'<=':(x,y)=>x<=y}
export function judge(checks) {
  if(!Array.isArray(checks)||!checks.length)throw Error('没有可判定的指标')
  const seen=new Set()
  return checks.map(m=>{
    const prefix=m.id?.split('.')[0]
    if(!Object.hasOwn(names,prefix)||seen.has(m.id)||!Object.hasOwn(level,m.severity)||
      !Object.hasOwn(operations,m.op)||!Number.isFinite(m.value)||!Number.isFinite(m.limit)||
      ![m.note,m.label,m.unit].every(x=>typeof x==='string' && x.trim()))
      throw Error('无效或重复指标 '+m.id)
    seen.add(m.id)
    return {...m, pass: operations[m.op](m.value,m.limit)}
  })
}
export function count(checks) {
  const gates=checks.filter(m=>m.severity!=='watch')
  if(!gates.length)throw Error('缺少发布门槛')
  return {total:gates.length,passed:gates.filter(m=>m.pass).length,
    failed:gates.filter(m=>!m.pass).map(m=>m.id),
    watches:checks.filter(m=>m.severity==='watch').length}
}

export function comparable(a,b) {
  const form=run=>[run.evaluator,run.plan,run.checks.filter(m=>!/^(market|society|branch|lab|endurance)\./.test(m.id))
    .map(m=>[m.id,m.op,m.limit,m.unit,m.severity])]
  if(digest(form(a))!==digest(form(b)))throw Error('评测器、指标口径或样本组不同，不能直接比较')
}
