import { icon } from './icons.js'
import { choices } from './engine.js'
import { dateOf, LIMIT } from './session.js'
import { DAY_MS, MAX_DAYS } from './continuity.js'
import { bellScene } from './bell.js'
import { edition, chapter } from './story.js'

export const $ = selector => document.querySelector(selector)
export const get = (list, id) => list.find(row => row.id === id)
const join = (array, render) => array.map(render).join('')
const printDate = d => dateOf(d).year + ' · ' + dateOf(d).date
const marks = {
  ridge:[48,18], gorge:[15,26], reed:[79,34], town:[21,53], ferry:[48,51], kiln:[36,78], dye:[82,67]
}
const mainFaces = { pei:0, zhi:1, shi:2, shen:3, hu:4, fan:5, tao:6, jiang:10 }
function face(p) {
  if (!p) return `<span class="face landscape">${icon('map')}</span>`
  let i = mainFaces[p.id]
  if (i === undefined) {
    const fem = /娘|婆|嫂|姐|姨|姑|女|婶|妹|荷|兰|绣|香|珠|棠|莲|慧|锦|翠|菱|柳|霜|红|燕|穗|桃|花|月|小满/.test(p.name + p.role)
    i = p.age > 49 ? (fem ? 7 : 6) : fem ? (p.age > 30 ? 9 : 11) : p.age > 33 ? 10 : 8
    if (p.kind === '妖') {
      i = /鸟|鹤|鸦|鹭|燕|雁|鹊|鸬鹚|鹰|鹅|雀|鸭|鸥/.test(p.species) ? 14 :
        /狐|狸|貂|獾|猫|獭|犬|鼠/.test(p.species) ? 12 :
        /鱼|鲤|鳖|蟹|虾|蛇|鲫|蚌|螺|鲶|鲈|鲟|龟|莲|荷|藻/.test(p.species) ? 15 : 13
    }
  }
  return `<span class="face" aria-hidden="true" style="background-position:${i%4*100/3}% ${Math.floor(i/4)*100/3}%"></span>`
}
export const btn = (cmd, label, cls = '', attrs = '') => `<button type="button" class="${cls}" data-do="${cmd}" ${attrs}>${label}</button>`
export const tool = (cmd, name, title, cls = '') => btn(cmd, icon(name), 'tool ' + cls, `title="${title}" aria-label="${title}"`)
const section = (name, extra='') => `<h3>${name}${extra}</h3>`
const link = (cmd, text) => btn(cmd, text, 'link')
const empty = message => `<p class="empty">${message}</p>`
const meter = (n, style = '') => `<meter class="${style}" min="0" max="100" value="${n}">${n}</meter>`
const badge = (a, b) => `<span class="metric"><small>${a}</small><b>${b}</b></span>`
const personLink = p => btn('person:'+p.id, face(p) + p.name, 'person-link')
const region = (w, id) => get(w.places, id).name
const whereabouts = (w,p) => region(w, p.place) + ' · ' + p.role
const mood = kind => ({ 纷争:'rust', 势力:'rust', 交游:'jade', 生计:'jade', 情缘:'plum', 奇遇:'violet', 心愿:'plum', 山水:'blue' }[kind] || 'blue')
const sorted = events => [...events].sort((a,b) => b.day - a.day || Number(!!b.player) - Number(!!a.player) || b.weight - a.weight)
const heading = e => `<em class="kind ${mood(e.kind)}">${e.kind}</em>${e.player ? '<em class="kind rust">亲历</em>' : ''}`
const finalNotice = () => '<p>百年卷终。仍可翻阅旧闻、导出存档，或重返旧日继续游历。</p>' + btn('save','存档与新世界','primary')

export function nav() {
  const tabs = [['map','山河图'],['people','众生录'],['faction','势力志'],['news','万妖山日报'],['book','话本阁']]
  return `<div class="brand"><span>万妖山</span><i>归山</i></div>
  <nav>${join(tabs, ([id, name]) => btn(id, icon(id) + name, id === 'map' ? 'on' : ''))}</nav>
  <div class="tools">${tool('save','save','存档与新世界')}${tool('help','help','游玩指南')}${document.fullscreenEnabled ? tool('full','expand','切换全屏') : ''}</div>`
}

