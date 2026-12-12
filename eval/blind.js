// Only the published reading and its paired seed cross the boundary into
// this offline page. Never include error traces, private world data or paths.
function readings(report) {
  const rows = report?.samples?.story
  const { version, code } = report?.build ?? {}
  if (!Array.isArray(rows) || typeof version !== 'string' || !version.trim() ||
    typeof code !== 'string' || !code.trim()) throw new Error('盲读需要版本号、代码摘要和话本样本')
  const index = new Map()
  for (const row of rows) {
    if (!Number.isInteger(row?.seed) || row.seed < 0 || row.seed > 0xffffffff ||
      typeof row.reading !== 'string' || !row.reading.trim()) continue
    if (index.has(row.seed)) throw new Error('同一版本存在重复的盲读种子 ' + row.seed)
    index.set(row.seed, row.reading.trim())
  }
  return { build: { version, code }, index }
}

// Serialised into the HTML below. Keep all its dependencies in this closure.
function readTogether(input) {
  const get = id => document.getElementById(id)
  const make = (tag, text) => {
    const element = document.createElement(tag)
    element.textContent = text
    return element
  }
  function shuffle(list) {
    const draw = new Uint32Array(1)
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(crypto.getRandomValues(draw)[0] / 4294967296 * (i + 1))
      const swap = list[i]
      list[i] = list[j]
      list[j] = swap
    }
    return list
  }
  // Sample order and version order are independent. Both editions lead
  // exactly four times. The order remains fixed while revisiting a question.
  const sides = shuffle(['base', 'base', 'base', 'base', 'current', 'current', 'current', 'current'])
  const pairs = shuffle(input.pairs).slice(0, 8).map((row, i) => ({
    row, a: sides[i], b: sides[i] === 'base' ? 'current' : 'base', vote: '', note: ''
  }))
  let at = 0, result
  const labels = { a: '甲', b: '乙', tie: '相当' }
  const votes = Object.keys(labels)
  function fill(section, text) {
    section.replaceChildren(...text.split(/\r?\n/).filter(s => s.trim()).map(s => make('p', s)))
  }
  function update() {
    const current = pairs[at]
    for (const id of votes) get('vote-' + id).setAttribute('aria-pressed', String(current.vote === id))
    get('next').disabled = !current.vote
    get('count').textContent = pairs.filter(x => x.vote).length + ' 组已选'
    get('steps').replaceChildren(...pairs.map((p, i) => {
      const step = make('i', '')
      if (p.vote) step.className = 'chosen'
      if (i === at) step.classList.add('here')
      return step
    }))
  }
  function turn(i) {
    at = i
    const p = pairs[at]
    fill(get('text-a'), p.row[p.a])
    fill(get('text-b'), p.row[p.b])
    get('position').textContent = '第 ' + (at + 1) + ' 组 / 共 ' + pairs.length + ' 组'
    get('note').value = p.note
    get('prev').disabled = at === 0
    get('next').textContent = at + 1 === pairs.length ? '确认并揭晓' : '下一组'
    get('last').hidden = at + 1 !== pairs.length
    update()
  }
  function move(i) {
    turn(i)
    get('position').focus({ preventScroll: true })
    get('position').scrollIntoView({ block: 'start' })
  }
  function reveal() {
    if (result || pairs.some(p => !p.vote)) return
    const totals = { base: 0, current: 0, tie: 0 }
    const rows = pairs.map(({ row, a, b, vote, note }, i) => {
      const selected = vote === 'tie' ? 'tie' : vote === 'a' ? a : b
      totals[selected]++
      return { number: i + 1, seed: row.seed, a, b, vote, selected, note: note.trim() }
    })
    result = { format: 'lujiang-blind/1', day: 90, builds: input.builds, totals, rows }
    get('quiz').hidden = true
    get('results').hidden = false
    get('subtitle').textContent = '八组读毕。以下只汇总这一次的选择。'
    for (const id of ['base', 'current', 'tie']) {
      const cell = make('div', '')
      cell.append(make('span', id === 'tie' ? '相当' : '版本 ' + input.builds[id].version),
        make('strong', totals[id] + ' 组'))
      get('summary').append(cell)
    }
    for (const row of rows) {
      const el = make('details', '')
      const heading = make('summary', '')
      heading.append(make('b', '第 ' + row.number + ' 组'),
        make('span', '甲 ' + input.builds[row.a].version + '　乙 ' + input.builds[row.b].version),
        make('strong', row.vote === 'tie' ? '相当' : '偏好' + labels[row.vote]))
      el.append(heading, make('small', '种子 ' + row.seed + ' · 第 90 日'))
      if (row.note) el.append(make('blockquote', row.note))
      const texts = make('div', '')
      texts.className = 'columns'
      for (const key of ['a', 'b']) {
        const article = make('article', '')
        const prose = make('div', '')
        fill(prose, pairs[row.number - 1].row[row[key]])
        article.append(make('h3', labels[key] + '本 · ' + input.builds[row[key]].version), prose)
        texts.append(article)
      }
      el.append(texts)
      get('answers').append(el)
    }
    get('reveal').focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }
  for (const id of votes) get('vote-' + id).addEventListener('click', () => {
    pairs[at].vote = id
    update()
  })
  get('note').addEventListener('input', e => { pairs[at].note = e.target.value })
  get('prev').addEventListener('click', () => { if (at > 0) move(at - 1) })
  get('next').addEventListener('click', () => {
    if (!pairs[at].vote) return
    if (at === pairs.length - 1) reveal()
    else move(at + 1)
  })
  get('export').addEventListener('click', () => {
    if (!result) return
    const link = make('a', '')
    link.href = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }))
    link.download = '万妖山-话本盲读-匿名结果.json'
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  })
  turn(0)
}

