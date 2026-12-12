import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'

// Run the packaged file, never the development server or a signed-in profile.
// Both editions must take the same route. A missing shortcut means we really
// walk the longer path, then verify that exactly one additional day elapsed.
export async function evaluate({ root, session }) {
  const url = pathToFileURL(join(root, 'index.html')).href
  const browser = await chromium.launch({
    headless: true, channel: process.env.CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined)
  })
  const faults = []
  const samples = []
  const checks = []
  function score(id, label, cases, note, severity = 'quality') {
    const rows = Object.entries(cases)
    const misses = rows.filter(([, ok]) => !ok).map(([name]) => name)
    checks.push({ id: 'ui.' + id, label, value: rows.length - misses.length, op: '==',
      limit: rows.length, unit: '项', note, severity })
    samples.push({ id: 'ui.' + id, total: rows.length, failed: misses })
  }
  async function launch(name, width, height) {
    const page = await browser.newPage({ offline: true, viewport: { width, height }, hasTouch: width < 500,
      locale: 'zh-CN', reducedMotion: 'reduce' })
    page.setDefaultTimeout(12000)
    page.on('pageerror', e => faults.push(name + ' · ' + e.message))
    page.on('console', e => { if (e.type() === 'error') faults.push(name + ' · ' + e.text().split('\n')[0]) })
    page.on('request', req => { if (/^https?:/.test(req.url())) faults.push(name + ' · 外部请求') })
    await page.goto(url)
    const loc = sel => page.locator(sel).first()
    const button = cmd => loc('[data-do="' + cmd + '"]')
    const click = cmd => button(cmd).click()
    const focus = sel => page.evaluate(s => document.activeElement.matches(s), sel)
    return { page, loc, button, click, focus }
  }

  async function century() {
    const { page, loc, click } = await launch('百年', 390, 844)
    const save = JSON.parse(session.pack(session.start()))
    save.day = session.LIMIT - 1
    save.role = 'pei'
    await click('save')
    await loc('#load').setInputFiles({ name: 'century.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(save)) })
    await loc('dialog').waitFor({ state: 'hidden', timeout: 240000 })
    const result = {}
    const actionable = sel => page.locator(sel + ':visible:enabled').count()
    result['最后一天的快进没有超额承诺'] = !(await actionable('[data-do=fast]')) ||
      /快进\s*1\s*日/.test(await loc('[data-do=fast]').innerText())
    await click('year')
    const skips = await page.locator('dialog [data-do^="skip:"]:enabled').allInnerTexts()
    result['年鉴可选时长不超余日'] = skips.every(label => !/\d{2,}/.test(label))
    await click('close')
    await click('step')
    result['百年终点有常驻说明'] = /百年|终卷|卷终/.test(await loc('#clock').innerText())
    result['推演按钮停用'] = !(await actionable('#clock :is([data-do=step],[data-do=toggle],[data-do=fast])'))
    result['不再提供无效行动'] = !(await actionable('.avatar-dock [data-do^="act:"]'))
    await click('bell')
    result['没有无法兑现的听铃选择'] = !(await actionable('dialog [data-do^="ring:"]'))
    await click('close')
    await click('year')
    result['年鉴停止快进'] = !(await actionable('dialog [data-do^="skip:"]'))
    await click('close')
    await click('save')
    result['仍可导出和重返旧日'] = !!await actionable('dialog [data-do=export]') && !!await actionable('dialog [data-do=rewind]')
    return result
  }

  async function reach() {
    const { page } = await launch('触控', 320, 568)
    const hits = {}
    for (const [width, height] of [[320,568],[375,667],[390,844],[667,375],[844,390]]) {
      await page.setViewportSize({ width, height })
      const data = await page.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const cmds = ['play:pei','bell','year','fast','toggle','speed','step','filter:day','filter:stars','filter:mine']
        return cmds.map(cmd => {
          const el = document.querySelector('[data-do="' + cmd + '"]')
          if (!el) return [cmd, false]
          const { left, top, width, height, right, bottom } = el.getBoundingClientRect()
          return [cmd, left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight &&
            width >= 24 && height >= 24 && el.contains(document.elementFromPoint(left + width / 2, top + height / 2))]
        })
      })
      for (const [cmd, ok] of data) hits[width + '×' + height + ' ' + cmd] = ok
    }
    return hits
  }

  async function workflows() {
    const { page, loc, click, focus } = await launch('操作', 1280, 800)
    const visible = sel => loc(sel).isVisible()
    const key = k => page.keyboard.press(k)
    const close = () => key('Escape')
    const help = {}, keys = {}, fields = {}
    for (const [cmd, selector] of [['bell','.bell-story'],['people','#query'],['year','.year-line']]) {
      await click('help')
      const shortcut = loc('dialog [data-do="' + cmd + '"]')
      if (await shortcut.isVisible()) await shortcut.click()
      help[cmd] = await visible(selector)
      await close()
    }
    await click('people')
    keys['打开众生录即能输入'] = await focus('#query')
    await loc('#query').fill('白栀')
    await key('Enter')
    keys['确定唯一搜索结果'] = await visible('.profile')
    if (!keys['确定唯一搜索结果']) await loc('#roster .member').click()
    await loc('.star').press('Enter')
    keys['关注后仍能操作同一按钮'] = await focus('.star')
    await click('back')
    keys['返回结果时焦点还在原人物'] = await focus('#roster [data-do="person:zhi"]')
    await close()
    await click('speed')
    keys['改速后仍能继续改速'] = await focus('[data-do=speed]')
    await click('step')
    keys['逐日推演保持焦点'] = await focus('[data-do=step]')
    await click('news')
    await key('ArrowLeft')
    keys['键盘翻到上期'] = await loc('#page-day').inputValue() === '1'
    await close()
    for (const [panel, field, action, bad] of [['news','page-day','jump','0'],['save','rewind','rewind','3'],['save','seed','new','-1']]) {
      await click(panel)
      const input = loc('#' + field)
      await input.fill(bad)
      await click(action)
      fields[field] = await input.evaluate(el => {
        const id = el.getAttribute('aria-errormessage') || el.getAttribute('aria-describedby')
        const hint = document.getElementById(id)
        return el.getAttribute('aria-invalid') === 'true' && el === document.activeElement &&
          !!hint?.innerText.trim() && hint.getBoundingClientRect().height > 0
      })
      await input.fill('1')
      fields[field] &&= (await input.getAttribute('aria-invalid')) !== 'true'
      await close()
    }
    await click('play:pei')
    await click('choice:work')
    let clicks = 1
    if (!await visible('dialog [data-do="choice:work"]')) {
      clicks++
      if (await visible('dialog [data-do="act:pei"]')) await loc('dialog [data-do="act:pei"]').click()
      else { clicks++; await click('close'); await click('act:pei') }
    }
    await loc('dialog [data-do="choice:work"]').click()
    const receipt = {
      '再次行动只过一天': /第 4 日/.test(await loc('#clock').innerText()),
      '结果页明确显示人物收支': /收支.*文/.test(await loc('dialog .inside').innerText()),
      '结果页可继续当前角色': await visible('dialog [data-do="act:pei"]')
    }
    return { help, keys, fields, clicks, receipt }
  }

  try {
    const [work, sizes, last] = await Promise.all([workflows(), reach(), century()])
    const { help, keys, fields, clicks, receipt } = work
    score('guide','指南直接可达的入口',help,'在指南中一次点击分别打开铜铃、众生录、年鉴。')
    score('keyboard','键盘操作连贯性',keys,'查人、确认、关注、返回、改速、逐日、翻报，检查实际焦点和期数。')
    score('fields','输入错误就地反馈',fields,'日期、回溯日、种子填入越界值，焦点回到输入框，有可见关联错误，修改即解除。')
    checks.push({ id:'ui.repeat',label:'再次做同一营生',value:clicks,op:'<=',limit:2,unit:'次点击',
      note:'从裴野营生结果页再次完成一趟营生，优先用当页入口。',severity:'quality' })
    score('receipt','行动结果可核对并续玩',receipt,'第 2 日起连续做两次营生，核对日期、收支和继续入口。')
    score('touch','小屏首页控件可触达',sizes,'五组横竖屏，每组十个控件，首屏完整、中心可点击且宽高均至少 24 CSS 像素。')
    score('century','最后一日与终卷反馈',last,'导入倒数第二日存档并实际推演至终卷，检查余日、停用操作和归档入口。','hard')
    checks.push({ id:'ui.errors',label:'离线运行与输入异常',value:faults.length,op:'==',limit:0,unit:'条',
      note:'全部场景的页面异常、控制台错误及外部网络请求。',severity:'hard' })
    samples.push({ id:'ui.errors', examples:faults.sort().slice(0,6) })
    return { checks, samples }
  } finally { await browser.close() }
}