export function drawMap(game) {
  const { w, role } = game
  const p = get(w.people, role || 'pei')
  const done = w.day >= LIMIT
  const { date, season, year } = dateOf(w.day)
  const sky = /雨|雪/.test(w.weather) ? 'rain' : /晴|酷暑/.test(w.weather) ? 'sun' : 'cloud'
  $('#map').dataset.weather = w.weather
  $('#pins').innerHTML = join(w.places, loc => {
    const [x,y] = marks[loc.id]
    const count = w.people.filter(o => o.place === loc.id).length
    return btn('place:' + loc.id,
      `<span>${loc.name}<small>${count}</small></span><i></i>`, 'mark ' + (loc.id === p.place ? 'here' : ''),
      `style="left:${x}%;top:${y}%" aria-label="${loc.name}，${count} 位居民"`)
  })
  $('#hud').innerHTML = `<div class="calendar">
    <span class="season">${season}</span><div><strong>${year}　${date}</strong>
    <span>${icon(sky)}${w.weather}<i></i>${icon('wave')}水位 ${w.water}</span></div></div>
    <div class="zoom">${tool('in','plus','放大地图')}${tool('out','minus','缩小地图')}${tool('reset','compass','地图归位')}</div>
    <div class="avatar-dock">${btn('person:'+p.id,face(p),'portrait',`aria-label="查看${p.name}"`)}
    ${btn(done ? 'person:'+p.id : role ? 'act:'+role : 'play:pei', `<span><small>${role ? p.name + ' · ' + region(w,p.place) : '旁观模式'}</small><strong>${done ? '人物小传' : role ? '今日行动' : '扮演裴野'}${icon('right')}</strong></span>`, 'enter')}
    ${role ? tool('leave','eye','回到旁观模式') : ''}</div>
    ${btn('bell',`<span>${icon('bell')}</span><b>${w.bell?.ending ? '铃声余韵' : w.bell ? '再听铜铃' : '听见铜铃'}</b>`,'bell')}`
}

export function timeline(w, events, today = false) {
  return join(events, e => {
    const lead = get(w.people, e.actors[0])
    const place = region(w,e.place)
    const note = today ? place : `第${e.day}日 · ${place}`
    return `<div class="event">
      ${btn(lead ? 'person:'+lead.id : 'place:'+e.place, face(lead), 'portrait', `aria-label="查看${lead?.name ?? place}"`)}
      ${btn('event:'+e.id, `<span class="meta">${heading(e)}<small>${note}</small></span><strong>${e.title}</strong><span class="excerpt">${e.text}</span>`, 'excerpt-link')}
    </div>`
  })
}

export function drawFeed(game, filter, clock) {
  const { w, stars } = game
  const events = sorted(w.events.filter(e => filter === 'day' ? e.day === w.day :
    filter === 'stars' ? e.actors.some(id => stars.includes(id)) : e.player))
  const journal = clock?.receipt ? link('journal','归山札记') : link('save', clock?.enabled ? '续演已开' : '离线续演')
  $('#feed').innerHTML = `<div class="feed-title"><h2>${icon('quill')}江湖见闻</h2>
    <div class="feed-links">${journal}${btn('news','读日报'+icon('right'),'link')}</div></div>
  <div class="tabs">${join([['day','今日'],['stars','关注'],['mine','亲历']], ([id,name]) => btn('filter:'+id,name+(filter===id?' '+events.length:''),filter===id?'on':'','aria-pressed="'+(filter===id)+'"'))}</div>
  <div class="scroll stream">${filter==='day'?'':'<small class="range">近 45 日</small>'}
    ${timeline(w,events,filter==='day') || (filter==='stars' ? empty('还没收到关注的人的消息。') + btn('people','去众生录看看','soft') :
    w.day>=LIMIT ? empty('近 45 日没有亲历，可翻阅年鉴查找往事。') + btn('year','翻阅年鉴','soft') :
    empty('扮演一位居民，亲手做个决定，这里就会记下你的故事。') + btn('play:pei','扮演裴野','soft'))}</div>`
}

