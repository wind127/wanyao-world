// Use the same offline pages and actual interactions as the smoke tests.
// Run after npm run check and npm run eval:verify to refresh README captures.
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
import { evaluate as play } from '../eval/lib/play.js'
import { ROOT } from '../eval/lib/core.js'
import * as session from '../src/session.js'

await mkdir('.test-output',{recursive:true})
const {checks}=await play({root:ROOT,session})
if(checks.some(c=>c.value!==c.limit))throw Error('请先检查命书与分支试玩')
const browser=await chromium.launch({channel:process.env.CHANNEL || (process.platform==='win32'?'msedge':undefined)})
try{
  const page=await browser.newPage({offline:true,locale:'zh-CN',viewport:{width:1440,height:970},reducedMotion:'reduce'})
  const click=cmd=>page.locator('[data-do="'+cmd+'"]').first().click()
  page.setDefaultTimeout(20000)
  await page.goto(new URL('../index.html',import.meta.url).href)
  await click('year')
  await click('skip:360')
  await click('close')
  await click('lab')
  await click('lab:pei:network')
  await page.locator('#lab-person').selectOption('ferry11')
  await page.locator('.lab-web').waitFor()
  await page.screenshot({path:'.test-output/network-1440.png',animations:'disabled'})
}finally{await browser.close()}

for(const [name,frame] of Object.entries({
  atlas:'atlas-1440',shop:'shop-1440',network:'network-1440',
  fate:'play-book-1366',fork:'play-result-1366',evaluation:'report-1366'
})){
  await sharp('.test-output/'+frame+'.png').webp({quality:88}).toFile('docs/'+name+'.webp')
}
