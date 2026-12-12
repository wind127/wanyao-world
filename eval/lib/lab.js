import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'

// Exercise the portable file in a disposable, offline profile. The trading
// fixture comes from a real first-day button rather than a synthetic save.
export async function lab({root,session}) {
  const checks=[], samples=[], errors=[], layouts=[]
  const output=join(root,'.test-output')
  await mkdir(output,{recursive:true})
  const report=(id,label,note,passed,detail)=>{
    checks.push({id:'lab.'+id,label,value:Number(!!passed),op:'==',limit:1,unit:'项',note,severity:'hard'})
    samples.push({id:'lab.'+id,...detail})
  }
  const browser=await chromium.launch({headless:true,
    channel:process.env.CHANNEL || (process.platform==='win32'?'msedge':undefined)})
  let overview=false, network=false, business=false, asset, selected, date, samplesPerLine, receipt, choice
  try {
    const page=await browser.newPage({offline:true,locale:'zh-CN',reducedMotion:'reduce',viewport:{width:1366,height:840}})
    page.setDefaultTimeout(15000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text().split('\n')[0])})
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('存在网络请求')})
    const first=selector=>page.locator(selector).first()
    const click=async cmd=>{
      const scope=await first('dialog').isVisible()?'dialog ':''
      await first(scope+'[data-do="'+cmd+'"]').click()
    }
    const close=()=>page.keyboard.press('Escape')
    const atHome=()=>first('#clock').innerText()
    async function inspect(panel) {
      await first('.lab[data-lab="'+panel+'"]').waitFor()
      for (const [width,height] of [[1366,840],[390,844],[320,568]]) {
        await page.setViewportSize({width,height})
        const over=await page.evaluate(async()=>{
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
          const blocks=[document.documentElement,...document.querySelectorAll('dialog,.inside,.lab,.lab-tabs,.lab-web,.lab-split,.lab-houses')]
          return Math.max(...blocks.map(el=>el.scrollWidth-el.clientWidth))
        })
        layouts.push({panel,width,over})
        await page.screenshot({path:join(output,'lab-'+panel+'-'+width+'.png'),animations:'disabled'})
      }
    }
    await page.goto(pathToFileURL(join(root,'index.html')).href)
    await click('play:pei')
    const buy=first('dialog [data-do^="choice:biz-buy-"]')
    choice=(await buy.getAttribute('data-do')).slice('choice:'.length)
    asset=choice.slice('biz-buy-'.length)
    const expected=session.start()
    session.step(expected,'pei',choice)
    const owned=expected.w.market.assets.find(a=>a.id===asset)
    await buy.click()
    receipt=await first('.headline').innerText()
    await click('lab:pei:estate')
    await inspect('estate')
    const record=await first('.lab-assets [data-asset="'+asset+'"]').innerText()
    const onBook=owned.owner==='pei' && record.includes(owned.name) && record.includes(owned.price+' 文')
    await click('fork:pei')
    await first('#fork-day').selectOption('1')
    await first('#fork-left').selectOption(choice)
    await click('forkdo:run')
    await first('.fork-pick').waitFor()
    const replayed=(await first('.fork-stories').innerText()).includes(receipt)
    await close()
    await page.reload()
    const untouched=/第 2 日/.test(await atHome())
    await click('lab')
    await click('lab:pei:estate')
    business=onBook && replayed && untouched && await first('.lab-assets [data-asset="'+asset+'"]').isVisible()
    await close()

    await click('year')
    await click('skip:90')
    await close()
    await click('lab')
    await inspect('overview')
    const bars=await page.locator('.lab-skyline rect').count()
    const event=first('.lab-story')
    const title=await event.locator('b').innerText()
    date=Number((await event.getAttribute('data-do')).split(':')[1])
    await event.click()
    const source=Number(await first('#page-day').inputValue())===date && (await first('.inside').innerText()).includes(title)
    await click('back')
    await click('lab:pei:power')
    await inspect('power')
    const lines=await page.locator('.lab-line polyline').evaluateAll(ls=>ls.map(el=>el.points.length))
    samplesPerLine=lines[0]
    overview=source && bars===100 && lines.length===6 && lines.every(n=>n===5)
    await click('lab:pei:network')
    await first('#lab-person').selectOption('zhi')
    const changed=(await first('.lab-center').innerText()).includes('白栀')
    await inspect('network')
    const node=first('.lab-node')
    selected=(await node.getAttribute('data-do')).split(':')[1]
    const person=await node.locator('b').innerText()
    await node.click()
    const moved=await first('#lab-person').inputValue()===selected && (await first('.lab-center').innerText()).includes(person)
    const mind=await page.locator('.lab-mind meter').count()===4
    await click('fate:'+selected)
    network=changed && moved && mind && await first('#fate-person').inputValue()===selected
  } catch(e) {
    errors.push(String(e.message).split('\n').slice(0,3).join(' '))
  } finally { await browser.close() }
  report('overview','实验室导航与查报','从导航进入实验室，核对百人分布、大事日报与第 92 日六条趋势线的五个观测点。',overview,{date,samplesPerLine})
  report('network','关系网换人与命书','换到白栀，沿关系网进入相识者页面，核验四项性情和命书身份。',network,{selected})
  report('business','置产与平行回看','裴野买下当地产业，核对账面现价。回到第一日试演相同买卖，刷新后核对原卷日期和产权。',business,{choice,asset,receipt})
  report('fit','实验室三宽度离线巡检','四个子页分别检查 1366、390 和 320 像素宽度的横向溢出，并记录脚本异常和外部请求。',
    layouts.length===12 && layouts.every(l=>l.over===0) && !errors.length,{layouts,errors:errors.slice(0,5)})
  return {checks,samples}
}

export {lab as evaluate}