export function awayControls({clock, issue}, day) {
  const { enabled, carry, receipt } = clock
  const label = enabled ? '关闭续演' : '开启离线续演'
  const button = btn('away',label,enabled?'soft':'primary',`aria-pressed="${enabled}" ${issue||day>=LIMIT?'disabled':''}`)
  const status = day >= LIMIT ? '百年卷终' : enabled ? '已开启' : '已关闭'
  return `<section class="away">
    <h3>离线续演<small>${status}</small></h3>
    <p>关闭页面或切到后台后，现实每 ${DAY_MS/60000} 分钟，山中过一日。回来时再推演，一次最多 ${MAX_DAYS} 日。零头会累积，超出上限的时间不留。</p>
    <p><small>仅本机此卷有效。关闭续演会清掉零头。换卷需重新开启。回来可读归山札记，继续过日前能撤回一次。</small></p>
    <div class="row">${button}${receipt?link('journal','翻开归山札记'):''}
      ${enabled&&carry?'<small>已攒 '+Math.floor(carry/60000)+' 分钟</small>':''}</div>
  </section>`
}

export function journalView(note, receipt) {
  const { lead, other, summary, person, spot, pocket, market, title, excerpt, focus } = note
  const { from, to, capped } = receipt
  const reason = to === LIMIT ? '百年卷终，鹭江停在这一日。' : capped ? '已补足三十日，多出的时间不再计入。' : ''
  return `<article class="journal">
    <div class="journey"><small>第 ${from} 日离山　·　第 ${to} 日归来</small>
      <h2>${lead.title}</h2><p>${summary}${reason}</p></div>
    <h3>${spot.name}来报 ${link('news:'+lead.day,'第 '+lead.day+' 日日报')}</h3>
    <p class="passage">${lead.text}</p>
    <div class="row actions">${btn('copy-journal','复制札记','primary')}${btn('download-journal','存为文字','soft')}
      ${link('undo-away','撤回至第 '+from+' 日')}</div>
    <small>仅能撤回最近一次续演，继续过日或换卷后失效。上一卷不受影响。</small>
    <div id="postcard"></div>
    <div class="journal-ledger">${personLink(person)}<p>${pocket}</p>
      ${link('place:'+spot.id,'去'+spot.name+'看账')}<p>${market}</p></div>
    ${other ? '<h3>别处的消息</h3>'+link('event:'+other.id,'第 '+other.day+' 日 · '+other.title)+'<p>'+other.text+'</p>' : ''}
    <h3>话本节选<small>据当日见闻演绎</small></h3>
    <div class="story"><h2>${title}</h2>${join(excerpt,p=>'<p>'+p+'</p>')}</div>
    <div class="row actions">${btn('book:'+lead.day+':'+(focus||''),'读完这篇','soft')}${link('close','回到山河图')}</div>
  </article>`
}

export function drawClock(w, playing, speed) {
  if (w.day >= LIMIT) {
    $('#clock').innerHTML = `<div class="time finished">${btn('year','第 '+w.day+' 日'+icon('right'),'year-link','title="翻开鹭江年鉴"')}<b>百年卷终</b></div>
      ${btn('save','存档与新世界','primary')}`
    return
  }
  $('#clock').innerHTML = `<div class="time">${btn('year','第 '+w.day+' 日'+icon('right'),'year-link','title="翻开鹭江年鉴"')}<span>${playing?'推演中':'已暂停'}</span>
    ${btn('year','鹭江年鉴','link year-open')}
    ${btn('fast','快进 '+Math.min(10,LIMIT-w.day)+' 日','link')}</div>
  <div class="control">${tool('toggle',playing?'pause':'play',playing?'暂停推演':'自动推演')}
    ${btn('speed',speed+'×','speed','title="切换推演速度" aria-label="切换推演速度"')}
    ${btn('step','下一日'+icon('next'),'primary')}</div>`
}

export function roster(w, list) {
  return join(list, p => btn('person:'+p.id,`${face(p)}<span><b>${p.name}</b><small>${whereabouts(w,p)}</small></span>
    <em class="kind ${p.kind === '妖' ? 'rust':'jade'}">${p.kind}</em>`,'member')) || empty('没有找到相符的人物。')
}

export function peopleView(game, group) {
  const { w } = game
  return `<div class="bar"><label class="search">${icon('search')}<input id="query" placeholder="搜姓名、营生、原身或地点" aria-label="搜索人物"></label>
    <select id="group" aria-label="按类别筛选">${join([['all','全部众生'],['stars','我的关注'],['人','凡人'],['妖','山妖水灵'],...w.factions.map(f=>[f.id,f.name])],
    ([id,t])=>`<option value="${id}" ${id===group?'selected':''}>${t}</option>`)}</select></div>
    <div class="roster" id="roster"></div>`
}

