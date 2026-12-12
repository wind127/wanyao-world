// Regenerate only from the pinned Git object. Do not update these signatures
// using the candidate implementation: they are independent compatibility oracles.
import { ROOT, BASE, baseline, load, digest } from './lib/core.js'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
const {session, engine, bell}=await load(await baseline())
const fixtures=[]
for(const [seed,day] of [[7321,9],[0,95],[4294967295,765],[914003,1080]]) {
  const s=session.start(seed)
  while(s.w.day < day) {
    const w=s.w
    if(!bell.bellScene(w).ending && w.day >= (day===765 ? 717 : 1)){
      session.step(s,'bell',bell.bellScene(w).options.at(seed%2?0:-1).id)
    } else if(w.day%13===0) {
      const p=w.people[(w.day*7)%100]
      const moves=engine.choices(w,p.id)
      session.step(s,p.id,moves[w.day%moves.length].id)
    } else session.step(s)
  }
  const save=JSON.parse(session.pack(s))
  const signature=digest([s.w,s.years,s.bells])
  for(let n=0;n<30;n++) session.step(s)
  fixtures.push({save, signature, nextMonth:digest([s.w,s.years,s.bells])})
}
await writeFile(join(ROOT,'eval','fixtures-20.json'),JSON.stringify({from:BASE,fixtures},null,2)+'\n')