export function blindPage(base, current) {
  const old = readings(base), fresh = readings(current)
  const pairs = []
  for (const [seed, text] of old.index) {
    if (fresh.index.has(seed)) pairs.push({ seed, base: text, current: fresh.index.get(seed) })
  }
  if (pairs.length < 8) throw new Error('盲读需要至少八组同种子的完整话本')
  const payload = JSON.stringify({ builds: { base: old.build, current: fresh.build }, pairs })
    .replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026')
    .replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029')
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>万妖山 · 话本盲读</title>
<style>
:root{--paper:#f7f4eb;--ink:#153334;--dim:#5d6458;--line:#d5ceb9;--jade:#156451;--gold:#bb975f;--kai:KaiTi,STKaiti,"Songti SC",serif}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.75 "Microsoft Yahei","PingFang SC",system-ui,sans-serif}
.wrap{width:min(92%,1140px);margin:auto}
header{background:#102d2e;color:#fff5dc;border-bottom:3px solid var(--gold);position:relative;isolation:isolate;overflow:hidden}
header svg{position:absolute;bottom:0;right:0;height:100%;width:54%;z-index:-1}
header .wrap{padding:24px 0 22px}
h1,h2,h3,p{margin:0}
h1{font:normal clamp(34px,4vw,48px)/1.45 STXingkai,var(--kai);letter-spacing:3px}
h1 span{font:600 16px var(--kai);letter-spacing:1px;writing-mode:vertical-rl;vertical-align:middle;border:1px solid #edc28e;color:#fff5dc;background:#9a3928;padding:4px 2px;border-radius:3px;margin-left:10px}
header p{color:#f0dbb9;max-width:42em;font-size:14px}
main{padding:26px 0 42px}
h2,h3{font:700 23px/1.4 var(--kai)}
h3{font-size:21px}
.top,.row{display:flex;align-items:center;gap:15px;flex-wrap:wrap}
.top{justify-content:space-between}
#position{scroll-margin:20px}
.progress{display:flex;align-items:center;gap:12px}
#steps{display:flex;gap:4px}
#steps i{display:block;width:16px;height:5px;background:#d9d5c7}
#steps .chosen{background:var(--jade)}
#steps .here{background:#a24d31}
small,footer,#last{font-size:13px;color:var(--dim)}
.columns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(24px,4vw,58px);position:relative;margin:20px 0 28px}
.columns:before{content:"";position:absolute;border-left:1px solid var(--line);inset:0 auto 0 50%}
article{min-width:0}
article h3{display:flex;align-items:center;gap:12px;margin-bottom:17px;font-size:22px}
article h3:after{content:"";height:4px;border-block:1px solid var(--gold);flex:1}
article p{font:17px/1.95 SimSun,"Songti SC","Noto Serif CJK SC",serif;letter-spacing:.025em;overflow-wrap:anywhere;text-align:justify}
article p+p{margin-top:.68em;text-indent:2em}
fieldset{margin:0;padding:14px 0 0;border:none;border-top:1px solid var(--line);min-width:0}
legend{font:700 21px var(--kai);padding:0 16px 0 0}
#votes{display:grid;gap:10px;grid-template-columns:repeat(3,1fr)}
button,textarea{font:inherit;color:inherit;border:1px solid #afa993;border-radius:4px;background:#fffdf7}
button{min-height:45px;padding:7px 20px;cursor:pointer}
button:hover:enabled{border-color:var(--jade)}
button:disabled{opacity:.48;cursor:default}
button[aria-pressed=true],.primary{background:var(--jade);border-color:var(--jade);color:white}
button[aria-pressed=true]{box-shadow:inset 0 0 0 3px var(--jade),inset 0 0 0 4px #a0cdb9}
:focus-visible{outline:3px solid #bc6727;outline-offset:4px}
[tabindex="-1"]:focus{outline:none}
label{display:block;margin:16px 0 6px;font-size:14px}
textarea{display:block;width:100%;padding:9px 12px;resize:vertical;min-height:72px}
.row{margin-top:17px;justify-content:space-between}
#next{min-width:132px}
#last{margin-top:10px;text-align:right}
footer{border-top:1px solid var(--line);margin-top:26px;padding-top:13px}
#summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin:20px 0 24px;text-align:center;padding:14px 0;border-block:1px solid var(--line)}
#summary div+div{border-left:1px solid var(--line)}
#summary span{font-size:14px;display:block;overflow-wrap:anywhere}
#summary strong{font:600 28px/1.5 Georgia,var(--kai);color:var(--jade)}
#answers{margin:10px 0 20px}
details{border-top:1px solid var(--line)}
summary{display:grid;grid-template-columns:1fr 2fr auto;align-items:center;gap:8px;cursor:pointer;padding:13px 0}
summary b:before{content:'＋';color:var(--jade);margin-right:8px}
details[open] summary b:before{content:'−'}
summary span{overflow-wrap:anywhere}
summary strong{color:var(--jade)}
blockquote{margin:10px 0;padding:10px 16px;background:#ede9da;border-left:3px solid var(--gold);white-space:pre-wrap;overflow-wrap:anywhere}
#results .row{justify-content:flex-start;margin-bottom:30px}
@media(max-width:740px){
  header svg{opacity:.5;width:74%}
  header .wrap{padding:15px 0}
  main{padding-top:18px}
  .columns{display:block;margin-top:15px}
  .columns:before{display:none}
  article+article{margin-top:27px}
  article p{font-size:16px;line-height:1.9}
  article h3{margin-bottom:10px}
  .top{gap:5px}
  button{padding:7px 13px}
  #votes{gap:7px}
  #votes button{padding-inline:4px;font-size:14px}
  #summary span{font-size:12px}
  #summary strong{font-size:23px}
  summary{font-size:14px;grid-template-columns:1fr auto;gap:1px 14px}
  summary span{grid-row:2;font-size:13px;color:var(--dim);padding-left:22px}
  summary strong{grid-area:1/2/3/3}
}
@media print{header{background:white;color:black}header p{color:black}.row,#votes,button,textarea,header svg{display:none}}
</style>
</head>
<body>
<header>
  <svg viewBox="0 0 640 180" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
    <path d="M0 180 191 135 263 114 312 126 383 83 425 103 476 53 494 66 520 30 540 44 593 8 625 35 640 26V180Z" fill="#1e4040"/>
    <path d="M128 180 262 147 323 127 342 133 380 120 416 96 462 115 491 89 536 109 569 76 599 95 640 62V180Z" fill="#2c5150"/>
    <path d="M169 180 257 161 307 159 358 136 389 140 425 119 458 133 488 125 516 144 563 125 585 132 640 93V180Z" fill="#183638"/>
    <path d="M238 171Q340 145 581 161M302 177Q395 158 538 166M355 180Q429 167 581 171" fill="none" stroke="#ac986c" stroke-width=".8"/>
    <circle cx="459" cy="54" r="15" fill="#d1b580"/>
    <path d="m367 70q7-3 13 2 1-7 9-7m3 16q7-3 12 1 1-7 8-7" stroke="#dfcfac" stroke-width="2" fill="none"/>
  </svg>
  <div class="wrap"><h1>鹭江话本<span>盲读</span></h1>
    <p id="subtitle">每组是同一开局推演到第九十日的两篇话本。甲乙次序随机，八组读完再揭晓版本。</p>
  </div>
</header>
<main class="wrap">
  <noscript>请用启用 JavaScript 的浏览器打开本页，抽取盲读顺序。</noscript>
  <section id="quiz" aria-labelledby="position">
    <div class="top"><h2 id="position" tabindex="-1" aria-live="polite"></h2>
    <div class="progress"><small id="count"></small><div id="steps" aria-hidden="true"></div></div></div>
    <div class="columns">
      <article><h3>甲本</h3><div id="text-a"></div></article>
      <article><h3>乙本</h3><div id="text-b"></div></article>
    </div>
    <fieldset><legend>哪一篇让你更想读下去？</legend>
      <div id="votes">
        <button id="vote-a" aria-pressed="false">偏好甲</button>
        <button id="vote-b" aria-pressed="false">偏好乙</button>
        <button id="vote-tie" aria-pressed="false">相当</button>
      </div>
      <label for="note">简评（选填，最多 360 字）</label>
      <textarea id="note" maxlength="360" rows="2" placeholder="哪句对白、哪个动作或哪处转折影响了你的选择？" autocomplete="off"></textarea>
    </fieldset>
    <div class="row"><button id="prev">上一组</button><button id="next" class="primary" disabled>下一组</button></div>
    <p id="last" hidden>揭晓后不能修改。想再斟酌一下，可以返回上一组。</p>
  </section>
  <section id="results" hidden aria-labelledby="reveal">
    <h2 id="reveal" tabindex="-1">盲读结果</h2>
    <div id="summary"></div>
    <div class="row"><button class="primary" id="export">导出匿名结果</button><small>JSON 文件含版本、顺序、偏好和简评，不含话本原文。</small></div>
    <h3>逐组对照</h3><small>展开可重读原文，查看当时的简评。</small>
    <div id="answers"></div>
  </section>
  <footer>万妖山 · 鹭江绘卷　所有操作在本页完成，不上传、不记录身份。请勿在简评里填写个人信息。刷新或关闭页面后，未导出的选择将丢失。</footer>
</main>
<script type="application/json" id="pairs">${payload}</script>
<script>;(${readTogether.toString()})(JSON.parse(document.getElementById('pairs').textContent));document.getElementById('pairs').remove()</script>
</body></html>`
}