export function filterRoster(game, group, query) {
  const {w, stars} = game
  return w.people.filter(p => (group==='all' || p.faction===group || p.kind===group || (group==='stars' && stars.includes(p.id))) &&
    [p.name, p.role, p.species, region(w,p.place), p.id==='shi'?'石头':''].some(s=>s.includes(query.trim())))
}

export function personView(game, p) {
  const { w, role, stars } = game
  const starred = stars.includes(p.id)
  const bonds = Object.entries(p.relations).sort((a,b) => Math.abs(b[1])-Math.abs(a[1]))
  return `<div class="profile">${face(p)}<div><h2>${p.name}
    ${btn('star:'+p.id,icon('star')+(starred?'已关注':'关注'),'star '+(starred?'lit':''),'aria-pressed="'+starred+'"')}</h2>
    <p>${p.age} 岁 · ${p.kind==='人'?'人':p.species+'妖'} · ${p.role} · ${p.trait}</p>
    <div class="row">${link('place:'+p.place,icon('pin')+region(w,p.place))}${link('faction:'+p.faction, get(w.factions,p.faction).name)}<small>${p.coins} 文</small></div></div></div>
    <p>${p.bio}</p>
    <div class="row actions">${w.day>=LIMIT ? '' : btn((role===p.id?'act:':'play:')+p.id,role===p.id?'今日行动':'扮演'+p.name,'primary')}
    ${btn('book:'+w.day+':'+p.id,'读人物话本','soft')}${role===p.id?link('leave','回到旁观'):''}</div>
    <div class="wish">${section('心愿',`<small>${p.wishes ? '已获资助 '+p.wishes+' 回 · ' : ''}进度 ${Math.min(100,p.progress)}%</small>`)}
    ${p.goal}${meter(p.progress)}
    ${w.rules===2 ? `<small class="ledger">心愿积蓄 ${p.invested} 文，曾取回 ${p.drawn??0} 文买粮。
      ${w.day>1?'当日存入 '+p.lastInvestment+' 文，生活开支 '+p.outlay+' 文，饭钱另计。':''}</small>` : ''}
    <details><summary>藏在心里的事</summary>${p.secret}。</details></div>
    ${section('交情', '<small>从疏远到亲近，范围为 −100 到 100</small>')}
    <div class="ties">${join(bonds,([id,n]) => {
      const other = get(w.people,id)
      const tie = [(id===p.ally?'盟友':''),(id===p.partner?'结缘':'')].filter(Boolean).join(' · ')
      return btn('person:'+id,face(other)+`<span>${other.name}<small>${tie || other.role}</small></span><b class="${n<0?'red':''}">${n>0?'+':''}${n}</b>`,'member')
    }) || empty('初到此地，还没有结识故人。')}</div>
    ${section('旧事', '<small>最近十二段记忆</small>')}
    ${timeline(w,[...p.memories].reverse()) || empty('今日无事，正好偷个闲。')}`
}

export function locationView({w, role}, loc) {
  const [x,y] = marks[loc.id]
  const group = w.people.filter(p=>p.place===loc.id)
  const move = w.day<LIMIT && role && choices(w,role).find(a=>a.id==='move-'+loc.id)
  return `<div class="vista" style="background-position:${x}% ${y}%"><strong>${loc.name}</strong></div>
    <p>${loc.desc}</p>
    <div class="metrics">${badge('存粮',loc.food+' 份')}${badge('粮价',loc.price+' 文')}${badge('繁荣',loc.prosperity)}${badge('堤防',loc.levee)}</div>
    <div class="row roads"><small>相邻</small>${join(loc.roads,id=>link('place:'+id, region(w,id)))}</div>
    ${move?btn('choice:'+move.id,get(w.people,role).name+' · '+move.label+'（一日）','primary'):''}
    ${section('此地众生', '<small>'+group.length+' 位</small>')}<div class="roster">${roster(w,group)}</div>
    ${section('近闻')}${timeline(w,sorted(w.events.filter(e=>e.place===loc.id)).slice(0,4))}`
}

