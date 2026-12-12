// Observable release behaviour in isolated, offline browser profiles.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { SLOT } from '../src/storage.js'
import { restore } from '../src/session.js'
import { dispatch, DAY_MS } from '../src/continuity.js'

const url=pathToFileURL(resolve(process.argv[2] || 'index.html')).href
const browser=await chromium.launch({channel: process.env.CHANNEL || (process.platform==='win32'?'msedge':undefined)})
const base=Date.UTC(2026,0,1)
const errors=[]
await mkdir('.test-output',{recursive:true})
try {
  for(const [width,height] of [[1366,768],[390,844],[320,568]]) {
    const context=await browser.newContext({offline:true,viewport:{width,height},hasTouch:width<500})
    const page=await context.newPage()
    page.on('pageerror',err=>errors.push(err.message))
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
    page.setDefaultTimeout(8000)
    const act=cmd=>page.locator('[data-do="'+cmd+'"]').first().click()
    const time=days=>page.clock.setFixedTime(new Date(base+days*DAY_MS))
    const waitDay=n=>page.getByText('第 '+n+' 日',{exact:true}).first().waitFor()
    const slot=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SLOT)
    const hide=()=>page.goto('about:blank') // real pagehide, including mobile visibilitychange
    const show=()=>page.goto(url)
    await time(0)
    await show()
    await act('step')
    await hide()
    await time(48)
    await show()
    await waitDay(2)
    assert.equal(await page.locator('dialog[open]').count(),0)
    await act('save')
    if(!await page.locator('[data-do=away]').count()) {
      console.log(width+'px · 默认离开八小时仍为第 2 日，未提供离线续演（原版对照）')
      process.exitCode=1
      await context.close()
      continue
    }
    await act('away')
    await act('close')
    const old=(await slot()).current
    await hide()
    await time(96)
    await show()
    await page.locator('.journal').waitFor()
    await waitDay(32)
    const current=(await slot()).current
    const note=dispatch(restore(old), restore(current))
    const journal=page.locator('.journal')
    assert.ok((await journal.innerText()).includes(note.lead.title))
    assert.ok(await journal.evaluate(e=>e.scrollWidth<=e.clientWidth))
    await page.screenshot({path:'.test-output/return-'+width+'.png'})
    const [file]=await Promise.all([page.waitForEvent('download'),act('download-journal')])
    assert.equal(await readFile(await file.path(),'utf8'),note.text)
    // Exercise the built page, including its Content Security Policy and embedded map.
    const [image]=await Promise.all([page.waitForEvent('download',{timeout:15000}),page.click('#cardPNG')])
    const png=await readFile(await image.path())
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[900,1200])
    assert.ok(png.length>100000,'Map artwork missing from the exported journal')
    await journal.locator('[data-do^="news:"]').click()
    assert.equal(await page.locator('#page-day').inputValue(),String(note.lead.day))
    await act('back')
    await act('close')
    await page.reload()
    await waitDay(32)
    await act('journal')
    await act('undo-away')
    await waitDay(2)
    assert.equal((await slot()).current,old)
    assert.equal(await page.locator('[data-do=journal]').count(),0)
    // A tab can receive visibilitychange and pagehide for the same absence.
    await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{value:true, configurable:true})
      document.dispatchEvent(new Event('visibilitychange'))
      window.dispatchEvent(new Event('pagehide'))
    })
    await time(97)
    await page.evaluate(()=>{
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
      window.dispatchEvent(new Event('pageshow'))
    })
    await page.locator('.journal').waitFor()
    await waitDay(3)
    await act('close')
    await act('step')
    assert.equal((await slot()).clock.receipt,null)
    // A second window with stale data cannot advance or overwrite the first.
    const other=await context.newPage()
    await other.goto(url)
    await act('step')
    const latest=await slot()
    await other.locator('#nav.unsaved').waitFor({timeout:5000})
    await other.locator('[data-do=fast]').click()
    assert.deepEqual(await slot(),latest)
    await context.close()
    console.log(width+'px · default pause, capped return, text, PNG, source, reload, undo, visibility and stale tab OK')
  }
  assert.deepEqual(errors,[])
} finally { await browser.close() }
