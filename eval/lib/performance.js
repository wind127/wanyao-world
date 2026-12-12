import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'

const round=n=>Math.round(100*n)/100
const median=xs=>[...xs].sort((a,b)=>a-b)[Math.floor(xs.length/2)]

export async function evaluate({root,session,seeds,quick}) {
  // Identical seed cycle and workload. CI speed varies, so timings are
  // advisory budgets and never determine the result of a functional gate.
  const span=quick ? 120 : 1080
  const slow=[]
  for(let i=-1;i<(quick?3:5);i++){
    const seed=seeds[Math.max(0,i)%seeds.length]
    const now=performance.now()
    const s=session.start(seed)
    while(s.w.day<span)session.step(s)
    const sim=performance.now()-now
    const text=session.pack(s)
    const start=performance.now()
    const copy=session.restore(text)
    const read=performance.now()-start
    const stamp=performance.now()
    session.history(copy,span-31)
    const old=performance.now()-stamp
    if(i>=0)slow.push({seed,simulation:round(sim),restore:round(read),history:round(old)})
  }
  const size=(await stat(join(root,'index.html'))).size
  const checks=[{id:'perf.size',label:'离线单页体积',value:round(size/1048576),op:'<=',limit:3,unit:'MiB',
    severity:'watch',note:'打包后 index.html 文件共 '+size+' 字节，含图片与样式。'}]
  for(const [key,label,limit] of [['simulation','连续推演',1000],['restore','读档恢复',1000],['history','冷查旧报',300]]){
    checks.push({id:'perf.'+key,label,value:median(slow.map(r=>r[key])),limit,op:'<=',unit:'ms',severity:'watch',
      note:'旁观至第 '+span+' 日，预热一次再取 '+slow.length+' 次中位数。冷查使用倒数第 32 日，无渲染和文件读写。'})
  }
  return {checks,samples:slow}
}