export function factionView({w},id) {
  const rows = [...w.factions].sort((a,b)=>b.power-a.power)
  if (!id) return `<p class="intro">六方在鹭江谋生。商路、粮价和水情变了，各家的声势也跟着涨落。</p>
    <div class="houses">${join(rows,org=>btn('faction:'+org.id,
      `<div class="house-title">${icon('faction')}${org.name}${icon('right')}</div><p>${org.desc}</p>
      <small>公账 ${org.coins} 文　声势 ${org.power}${w.rules===2?'<br>替其他势力赈济 '+(org.relief??0)+' 次':''}</small>${meter(org.power)}`,'house'))}</div>`
  const f = get(w.factions,id)
  const list = w.people.filter(p=>p.faction===id)
  return `<p>${f.desc}</p><div class="metrics">${badge('声势',f.power)}${badge('公账',f.coins+' 文')}${badge('成员',list.length+' 位')}</div>
    ${w.rules===2?'<small class="ledger">迄今替其他势力赈济 '+(f.relief??0)+' 次。</small>':''}
    ${section('同道')}<div class="roster">${roster(w,list)}</div>
    ${section('成员近闻')}${timeline(w,sorted(w.events.filter(e=>e.actors.some(a=>list.some(p=>p.id===a)))).slice(0,5))}`
}

export function eventView(w, e, receipt) {
  let result = ''
  if (receipt) {
    const { actor, delta, action } = receipt
    const repeat = action === 'work' || action === 'repair'
    const label = action === 'work' ? '再做一趟' : '再修一次堤'
    result = `<div class="receipt"><strong>${actor.name} · 当日收支 ${delta>0?'+':''}${delta} 文</strong>
      <small>现有 ${actor.coins} 文 · ${region(w,actor.place)}</small>
      ${actor.lastInvestment ? '<small>当日存入心愿积蓄 '+actor.lastInvestment+' 文。</small>' : ''}
      ${w.day >= LIMIT ? finalNotice() : `<div class="row">
        ${repeat ? btn('choice:'+action,label+'（一日）','primary') : ''}
        ${btn('act:'+actor.id,repeat ? '换个行动' : '继续行动',repeat ? 'soft' : 'primary')}</div>`}</div>`
  }
  return `<div class="row">${heading(e)}<small>第 ${e.day} 日 · ${e.weather}</small>${link('place:'+e.place,region(w,e.place))}</div>
    <h2 class="headline">${e.title}</h2><p class="passage">${e.text}</p>${result}
    <div class="row">${join(e.actors,id=>personLink(get(w.people,id)))}</div>
    <div class="row actions">${btn('news:'+e.day,'翻阅当日日报','soft')}${btn('book:'+e.day+':'+(e.actors[0] || ''),'读当日话本','soft')}</div>`
}

function options(list, type) {
  return `<div class="options">${join(list,o=>btn(type+':'+o.id,`<b>${o.label}</b><span>${o.detail}</span>${icon('right')}`,'option'))}</div>`
}
export function actionView(w, p) {
  const list = choices(w,p.id)
  return `<div class="row">${personLink(p)}<small>${region(w,p.place)} · ${p.coins} 文</small>${link('leave','退出扮演')}</div>
    <p>${p.goal}。<br><small>选择一次行动，众生随你度过一日。直接推演会让人物自行决定。</small></p>
    ${options(list.filter(a=>!a.id.startsWith('move-')),'choice')}
    ${section('动身远行')}${options(list.filter(a=>a.id.startsWith('move-')),'choice')}`
}

export function bellView(w,bells) {
  const b = bellScene(w)
  return `<div class="story bell-story"><small>裴野 · ${b.ending?'终章':'铜铃支线'}</small>
    <h2>${b.title}</h2>${join(b.text.split('\n').filter(Boolean),s=>'<p>'+s+'</p>')}</div>
    ${b.ending ? btn('close','回到鹭江','primary') : w.day>=LIMIT ? finalNotice() : '<p><small>选定后将扮演裴野，度过一日。随时可回山河图，稍后续听。</small></p>'+options(b.options,'ring')}
    ${w.bell ? section('听铃往事') + timeline(w,[...bells].reverse()) : ''}`
}

