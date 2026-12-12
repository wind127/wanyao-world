import { chromium } from 'playwright'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// Exercise the shipped document, not the development modules. Exported
// decisions provide a public, byte-comparable record of each timeline.
export async function evaluate({ root, session }) {
  const checks = [], samples = [], errors = [], layouts = []
  const output = join(root,'.test-output')
  await mkdir(output,{recursive:true})
  const report = (id, label, note, ok, detail) => {
    checks.push({id:'play.'+id,label,note,value:Number(ok),op:'==',limit:1,unit:'项',severity:'hard'})
    samples.push({id:'play.'+id,...detail})
  }
  const browser = await chromium.launch({headless:true,
    channel:process.env.CHANNEL || (process.platform==='win32'?'msedge':undefined)})
  let book = false, preview = false, adopted = false
  let sourceDay, sourceTitle, originalDay, readDay, previousDay
  try {
    const page = await browser.newPage({offline:true,locale:'zh-CN',reducedMotion:'reduce',
      viewport:{width:1366,height:820}})
    page.setDefaultTimeout(15000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text().split('\n')[0])})
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('存在外部请求')})
    await page.goto(pathToFileURL(join(root,'index.html')).href)
    const first = selector => page.locator(selector).first()
    const click = async cmd => {
      const scope = await first('dialog').isVisible() ? 'dialog ' : ''
      await first(scope+'[data-do="'+cmd+'"]').click()
    }
    const close = () => page.keyboard.press('Escape')
    const select = (id,value) => first('#'+id).selectOption(String(value))
    const exportFile = async () => {
      await click('save')
      const [file] = await Promise.all([page.waitForEvent('download'),click('export')])
      const save = await readFile(await file.path(),'utf8')
      await close()
      return save
    }
    async function inspect(panel) {
      for (const [width,height] of [[1366,820],[390,844],[320,568]]) {
        await page.setViewportSize({width,height})
        const over = await page.evaluate(async()=>{
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
          const blocks=[document.documentElement,...document.querySelectorAll('dialog,.inside,.fork,.fate,.fork-columns,.fate-spread')]
          return Math.max(...blocks.map(el=>el.scrollWidth-el.clientWidth))
        })
        layouts.push({panel,width,over})
        await page.screenshot({path:join(output,'play-'+panel+'-'+width+'.png'),animations:'disabled'})
      }
    }
    await click('fate')
    await click('follow:pei')
    const followed=(await first('#fate-person').inputValue())==='pei' && await first('.fate-node').isVisible()
    await close()
    const source = await exportFile()
    originalDay = JSON.parse(source).day
    await click('fate')
    await select('fate-person','zhi')
    await click('fate:zhi:plans~0')
    const node = first('.fate-node')
    sourceTitle = await node.locator('h4').innerText()
    const sourceButton = node.locator('[data-do^="news:"]').first()
    sourceDay = Number((await sourceButton.getAttribute('data-do')).split(':')[1])
    const changed = (await first('#fate-person').inputValue())==='zhi' &&
      (await first('.fate-title h2').innerText()).includes('白栀')
    await inspect('book')
    await first('.fate-node [data-do^="news:"]').click()
    const inPaper = Number(await first('#page-day').inputValue())===sourceDay &&
      (await first('.inside').innerText()).includes(sourceTitle)
    await click('back')
    await first('.fate-node [data-do^="book:"]').click()
    book = followed && originalDay===361 && changed && inPaper && Number(await first('#page-day').inputValue())===sourceDay &&
      (await first('#focus').inputValue())==='zhi' && (await first('.inside').innerText()).includes(sourceTitle)
    await click('back')

    const begin = originalDay-11
    const end = begin+90
    const setup = async () => {
      await select('fork-day',begin)
      await select('fork-person','zhi')
      await select('fork-days',90)
      await select('fork-left','repair')
      await select('fork-right','watch')
    }
    await click('fork:zhi')
    const inherited = await first('#fork-person').inputValue()==='zhi'
    await setup()
    await inspect('fork')
    await click('forkdo:run')
    await first('.fork-pick').waitFor()
    await inspect('result')
    const result = await first('.fork').innerText()
    const choices = result.includes('修堤护粮') && result.includes('旁观一日') && result.includes('第 '+end+' 日')
    await first('.fork-stories summary').click()
    const evidence = await first('.fork-stories details[open] p').isVisible()
    await close()
    await page.reload()
    preview = inherited && choices && evidence && (await exportFile())===source

    await click('fork')
    await setup()
    await click('forkdo:run')
    await click('forkdo:left')
    await page.reload()
    const chosen = await exportFile()
    readDay = JSON.parse(chosen).day
    const expected = session.restore(source,begin)
    expected.role = 'zhi'
    session.step(expected,'zhi','repair')
    while (expected.w.day<end) session.step(expected)
    await click('save')
    await click('prior')
    await page.reload()
    const previous = await exportFile()
    previousDay = JSON.parse(previous).day
    adopted = chosen===session.pack(expected) && previous===source
  } catch (e) {
    errors.push(String(e.message).split('\n').slice(0,3).join(' '))
  } finally { await browser.close() }
  report('book','命书追踪、换人与查证','离线追踪裴野一年，再切到白栀，核对日报与人物话本的日期、参与人及见闻题名。',
    book,{sourceDay,sourceTitle})
  report('preview','平行推演不改原卷','由命书带入人物，回到十一日前试演九十天，展开原文，退出刷新后导出原卷逐字比对。',
    preview,{originalDay})
  report('adopt','接续与原卷恢复','接续甲卷后刷新，与独立逐日模拟的导出结果逐字比对，再换回上一卷复核。',
    adopted,{originalDay,readDay,previousDay})
  report('fit','三宽度版式与离线错误','在 1366、390、320 像素宽度下检查命书、分支和结果页横向溢出、脚本报错及网络请求。',
    layouts.length===9 && layouts.every(l=>l.over===0) && !errors.length,{layouts,errors:errors.slice(0,4)})
  return {checks,samples}
}
