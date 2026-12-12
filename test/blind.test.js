import assert from 'node:assert/strict'
import test from 'node:test'
import { chromium } from 'playwright'
import { blindPage } from '../eval/blind.js'

// All stories and votes in this file are artificial fixtures. They are
// never appended to evaluation data and never count as reader feedback.
function fixture() {
  const report = (version, sign) => ({
    build: { version, code: 'digest-' + sign, private: '不应随页面导出' },
    samples: { story: [
      { seed: 2, error: '诊断和文件路径不在盲读范围' }, null,
      ...Array.from({ length: 8 }, (_, seed) => ({
        seed, reading: '“摆渡么？”' + sign + '客提起灯笼。\n渡次' + seed +
          '，水边芦苇长了半尺。\n</script><img src=x onerror=alert(1)>'
      }))
    ] }
  })
  const a = report('version-pine', '松')
  const b = report('version-plum', '梅')
  b.samples.story.reverse()
  return [a, b]
}

test('生成可复核、无外链的单页，按种子匹配，忽略错误样本并转义正文', () => {
  const pair = fixture()
  const output = blindPage(...pair)
  assert.equal(output, blindPage(...structuredClone(pair)))
  assert.ok(output.startsWith('<!doctype html>'))
  assert.ok(!/\b(?:href|src)="https?:|<img\s|不应随页面导出|诊断和文件路径/.test(output))
  const data = JSON.parse(output.match(/id="pairs">([\s\S]*?)<\/script>/)[1])
  assert.equal(data.pairs.length, 8)
  for (const { seed, base, current } of data.pairs) {
    assert.ok(base.includes('松客') && current.includes('梅客'))
    assert.ok(base.includes('渡次' + seed) && current.includes('渡次' + seed))
  }
  const fewer = fixture()
  fewer[0].samples.story.pop()
  assert.throws(() => blindPage(...fewer), /八组/)
  const duplicate = fixture()
  duplicate[0].samples.story.push({ seed: 0, reading: '重复的样本' })
  assert.throws(() => blindPage(...duplicate), /重复/)
})

test('离线浏览器盲读八对合成片段，能修改、揭晓并下载匿名结果', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({
    headless: true, channel: process.env.CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined)
  })
  t.after(() => browser.close())
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 }, offline: true, acceptDownloads: true, locale: 'zh-CN'
  })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (/^https?:/.test(request.url())) errors.push(request.url()) })
  page.setDefaultTimeout(15000)
  const click = id => page.locator('#' + id).click()
  const fit = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
  await page.setContent(blindPage(...fixture()))
  assert.ok(await page.locator('#next').isDisabled())
  assert.ok(await page.locator('#prev').isDisabled())
  assert.ok(await fit())
  const note = '灯笼是我喜欢的细节。<i>这是简评，不是标签</i>'
  await page.locator('#note').fill(note)
  await click('vote-b')
  await click('next')
  assert.ok(await page.locator('#next').isDisabled())
  await click('prev')
  assert.equal(await page.locator('#note').inputValue(), note)
  assert.equal(await page.locator('#vote-b').getAttribute('aria-pressed'), 'true')
  const sequence = []
  for (let n = 0; n < 8; n++) {
    if (n === 1) await page.setViewportSize({ width: 320, height: 740 })
    if (n === 5) await page.setViewportSize({ width: 390, height: 800 })
    assert.ok(await fit())
    const read = await page.locator('body').innerText()
    assert.doesNotMatch(read, /version-pine|version-plum|digest-|盲读结果/)
    const [one, two] = await page.locator('#quiz article').allInnerTexts()
    assert.notEqual(one.includes('松客'), two.includes('松客'))
    const seed = Number(one.match(/渡次(\d+)/)[1])
    assert.ok(two.includes('渡次' + seed))
    const a = one.includes('松客') ? 'base' : 'current'
    const b = a === 'base' ? 'current' : 'base'
    const vote = ['a', 'b', 'tie'][n % 3]
    sequence.push({ number: n + 1, seed, a, b, vote,
      selected: vote === 'tie' ? 'tie' : vote === 'a' ? a : b, note: n ? '' : note })
    await click('vote-' + vote)
    assert.ok(await page.locator('#results').isHidden())
    await click('next')
  }
  assert.equal(new Set(sequence.map(p => p.seed)).size, 8)
  assert.equal(sequence.filter(row => row.a === 'base').length, 4)
  assert.equal(await page.locator('#answers details').count(), 8)
  assert.match(await page.locator('#summary').innerText(), /version-pine/)
  assert.match(await page.locator('#summary').innerText(), /version-plum/)
  await page.locator('details summary').first().click()
  assert.ok(await fit())
  assert.equal(await page.locator('blockquote').innerText(), note)
  assert.equal(await page.locator('img, blockquote i').count(), 0)
  const [download] = await Promise.all([page.waitForEvent('download'), click('export')])
  const stream = await download.createReadStream()
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk)
  const file = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  assert.deepEqual(Object.keys(file).sort(), ['builds', 'day', 'format', 'rows', 'totals'])
  assert.equal(file.day, 90)
  assert.deepEqual(file.rows, sequence)
  assert.ok(!JSON.stringify(file).includes('渡次'))
  for (const key of ['base', 'current', 'tie']) {
    assert.equal(file.totals[key], sequence.filter(row => row.selected === key).length)
  }
  assert.deepEqual(errors, [])
})