export function yearView(game, number) {
  const record = game.years[number-1]
  const end = game.years.length
  const remaining = LIMIT - game.w.day
  const periods = [...new Set([30,90,360].map(n => Math.min(n,remaining)))]
  return `<div class="issue year-line">
    ${btn('year:'+(number-1),icon('back'),'tool','aria-label="上一年" '+(number===1?'disabled':''))}
    <h2>第 ${number} 年</h2>
    ${btn('year:'+(number+1),icon('right'),'tool','aria-label="下一年" '+(number===end?'disabled':''))}
    <small>${record.days} 日，共 ${record.count.toLocaleString('zh-CN')} 则见闻</small>
    </div>
    <div class="metrics">${badge('合伙',record.pact+' 次')}${badge('背约',record.breach+' 次')}${badge('结缘',record.love+' 对')}${badge('亲历',record.player+' 次')}</div>
    ${section('水情与大事','<small>点开各月要闻，查阅当日日报</small>')}
    <div class="months">${join(record.months,({low, high, event:e}, i) =>
       btn('news:'+e.day,`<b>${i+1}月</b><span class="river">水位 ${low===high?low:low+'–'+high}
       <span><i style="left:${low}%;width:${high-low}%"></i></span></span>
       <span class="month-event">${e.title}</span>${icon('right')}`,'month')
    )}</div>
    ${remaining ? section('推演山河')+'<p><small>从第 '+game.w.day+' 日继续旁观，人物自行生活。当前世界会随之推进。</small></p>'+
    '<div class="row">'+join(periods,n=>btn('skip:'+n,'推演 '+n+' 日','soft'))+'</div>' : finalNotice()}`
}

export function reading(w, lastDay, mode, day, focus = '') {
  const prev = day>1, next = day<lastDay
  const switchTo = mode==='news'?'book':'news'
  const controls = `<div class="issue">
    ${btn(mode+':'+(day-1)+':'+focus,icon('back'),'tool', 'aria-label="上一日" '+(prev?'':'disabled'))}
    <label>第 <input type="number" id="page-day" aria-label="查阅日期" value="${day}" min="1" max="${lastDay}"> 日</label>
    ${btn(mode+':'+(day+1)+':'+focus,icon('right'),'tool', 'aria-label="后一日" '+(next?'':'disabled'))}
    ${btn('jump','翻至','soft')}
    ${link(switchTo+':'+day,mode==='news'?'读当日话本':'对照日报')}</div>`
  if(mode === 'news') {
    const paper = edition(w,day)
    return controls + `<div class="paper"><div>${printDate(day)}　鹭江两岸</div>
      <h2>万妖山日报</h2>
      <small>${join(paper.columns,c=>c.text+' ')}</small>
      <h3>${paper.headline}</h3><p>${paper.lead}</p>
      <div class="row">${join(paper.items[0].actors,id=>personLink(get(w.people,id)))}</div></div>
      ${section('各地来报')}${timeline(w,paper.items.slice(1),true)}
      ${btn('text',icon('download')+'保存这期日报','soft')}`
  }
  const story = chapter(w,day,focus || null)
  const featured = new Set(w.events.filter(e=>e.day===day).flatMap(e=>e.actors))
  if(focus) featured.add(focus)
  return controls + `<div class="row byline"><small>${printDate(day)}</small><select aria-label="话本主角" id="focus"><option value="">当日要闻</option>${join([...featured],id=>`<option value="${id}" ${id===focus?'selected':''}>${get(w.people,id).name}</option>`)}</select></div>
    <article class="story"><h2>${story.title}</h2>${join(story.paragraphs,s=>'<p>'+s+'</p>')}</article>
    ${story.events.length ? btn('text',icon('download')+'保存话本','soft') + section('本篇取材', '<small>对白与场景为演绎</small>')+timeline(w,story.events) : ''}`
}

export function readingText(w,mode,day,focus) {
  if (mode==='news') {
    const {columns,items} = edition(w,day)
    return ['万妖山日报　'+printDate(day),...columns.map(c=>c.title+'　'+c.text),...items.map(e=>region(w,e.place)+' · '+e.title+'\n'+e.text)].join('\n\n')
  }
  const story=chapter(w,day,focus)
  return [story.title,printDate(day),...story.paragraphs,'取材记录',...story.events.map(e=>'第'+e.day+'日　'+e.title)].join('\n\n')
}
