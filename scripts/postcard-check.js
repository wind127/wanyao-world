// An offline page with a reproducible seven-day trip. Keep only the PNG for visual inspection.
import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { start } from '../src/session.js'
import { continueWorld, dispatch } from '../src/continuity.js'

const before = start(7321)
const report = dispatch(before, continueWorld(before, 7))
// Use the released WebP. The uncompressed base64 PNG exceeds Chromium's CSS variable limit.
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8')
const painting = html.match(/--painting:(url\("data:image\/webp;base64,[^"]+"\))/)?.[1]
assert.ok(painting, 'Run npm run build to embed the map')
const source = await readFile(new URL('../src/postcard.js', import.meta.url), 'utf8')
const output = new URL('../.test-output/', import.meta.url)
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: process.env.CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined) })
const guard = setTimeout(() => {
  console.error('Postcard check exceeded 120 seconds')
  process.exitCode = 1
  void browser.close()
}, 120000)
try {
  const page = await browser.newPage({ offline: true, acceptDownloads: true })
  page.setDefaultTimeout(20000)
  const errors = [], downloads = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('download', file => downloads.push(file))
  await page.setContent('<!doctype html><html lang="zh-CN"><dialog id="dialog" open><div id="postcard"></div></dialog><input hidden type="file"></html>')
  await page.evaluate(async ({ painting, source, report }) => {
    document.documentElement.style.setProperty('--painting', painting)
    if (!getComputedStyle(document.documentElement).getPropertyValue('--painting')) throw Error('Missing map data')
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
    const { attachPostcard } = await import(url)
    URL.revokeObjectURL(url)

    // Observe text and recorder lifetime without faking either rendering or encoding.
    window.words = new Set()
    const text = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (...args) {
      words.add(String(args[0]))
      return text.apply(this, args)
    }
    window.records = []
    const start = MediaRecorder.prototype.start
    MediaRecorder.prototype.start = function (...args) {
      records.push(this)
      return start.apply(this, args)
    }
    await attachPostcard(document.querySelector('#postcard'), report)
  }, { painting, source, report })

  async function download(selector, extension) {
    const [file] = await Promise.all([page.waitForEvent('download'), page.click(selector)]).catch(async e => {
      throw Error(selector + ' ' + await page.locator('[role=status]').textContent() + ' ' + errors.join(', '), { cause: e })
    })
    assert.match(file.suggestedFilename(), extension)
    const ext = file.suggestedFilename().split('.').pop()
    if (ext === 'png') await file.saveAs(fileURLToPath(new URL('postcard.png', output)))
    await page.locator('input[type=file]').setInputFiles(await file.path())
    return page.evaluate(async ext => {
      const file = document.querySelector('input[type=file]').files[0]
      const header = new Uint8Array(await file.slice(0, 12).arrayBuffer())
      const signature = Array.from(header, n => n.toString(16).padStart(2, '0')).join('')
      const ctx = new OffscreenCanvas(72, 96).getContext('2d', { willReadFrequently: true })
      function inspect(frame) {
        ctx.drawImage(frame, 0, 0, 72, 96)
        const data = ctx.getImageData(0, 0, 72, 96).data
        const colors = new Set()
        for (let i = 0; i < data.length; i += 4) {
          if (data[i+3] > 200) colors.add((data[i] >> 4) * 256 + (data[i+1] >> 4) * 16 + (data[i+2] >> 4))
        }
        return colors.size
      }
      if (ext === 'png') {
        const image = await createImageBitmap(file)
        return { width:image.width, height:image.height, signature, colors:inspect(image) }
      }
      const video = document.createElement('video')
      video.muted = true
      video.src = URL.createObjectURL(file)
      video.playbackRate = 1.5
      const scenes = []
      // Read the presented timestamp, not the playback clock, during crossfades.
      const sample = (_, { mediaTime: t }) => {
        const index = Math.floor(t / 4)
        if (t % 4 > 1.5 && index < 3 && !scenes[index]) {
          const colors = inspect(video)
          const map = ctx.getImageData(0, 8, 72, 40).data
          scenes[index] = { colors, map }
        }
        if (!video.ended) video.requestVideoFrameCallback(sample)
      }
      video.requestVideoFrameCallback(sample)
      const ended = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Short film playback timed out')), 18000)
        video.onended = () => { clearTimeout(timer); resolve() }
        video.onerror = () => { clearTimeout(timer); reject(Error(video.error.message)) }
      })
      try {
        await Promise.all([video.play(), ended])
        const changes = [1, 2].map(i => {
          if (!scenes[i] || !scenes[i-1]) return 0
          const a = scenes[i].map, b = scenes[i-1].map
          return Math.round(a.reduce((s, v, j) => s + Math.abs(v - b[j]), 0) / a.length)
        })
        return { ext, signature, colors:scenes.map(s => s.colors), changes, width:video.videoWidth, height:video.videoHeight,
          seconds:+video.currentTime.toFixed(3), frames:video.getVideoPlaybackQuality().totalVideoFrames }
      } finally { URL.revokeObjectURL(video.src) }
    }, ext)
  }

  const png = await download('#cardPNG', /\.png$/)
  assert.match(png.signature, /^89504e470d0a1a0a/)
  assert.deepEqual([png.width, png.height], [900, 1200])
  assert.ok(png.colors > 25, 'The postcard appears blank')
  const words = await page.evaluate(() => [...window.words].join('').replace(/\s/g, ''))
  assert.ok(words.includes('归山札记'), 'Missing postcard title')
  assert.ok(words.includes(report.lead.title), 'Missing lead event')
  assert.ok(words.includes(report.title), 'Missing story title')

  const video = page.locator('#cardVideo')
  await video.click()
  await page.waitForFunction(() => window.records[0]?.state === 'recording')
  assert.equal(await video.innerText(), '取消录制')
  await page.waitForTimeout(500)
  await video.click()
  await page.waitForFunction(() => window.records[0].state === 'inactive'
    && window.records[0].stream.getTracks().every(track => track.readyState === 'ended'))
  assert.equal(downloads.length, 1, 'Cancelling created an unwanted download')
  assert.equal(await video.innerText(), '录制短片')
  await page.evaluate(() => window.words.clear())
  await video.click()
  await page.locator('#cardVideo', { hasText: '下载短片' }).waitFor({ timeout: 30000 })
  const film = await download('#cardVideo', /\.(mp4|webm)$/)
  assert.match(film.signature, film.ext === 'mp4' ? /^.{8}66747970/ : /^1a45dfa3/)
  assert.deepEqual([film.width, film.height], [720, 1280])
  assert.ok(film.seconds >= 11 && film.seconds <= 13.5, 'Unexpected duration ' + film.seconds)
  assert.ok(film.frames > 24 && film.changes.every(d => d > 5) && film.colors.every(n => n > 25), 'Missing video scenes ' + JSON.stringify(film))
  const captions = await page.evaluate(() => [...window.words].join('').replace(/\s/g, ''))
  for (const title of [report.lead.title, report.person.name + '的近况', report.title, '演绎'])
    assert.ok(captions.includes(title), 'Missing film title ' + title)
  assert.equal(await page.evaluate(() => window.records[1].stream.getAudioTracks().length), 0)
  assert.equal(downloads.length, 2)
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ ok:true, png, cancelled:true, film }))
} finally {
  clearTimeout(guard)
  await browser.close()
}
