import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser = await chromium.launch({channel:process.env.CHANNEL || (process.platform==='win32'?'msedge':undefined)})
try{
  await mkdir('.test-output',{recursive:true})
  const page=await browser.newPage({offline:true})
  const issues=[]
  page.on('pageerror',e=>issues.push(e.message))
  await page.goto(new URL('../index.html',import.meta.url).href)
  for(const [width,height] of [[1440,900],[390,844],[1280,720],[900,900],[1024,800],[375,667],[320,568],[820,768],[1366,610],[1800,740],[768,1024],[1920,1080]]){
    await page.setViewportSize({width,height})
    await page.locator('#scene').waitFor()
    await page.screenshot({path:'.test-output/'+width+'.png',animations:'disabled'})
    const bad = await page.evaluate(()=>{
      const bbox = elem=>elem.getBoundingClientRect()
      const fixed=[...document.querySelectorAll('.calendar,.zoom,.avatar-dock,.bell')].map(bbox)
      const pins=[...document.querySelectorAll('.mark span')]
      const clipped = pins.filter(pin=>{
        const b=bbox(pin),r=bbox(document.querySelector('#map'))
        return b.left<r.left || b.right>r.right || b.top<r.top || b.bottom>r.bottom ||
          fixed.some(c=>b.left<c.right && b.right>c.left && b.top<c.bottom && b.bottom>c.top)
      }).map(el=>el.innerText)
      const nav=[...document.querySelectorAll('#nav nav button, #nav .tools button')].map(bbox)
      if(nav.some((b,i)=>b.width && (b.left<0||b.right>innerWidth||nav.slice(0,i).some(a=>
        a.width && b.left<a.right-.5&&b.right>a.left+.5&&b.top<a.bottom-.5&&b.bottom>a.top+.5))))clipped.push('navigation')
      if(document.documentElement.scrollWidth>innerWidth)clipped.push('horizontal overflow')
      return clipped
    })
    if(bad.length)issues.push([width,height,bad])
  }
  assert.deepEqual(issues,[])
  console.log('12 layouts OK')
} finally {await browser.close()}
