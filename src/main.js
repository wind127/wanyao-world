import { $, get, btn, tool, nav, drawMap, drawClock, drawFeed, roster, filterRoster, peopleView,
  locationView, factionView, actionView, personView, eventView, bellView, reading, readingText, yearView } from './views.js'
import { history, pack, restore, start, step, rewind, LIMIT } from './session.js'
import { forkView, forkAction } from './fork.js'
import { fateView } from './fate.js'
import { labView } from './lab.js'
import { openShelf } from './storage.js'

const shelf = openShelf({
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value)
})
let game, timer, notice, filter = 'day', speed = 1
const dlg = $('#dialog')
const stack = []
const top = () => stack[stack.length-1]
const map = $('#map'), scene = $('#scene')
let zoom = 1, x = 0, y = 0, drag, blockClick = false

function toast(text) {
  const el = $('#toast')
  if(dlg.open) dlg.append(el)
  else document.body.append(el)
  el.textContent = text
  el.hidden = false
  clearTimeout(notice)
  notice = setTimeout(()=>el.hidden=true, 3300)
}
function store() {
  const before = shelf.issue
  if (!shelf.save(game) && before !== shelf.issue) toast(shelf.issue)
  $('#nav').classList.toggle('unsaved',!!shelf.issue)
}
function swap(next) {
  const saved = shelf.swap(game,next)
  game = next
  filter = 'day'
  zoom = 1
  x=y=0
  closeModal()
  paint()
  $('#nav').classList.toggle('unsaved',!saved)
  toast(saved?'已到第 '+game.w.day+' 日。上一卷保存在存档页':shelf.issue)
}
function download(name, text) {
  const a = document.createElement('a')
  const url = URL.createObjectURL(new Blob([text],{type:name.endsWith('.json')?'application/json':'text/plain;charset=utf-8'}))
  a.href = url
  a.download = name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
function paint() {
  drawMap(game)
  frame()
  drawFeed(game,filter)
  clock()
}
function focusButton(root, cmd) {
  if (!cmd) return
  const button = [...root.querySelectorAll('[data-do]')].find(el => el.dataset.do === cmd)
  if (button) button.focus({preventScroll:true})
}
function clock() {
  const panel = $('#clock')
  const target = panel.contains(document.activeElement) && document.activeElement.dataset.do
  drawClock(game.w,!!timer,speed)
  focusButton(panel, target && game.w.day>=LIMIT ? 'save' : target)
}
function pause() {
  clearInterval(timer)
  timer = null
  clock()
}
function run() {
  if (game.w.day >= LIMIT) return toast('百年已过，去存档页另开新卷吧')
  timer = setInterval(()=>progress(),4000/speed)
  clock()
}
function progress(n=1) {
  try {
    for(let i=0;i<n && game.w.day<LIMIT;i++) step(game)
    if (game.w.day===LIMIT) { pause(); toast('百年已过，去存档页另开新卷吧') }
    store()
    paint()
  } catch (err) { pause(); toast(err.message) }
}

function frame() {
  const width=map.clientWidth, height=map.clientHeight
  const a=Math.max(width, Math.min(width*1.09,height*1.13))
  const b=Math.max(height,Math.min(height*1.1,width/1.92))
  const dx=(a*zoom-width)/2, dy=(b*zoom-height)/2
  x=Math.max(-dx,Math.min(dx,x))
  y=Math.max(-dy,Math.min(dy,y))
  scene.style.cssText=`width:${a}px;height:${b}px;transform:translate(-50%,-50%) translate(${x}px,${y}px) scale(${zoom});--inverse:${1/zoom}`
  map.classList.toggle('zoomed',zoom>1)
  for (const [cmd,disabled] of [['out',zoom===1],['in',zoom>=2.5]]) {
    const elem=$('[data-do="'+cmd+'"]')
    if (elem) elem.disabled=disabled
  }
}
function magnify(delta) {
  zoom=Math.min(2.5,Math.max(1,zoom+delta))
  if(zoom===1) x=y=0
  frame()
}
scene.addEventListener('pointerdown', e=>{
  blockClick=false
  if(e.button!==0 || !e.isPrimary) return
  drag={a:e.clientX,b:e.clientY,x,y,id:e.pointerId}
})
scene.addEventListener('pointermove',e=>{
  if (!drag || drag.id!==e.pointerId) return
  const dx=e.clientX-drag.a,dy=e.clientY-drag.b
  if(Math.abs(dx)+Math.abs(dy)<6 && !blockClick)return
  blockClick=true
  scene.setPointerCapture(e.pointerId)
  x=drag.x+dx
  y=drag.y+dy
  frame()
})
for (const type of ['pointerup','pointercancel','lostpointercapture']) scene.addEventListener(type,()=>{drag=null})
map.addEventListener('wheel',e=>{
  if(e.ctrlKey || e.metaKey)return
  e.preventDefault()
  magnify(e.deltaY>0?-.25:.25)
},{passive:false})
new ResizeObserver(frame).observe(map)

function desk() {
  const {seed,day}=game.w
  return `<h2>鹭江 · 第 ${day} 日</h2><p>种子 ${seed}　${game.actions.length} 次亲历</p>
    <p><small>${game.series ? '此卷使用 3.0 规则。' : '此卷沿用 '+(['','1.0','1.1','2.0'][game.w.rules??1])+' 规则。另开一卷即可经营产业、追踪人情与身世。'}</small></p>
    <p>${shelf.issue || '每次选择和推演都会自动保存在此浏览器。换设备或移动页面前，请导出存档。'}</p>
    ${shelf.damaged?btn('damaged','下载受保护的旧档','soft'):''}
    <div class="row actions">${btn('export','导出存档','primary')}${btn('import','导入存档','soft')}
    <input type="file" id="load" hidden accept=".json,application/json"></div>
    <h3>另开一卷</h3><p>相同的种子和选择会重现相同的经历。新开或导入会将当前世界留作上一卷，只保留最近一份备份。</p>
    <div class="row"><input type="number" id="seed" min="0" max="4294967295" placeholder="留空则随机" aria-label="新世界种子">${btn('new','开启新世界','soft')}</div>
    ${shelf.prior()?'<p>'+btn('prior','与上一卷互换','link')+'</p>':''}
    <h3>重返旧日</h3><p>从指定日期继续，原来的进度会留在上一卷。</p>
    <p>${btn('fork','先看看另一条路 · 平行推演','link')}</p>
    <div class="row"><input id="rewind" type="number" value="${Math.max(1,day-1)}" min="1" max="${day}" aria-label="重返日期">${btn('rewind','回到这一天','soft')}</div>`
}
function guide() {
  return `<h2>在白龙渡上岸</h2>
    <p>旧祠下有一排木桩。裴野想攒三十两银子，买下一块不用求人的系船地。今早，他先倒贴了六文钱。</p>
    <div class="row actions">${btn('bell',game.w.bell?'再听铜铃':'听见铜铃','primary')}${btn('people','找个人物','soft')}${btn('year','翻阅年鉴','soft')}</div>
    <h3>一件小事，后来怎样了</h3>
    ${game.lives?`<p>在年鉴里推演一年，再翻命书。每个人都有自己的打算。捎去八文钱，受助人也许在一年后还记着。若曾经散伙，重逢时也可能有人不肯再签约。</p>`:'<p>此卷保留旧版规则。在存档匣另开一卷，便可查阅百人命书。</p>'}
    <p>平行推演从同一日出发，替一个人作两种选择。你可以先旁观后果，再决定是否接续其中一卷。</p>
    <div class="row actions">${game.lives?btn('fate','翻命书','soft'):''}${btn('fork','平行推演','soft')}</div>
    ${game.series?`<h3>盘一份家业</h3><p>扮演一位居民，翻到今日行动里的「经营与借贷」。买下当地产业，雇人做工或亲自生产，再把货卖出去。手头短缺时也能借钱，留心还款日。</p>
    <p>在世界实验室选中此人，查家底、交情和近来的心境变化。再看各地生活与六方声势怎样随年月推移。</p>${btn('lab','世界实验室','soft')}`:''}
    <h3>从一声铃响开始</h3><p>点地图右下角的铜铃，陪裴野听一桩心愿。每次选择花一天，退出后仍可接着走。</p>
    <h3>认路，认人</h3><p>地名旁的数字是当地人数，红色标出裴野或你扮演的人所在之处。点地名看居民与米价，滚轮或加减号缩放，拖动画面游览。点头像看交情、记忆和心愿，关注后在见闻里追踪。</p>
    <h3>让日子往前走</h3><p>点下一日或按空格推演，播放键可连续旁观。翻开详情或切到后台会暂停。每月三十日，四季共三百六十日，一卷最长一百年。</p>
    <h3>替一个人做主</h3><p>众生录里的一百位居民都能扮演。搜到唯一人选后，按回车查看小传。做营生、结交、出行或修堤会改变世界。直接推演时人物照常自行生活。</p>
    ${game.w.rules>=2 ? '<p>月底留出十顿饭钱，余钱的五分之一存进心愿积蓄。若还饿着，次日可取回积蓄补饭钱。人物小传里能查收支，势力志里能看各家替外人赈济的次数。</p><p>结缘后若起了嫌隙，两人可能写信解开误会，也可能分开。</p>' : ''}
    <h3>翻旧报，读话本</h3><p>点第几日打开年鉴，可整年推演，查看每月水位和大事。日报记录推演事实，话本据此演绎。可按日期查阅和下载。进度自动存在本机，存档页可重返旧日。按 Esc 收起窗口。</p>
    <p><small>在日报、话本或年鉴里，按左右方向键翻页。本卷为独立的架空支线，配角使用共用的写意头像。世界在本机运行，关闭后停在原日。</small></p>`
}
function closeModal() {
  stack.length = 0
  if ($('#dialog #toast')) document.body.append($('#toast'))
  dlg.close()
  dlg.innerHTML=''
}
function openPanel(type,arg='',focus='',replace=false,receipt=null) {
  pause()
  const current=top()
  if(current) {
    current.scroll=$('.inside').scrollTop
    current.returnTo=document.activeElement.dataset.do
    if(current.type==='people') current.query=$('#query').value
  }
  if(replace)stack.pop()
  if(stack.length>=40)stack.shift()
  stack.push({type,arg,focus,scroll:0,receipt})
  renderPanel()
}
function renderPanel() {
  if ($('#dialog #toast')) document.body.append($('#toast'))
  const page=top()
  const { type,arg,focus }=page
  const {w}=game
  let title,body,wide=false
  if(type==='lab') {
    title='世界实验室'
    wide=!!game.series
    body=game.series ? labView(game,page) : '<p>此卷继续沿用原有的规则。另开一卷后，可查看百人家业、人物关系与六方声势的变化。</p>'+btn('save','存档与新世界','primary')
  } else if(type==='fate') {
    title='人物命书'
    wide=!!game.lives
    body=game.lives ? fateView(game,page) : '<p>旧卷仍按原来的规则继续。新开一卷后，可以追踪每个人的打算、转折和结局。</p>'+btn('save','存档与新世界','primary')
  } else if(type==='fork') {
    title='平行推演'
    wide=true
    body=forkView(game,page)
  } else if(type==='people') {
    title='众生录'
    wide=true
    body=peopleView(game,page.group || 'all')
  } else if(type==='person') {
    title='人物小传'
    body=personView(game,get(w.people,arg))
  } else if(type==='place') {
    title='地方志'
    body=locationView(game,get(w.places,arg))
  } else if(type==='faction') {
    title=arg?get(w.factions,arg).name:'势力志'
    body=factionView(game,arg)
    wide=!arg
  } else if(type==='act') {
    title='今日行动'
    body=actionView(w,get(w.people,game.role))
  } else if(type==='event') {
    title='江湖见闻'
    const e=get(w.events,arg) || get(game.bells,arg) || w.people.flatMap(p=>p.memories).find(e=>e.id===arg) ||
      stack.slice().reverse().map(p=>p.source && get(p.source.events,arg)).find(Boolean)
    if(!e) throw new Error('这页旧闻已归档，请翻阅当日日报')
    body=eventView(w,e,page.receipt)
  } else if(type==='bell') {
    title='山门铜铃'
    body=bellView(w,game.bells)
  } else if(type==='year') {
    title='鹭江年鉴'
    body=yearView(game,Number(arg)||game.years.length)
  } else if(type==='help') {
    title='游玩指南'
    body=guide()
  } else if(type==='save') {
    title='存档与新世界'
    body=desk()
  } else if(type==='news'||type==='book') {
    page.day=Number(arg)||w.day
    title=type==='news'?'往期与今日':'话本阁'
    page.source=history(game,page.day)
    body=reading(page.source,w.day,type,page.day,focus)
  } else throw new Error('未找到这一页')
  dlg.className=wide?'wide':''
  dlg.innerHTML=`<div class="panel-head">${stack.length>1?tool('back','back','返回'):''}<h2 id="heading">${title}</h2>${tool('close','close','关闭')}</div><div class="inside scroll">${body}</div>`
  if(type==='people') {
    $('#query').value=page.query||''
    listPeople()
  }
  if(!dlg.open)dlg.showModal()
  else $('.panel-head .tool').focus({preventScroll:true})
  $('.inside').scrollTop=page.scroll
  if (page.returnTo) focusButton(dlg,page.returnTo)
  else if (type==='people' && !navigator.maxTouchPoints) $('#query').focus({preventScroll:true})
}
function listPeople() {
  const page=top()
  page.group=$('#group').value
  const rows=filterRoster(game,page.group,$('#query').value)
  $('#roster').innerHTML=roster(game.w,rows)
  $('#heading').textContent='众生录 · '+rows.length+' 位'
}
function clearError(input) {
  if (!input.hasAttribute('aria-invalid')) return
  document.getElementById(input.getAttribute('aria-errormessage'))?.remove()
  input.removeAttribute('aria-invalid')
  input.removeAttribute('aria-errormessage')
}
function invalid(input, text) {
  clearError(input)
  const hint=document.createElement('p')
  hint.id=input.id+'-error'
  hint.className='input-error'
  hint.setAttribute('role','alert')
  hint.textContent=text
  input.closest('.row,.issue').after(hint)
  input.setAttribute('aria-invalid','true')
  input.setAttribute('aria-errormessage',hint.id)
  input.focus()
  hint.scrollIntoView({block:'nearest'})
}
function chosenDay(selector) {
  const input=$(selector)
  const value=input.valueAsNumber
  if (!Number.isInteger(value)||value<1||value>game.w.day) {
    return invalid(input,'请输入 1 到 '+game.w.day+' 之间的整数日期。')
  }
  return value
}
async function handleFork(arg) {
  const page=top()
  if (page?.type!=='fork'||page.fork?.busy) return
  try {
    const branch=await forkAction(game,page,arg)
    if(page!==top())return
    if(branch)swap(branch)
    else renderPanel()
  } catch(err) {
    if(page===top())toast(err.message)
  }
}
function click(command) {
  const [cmd,arg,focus]=command.split(':')
  const {w}=game
  switch(cmd) {
    case 'close': closeModal();break
    case 'back': stack.pop();renderPanel();break
    case 'lab':openPanel('lab',arg||game.role||'pei',focus||'overview',top()?.type==='lab');break
    case 'fate':openPanel('fate',arg||game.role||'pei',focus,top()?.type==='fate');break
    case 'follow':{
      if(top()?.type!=='fate' || top().arg!==arg || w.day>=LIMIT)break
      closeModal()
      filter='day'
      progress(Math.min(360,LIMIT-w.day))
      openPanel('fate',arg,'plans~0')
      break
    }
    case 'fork':openPanel('fork',arg||game.role||'pei');break
    case 'forkdo':void handleFork(arg);break
    case 'map':case 'reset': zoom=1;x=y=0;frame();break
    case 'in': magnify(.25);break
    case 'out': magnify(-.25);break
    case 'filter': filter=arg;drawFeed(game,filter);focusButton($('#feed'),command);break
    case 'toggle': if(timer)pause();else run();break
    case 'speed': speed=speed===4?1:speed*2;if(timer){pause();run()}else clock();break
    case 'step':case 'fast':pause();filter='day';progress(cmd==='fast'?10:1);break
    case 'play':
      game.role=arg;store();closeModal();drawMap(game);frame();openPanel('act',arg);break
    case 'leave': game.role='';store();closeModal();paint();toast('回到旁观模式');break
    case 'choice':{
      const actor=get(w.people,game.role), money=actor.coins
      step(game,actor.id,arg)
      filter='day'
      store();closeModal();paint()
      const delta=actor.coins-money
      const item=w.events.find(e=>e.day===w.day && e.player)
      if(item)openPanel('event',item.id,'',false,{actor,delta,action:arg})
      break
    }
    case 'ring':
      step(game,'bell',arg)
      game.role='pei';filter='day'
      store();paint();closeModal();openPanel('bell');break
    case 'star':{
      const pos=game.stars.indexOf(arg)
      if(pos<0)game.stars.push(arg)
      else game.stars.splice(pos,1)
      store();drawFeed(game,filter)
      top().scroll=$('.inside').scrollTop
      top().returnTo=command
      renderPanel()
      break
    }
    case 'year':case 'news':case 'book':openPanel(cmd,arg,focus,top()?.type===cmd);break
    case 'skip':{
      const last=game.w.day
      closeModal()
      filter='day'
      progress(Number(arg))
      openPanel('year',Math.min(game.years.length, Math.ceil((last+Number(arg)/2)/360)))
      break
    }
    case 'jump':{
      const day=chosenDay('#page-day')
      if(day)openPanel(top().type,day,top().focus,true)
      break
    }
    case 'text':
      download((top().type==='book'?'鹭江话本':'万妖山日报')+'-第'+top().day+'日.txt',readingText(top().source,top().type,top().day,top().focus));break
    case 'export':download('万妖山-'+w.seed+'-第'+w.day+'日.save.json',pack(game));break
    case 'import':$('#load').click();break
    case 'new':{
      const input=$('#seed')
      if(!input.validity.valid)return invalid(input,'请填写 0 到 4294967295 的整数，留空则随机。')
      swap(start(input.value===''?crypto.getRandomValues(new Uint32Array(1))[0]:input.valueAsNumber))
      break
    }
    case 'prior':swap(restore(shelf.prior()));break
    case 'damaged':download('万妖山-旧档备份.json',shelf.damaged);break
    case 'rewind':{
      const day=chosenDay('#rewind')
      if(day)swap(rewind(game,day))
      break
    }
    case 'full':(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>toast('当前浏览器暂不支持全屏'));break
    default:openPanel(cmd,arg)
  }
}
document.addEventListener('click',e=>{
  if(e.target===dlg){closeModal();return}
  if (blockClick && scene.contains(e.target) && e.detail) { blockClick=false;return }
  const el=e.target.closest('[data-do]')
  if(el) {
    try {click(el.dataset.do)} catch (err) { toast(err.message); console.error(err) }
  }
})
dlg.addEventListener('cancel',e=>{ e.preventDefault();closeModal() })
dlg.addEventListener('input',e=>{
  clearError(e.target)
  if(e.target.id==='query') listPeople()
})
dlg.addEventListener('change',async e=>{
  const el=e.target
  if(el.id==='fate-person')click('fate:'+el.value)
  if(el.id==='lab-person'){
    click('lab:'+el.value+':'+top().focus)
    $('#lab-person')?.focus({preventScroll:true})
  }
  if(el.id.startsWith('fork-'))await handleFork('options')
  if(el.id==='group')listPeople()
  if(el.id==='focus')openPanel('book',top().day,el.value,true)
  if(el.id==='load'&&el.files[0]) {
    try {
      if(el.files[0].size>4000000) throw new Error('文件太大，请选择本游戏导出的存档')
      const text=await el.files[0].text()
      if(el.isConnected)swap(restore(text))
    } catch(err){ toast(err.message) }
    el.value=''
  }
})
document.addEventListener('visibilitychange',()=>{ if(document.hidden && timer)pause() })
document.addEventListener('keydown',e=>{
  if(e.isComposing||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return
  if(e.key==='Enter' && e.target.id==='query'){
    const matches=dlg.querySelectorAll('#roster .member')
    e.preventDefault()
    matches[0]?.focus()
    if(matches.length===1)matches[0].click()
  }
  if(e.key==='Enter' && e.target.id==='page-day'){e.preventDefault();$('#dialog [data-do="jump"]').click()}
  if(dlg.open && !e.target.matches('input,select,textarea') && ['ArrowLeft','ArrowRight'].includes(e.key)) {
    const arrows=dlg.querySelectorAll('.issue .tool')
    const button=arrows[e.key==='ArrowLeft'?0:1]
    if(button){ e.preventDefault();button.click() }
  }
  if(!dlg.open && e.code==='Space' && e.target===document.body){e.preventDefault();click('step')}
})
game=shelf.load()
$('#nav').innerHTML=nav()
$('#nav').classList.toggle('unsaved',!!shelf.issue)
if(shelf.issue)toast(shelf.issue)
paint()
