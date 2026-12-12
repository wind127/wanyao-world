import { bookValue, classOf } from './commerce.js'
import { LIMIT } from './session.js'
import { capture, tiers } from './trend.js'
import { btn, face } from './views.js'

export { capture }

const tabs = { overview:'财富分布', network:'关系网', estate:'家业', power:'势力消长' }
const pigments = ['#aa6942','#388579','#24616b','#9d392c','#80608a','#6f7534']
const traits = { duty:'重义', fear:'惧失', ambition:'求进', resolve:'执念' }
const kinds = { shop:'铺子', land:'田地', boat:'船只' }
const fmt = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:1})
const num = n => fmt.format(n)
const signed = n => (n>0?'+':'') + num(n)
const find = (list,id) => list.find(p=>p.id===id)
const each = (list,fn) => list.map(fn).join('')
const label = (w,id) => find(w.people,id)?.name ?? '无'
const go = (id,view) => 'lab:'+id+':'+view
const name = (w,id) => find(w.places,id).name
const link = (cmd,text) => btn(cmd,text,'link')
const hint = text => '<small class="lab-hint">'+text+'</small>'
const value = (key,text) => '<div><small>'+key+'</small><strong>'+text+'</strong></div>'
const svg = (width,height,title,content,cls='') =>
  `<svg class="${cls}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${title}"><title>${title}</title>${content}</svg>`
const text = (x,y,str,anchor='middle') => `<text x="${x}" y="${y}" text-anchor="${anchor}">${str}</text>`
const grid = (x1,x2,y) => `<line x1="${x1}" x2="${x2}" y1="${y}" y2="${y}" class="lab-grid"/>`

export function distribution(w) {
  const rows = w.people.map(p=>({ id:p.id, name:p.name, tier:classOf(p), net:bookValue(w,p) }))
    .sort((a,b)=>a.net-b.net)
  const n = rows.length
  const total = rows.reduce((sum,p)=>sum+p.net,0)
  const median = n ? (rows[Math.floor((n-1)/2)].net+rows[Math.floor(n/2)].net)/2 : 0
  const top = rows.slice(-10).reduce((sum,p)=>sum+p.net,0)
  return { rows, total, median, top }
}

// All bars share an honest zero, including insolvent households. Never
// smooth the extreme tail or peg the rightmost person to an invented cap.
function skyline(rows,p) {
  const max = Math.max(1,rows.at(-1).net), min = Math.min(0,rows[0].net)
  const y = n => 14 + 166*(max-n)/(max-min)
  const width = 463 / rows.length
  const zero = y(0)
  const bars = each(rows,(r,i)=>{
    const top = y(r.net)
    const x = 60+i*width
    const line = `<rect x="${x}" y="${Math.min(top,zero)}" width="${width*.78}" height="${Math.abs(top-zero)}" fill="${pigments[tiers.indexOf(r.tier)]}"><title>${r.name} · ${num(r.net)} 文</title></rect>`
    return r.id===p.id ? line+`<circle cx="${x+width*.39}" cy="${top}" r="5" fill="#982f22" stroke="#fff9ec" stroke-width="1.5"/>` : line
  })
  const ticks = [max,0]
  if (zero>94) ticks.splice(1,0,Math.round(max/2))
  if (zero<157) ticks.push(min)
  return svg(534,214,'按净值排序，每条代表一人，圆点标出'+p.name,
    each([...new Set(ticks)],n=>grid(58,525,y(n))+text(53,y(n)+5,num(n),'end'))+
    bars+text(60,207,'净值最低','start')+text(523,207,'净值最高','end'),'lab-chart lab-skyline')
}

function census(w) {
  const n = w.people.length
  let offset = 0
  const classes = tiers.map((tier,i)=>({tier,people:w.people.filter(p=>classOf(p)===tier),color:pigments[i]}))
  const ring = each(classes,({people,tier,color})=>{
    const share=100*people.length/n
    const wedge=`<circle cx="60" cy="60" r="49" pathLength="100" fill="none" stroke="${color}" stroke-width="15" stroke-dasharray="${share} ${100-share}" stroke-dashoffset="${-offset}" transform="rotate(-90 60 60)"><title>${tier} ${people.length} 人</title></circle>`
    offset+=share
    return share ? wedge : ''
  })
  return `<div class="lab-census">${svg(120,120,'四种阶层的人数占比',ring+text(60,62,n)+text(60,79,'居民'),'lab-ring')}
    <div>${each(classes,({people,tier,color})=>`<div><i style="--tone:${color}"></i>${tier}<b>${people.length} 人</b></div>`)}</div></div>`
}

function major(w) {
  const rank = e => e.weight + (e.player ? 4 : 0) +
    (['bankrupt','default'].includes(e.deal?.type) || e.tag==='echo' ? 3 : 0)
  const taken = new Set()
  const events = [...w.events].sort((a,b)=>rank(b)-rank(a)||b.day-a.day)
    .filter(e=>{
      if(taken.has(e.day)) return false
      taken.add(e.day)
      return true
    }).slice(0,4).sort((a,b)=>b.day-a.day)
  return `<h3>近来大事<small>点开查阅当日日报</small></h3><div class="lab-news">${each(events,e=>
    btn('news:'+e.day,`<small>第 ${e.day} 日 · ${name(w,e.place)}</small><b>${e.title}</b>`,'lab-story'))}</div>`
}

function overview(w,p) {
  const { rows,total,median,top }=distribution(w)
  const index=rows.findIndex(r=>r.id===p.id)
  const { stats } = w.market
  return `<div class="lab-numbers">
    ${value('全体净值 · 文',num(total))}${value('中位数 · 文',num(median))}
    ${value('前十人合计 · 文',num(top))}${value('产业成交 · 次',num(stats.sales))}</div>
    <div class="lab-split">
      <section><h3>百人家底<small>单位为文</small></h3>
        ${skyline(rows,p)}
        <div class="lab-key"><span>●</span>${link(go(p.id,'estate'),p.name+' · '+num(rows[index].net)+' 文')}<small>每根柱代表一人</small></div></section>
      <section><h3>阶层分布</h3>${census(w)}
        ${hint('阶层按在手钱、负债与产业规模划分。心愿积蓄计入净值，不参与分层。')}</section>
    </div>
    ${hint('净值为现钱、心愿积蓄、产业现价和应收款之和，扣除应还款。存货已计入产业现价。')}
    ${major(w)}
    <details><summary>按净值查阅全部居民</summary><div class="lab-roster">${each([...rows].reverse(),r=>
      btn(go(r.id,'estate'),`<b>${r.name}</b><small>${r.tier} · ${num(r.net)} 文</small>`,'lab-record'))}</div></details>`
}

export function connections(w,p) {
  const known = new Map((p.network??[]).map(edge=>[edge.id,edge]))
  const out = []
  for(const q of w.people) {
    if(p.id===q.id) continue
    const labels = [q.id===p.partner?'伴侣':'', q.id===p.ally?'合伙':'', known.get(q.id)?.label].filter(Boolean)
    const score = p.relations[q.id] ?? 0
    if(!labels.length && !score && !q.relations[p.id]) continue
    out.push({ person:q, labels, score, back:q.relations[p.id]??0 })
  }
  return out.sort((a,b)=>b.labels.length-a.labels.length || Math.abs(b.score)-Math.abs(a.score))
}

const points = [[50,14],[84,31],[84,69],[50,86],[16,69],[16,31]]
function web(p,edges) {
  const selected = edges.slice(0,points.length)
  const wires = each(selected,({score},i)=>{
    const [x,y] = points[i]
    return `<line x1="50" y1="50" x2="${x}" y2="${y}" stroke="${score<0?'#a53d25':'#35796f'}" stroke-width="${1.2+Math.abs(score)/45}" ${score<0?'stroke-dasharray="5 4"':''} vector-effect="non-scaling-stroke"/>`
  })
  const links = each(selected,({person:q,labels,score},i)=>{
    const [x,y] = points[i]
    const subject = labels[0] || (score<0?'旧怨':'相识')
    return btn(go(q.id,'network'),face(q)+`<b>${q.name}</b><small>${subject} ${signed(score)}</small>`,
      'lab-node'+(score<0?' lab-rival':''), `style="left:${x}%;top:${y}%" aria-label="查看${q.name}的关系网，${subject}，交情${signed(score)}"`)
  })
  return `<div class="lab-web"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <ellipse cx="50" cy="50" rx="39" ry="37" fill="none" stroke="#a787535a" stroke-width=".3" stroke-dasharray="1 1"/>
    ${wires}</svg>${links}${btn('person:'+p.id,face(p)+'<b>'+p.name+'</b>','lab-center')}</div>`
}

function identity(w,p) {
  return `<div class="lab-identity">${face(p)}<div><h2>${p.name}<em>${classOf(p)}</em></h2>
    <small>${name(w,p.place)} · ${p.role} · ${p.trait}</small></div></div>`
}

function mind(w,p) {
  const shifts = (p.turns??[]).slice(-3).reverse()
  const ripples = (p.ripples??[]).slice(-3).reverse()
  return `<section>${identity(w,p)}<div class="lab-mind">${each(Object.entries(traits),([key,title])=>
    `<div>${title}<meter min="0" max="100" value="${p.mind[key]}" aria-label="${title}"></meter><b>${p.mind[key]}</b></div>`)}</div>
    ${shifts.length ? '<h3>性情转折</h3>'+each(shifts,e=>`<p>${link('news:'+e.day,'第 '+e.day+' 日')}　${traits[e.key]||e.key} ${e.before} → ${e.after}<br>${e.reason}</p>`) :
      hint('四项取值为 0 至 100。还没有记下性情转折。')}
    ${ripples.length ? '<h3>传来的口碑</h3>'+each(ripples,e=>`<p>${link('news:'+e.day,'第 '+e.day+' 日')}　听${link(go(e.via,'network'),label(w,e.via))}提起${link(go(e.target,'network'),label(w,e.target))}，搭伙意愿 ${signed(e.delta)}<br>${e.reason}</p>`) : ''}
  </section>`
}

function network(w,p) {
  const edges = connections(w,p)
  return `<div class="lab-split lab-relations"><section>
    <h3>${p.name}的往来<small>点头像换人</small></h3>
    ${web(p,edges)}${hint('实线表示交情非负，虚线表示有隙。先列亲友与师徒等，再按交情深浅选取，最多六人。')}
    </section>${mind(w,p)}</div>
    <h3>彼此的交情<small>前为${p.name}的看法，后为对方的看法</small></h3>
    <div class="lab-roster">${each(edges,e=>btn(go(e.person.id,'network'),
      `<b>${e.person.name}</b><small>${e.labels.join(' · ')}</small><span>${signed(e.score)} / ${signed(e.back)}</span>`,'lab-record'))}</div>`
}

function estate(w,p,role) {
  const assets = w.market.assets.filter(a=>a.owner===p.id)
  const loans = w.market.loans.filter(l=>l.lender===p.id||l.borrower===p.id)
  const lent = loans.filter(l=>l.lender===p.id).reduce((n,l)=>n+l.amount,0)
  const owed = loans.filter(l=>l.borrower===p.id).reduce((n,l)=>n+l.amount,0)
  const closed = w.market.ledger.filter(l=>l.lender===p.id||l.borrower===p.id).reverse()
  const holdings = assets.reduce((n,a)=>n+a.price,0)
  const { stats } = w.market
  return `<div class="lab-balance">${identity(w,p)}${value('个人净值 · 文',num(bookValue(w,p)))}</div>
    <div class="lab-numbers lab-ledger">${each([['现钱',p.coins],['心愿积蓄',p.invested],['产业',holdings],['应收',lent],['应还',owed]],([k,n])=>value(k,num(n)))}</div>
    ${hint('账目以文计，应收与应还均含利息。产业现价包含存货，心愿积蓄不用于抵债。')}
    ${p.insolventUntil>w.day?'<p>正在破产限制期。第 '+p.insolventUntil+' 日起可重新借款。</p>':''}
    <h3>名下产业<small>${assets.length} 处</small>
      ${w.day<LIMIT?link((role===p.id?'act:':'play:')+p.id,role===p.id?'今日行动':'扮演'+p.name):''}</h3>
    <div class="lab-assets">${each(assets,a=>`<article data-asset="${a.id}"><b>${a.name}</b><strong>${num(a.price)} 文</strong>
      <small>${name(w,a.place)} · ${kinds[a.kind]} · 存货 ${a.stock} 份</small>
      ${a.worker && a.worked?'<small>第 '+a.worked+' 日请'+label(w,a.worker)+'帮过工</small>':''}</article>`) || hint('暂未置产。可以去有产业的地方做工或买卖。')}</div>
    <h3>未结借据</h3>${each(loans,l=>{
      const incoming=l.lender===p.id
      const other=incoming?l.borrower:l.lender
      return `<div class="lab-note">${link(go(other,'estate'),label(w,other))}　${incoming?'应收':'应还'} ${l.amount} 文<small>本金 ${l.principal} 文 · 第 ${l.due} 日到期</small></div>`
    }) || hint('没有待收或待还的借款。')}
    ${closed.length?`<details><summary>结算记录 · 从全山最近十二笔中查得 ${closed.length} 笔</summary>${each(closed,l=>{
      const received=l.lender===p.id
      const other=received?l.borrower:l.lender
      const action=received?'收回':'偿付'
      const loss=l.loss?' · '+(received?'损失':'免还')+l.loss+' 文':''
      const sale=l.asset?' · 拍卖'+find(w.market.assets,l.asset).name+'得 '+l.proceeds+' 文':''
      return `<div class="lab-note">第 ${l.day} 日　${link(go(other,'estate'),label(w,other))}<small>${action} ${l.amount} 文${sale}${loss}</small></div>`
    })}</details>`:''}
    <h3>七地生意<small>自开卷以来</small></h3>
    <div class="lab-numbers">${value('雇工 · 次',num(stats.jobs))}${value('阶层变动 · 次',num(stats.mobility))}
    ${value('违约 · 次',num(stats.defaults))}${value('破产 · 次',num(stats.bankruptcies))}</div>
    <details><summary>各处产业与东家</summary><div class="lab-roster">${each(w.market.assets,a=>
      btn(go(a.owner,'estate'),`<b>${a.name}</b><small>${label(w,a.owner)} · ${num(a.price)} 文</small>`,'lab-record'))}</div></details>`
}

function power(game) {
  const {w} = game
  const rows = (game.series??[]).filter(s=>s.day>=w.day-360 && s.day<w.day).concat(capture(w))
  const start = rows[0].day
  const x = s => start===w.day ? 507 : 38 + (s.day-start)*469/(w.day-start)
  const y = n => 198-n*1.83
  const path = each(w.factions,(f,i)=>{
    const points = rows.map(s=>x(s)+','+y(s.power[i])).join(' ')
    return `<polyline stroke="${pigments[i]}" stroke-width="2.6" fill="none" stroke-linejoin="round" points="${points}"><title>${f.name}</title></polyline>
      <circle cx="507" cy="${y(f.power)}" r="3.5" fill="${pigments[i]}"/>`
  })
  const chart = svg(520,228,'六方声势，范围从零至一百',
    each([0,25,50,75,100],n=>grid(38,507,y(n))+text(31,y(n)+5,n,'end'))+
    text(38,223,'第 '+start+' 日','start')+text(507,223,'第 '+w.day+' 日','end')+path,'lab-chart lab-line')
  return `<h3>六方声势<small>第 ${start} 日至第 ${w.day} 日</small></h3>
    ${rows.length>1 ? chart : hint('今日是起点。到下一个月末，图中会多一笔记录。')}
    <div class="lab-houses">${each(w.factions,(f,i)=>btn('faction:'+f.id,
      `<i style="--tone:${pigments[i]}"></i><b>${f.name}</b><strong>${f.power}</strong>
       <small>${rows.length>1?'较起点 '+signed(f.power-rows[0].power[i])+' · ':''}公账 ${num(f.coins)} 文</small>`,'lab-house'))}</div>
    ${hint('保留最近一年的月末记录，另取今日实数。点势力名称查阅成员与近闻。')}
    <details><summary>按日查当时的存粮与家底</summary>
      ${each([...rows].reverse(),r=>`<div class="lab-note">${link('news:'+r.day,'第 '+r.day+' 日')}<small>存粮 ${num(r.food)} 份 · 居民净值 ${num(r.net)} 文</small></div>`)}</details>`
}

export function labView(game,page={}) {
  const {w}=game
  if(!(w.rules>=4 && w.market)) return '<p>本卷沿用旧规则。另开一卷即可查阅家业、关系网与势力消长。</p>'+btn('save','存档与新世界','soft')
  const p=find(w.people,page.arg)||find(w.people,game.role)||w.people[0]
  const tab=Object.hasOwn(tabs,page.focus)?page.focus:'overview'
  return `<div class="lab" data-lab="${tab}">
    <div class="lab-tabs" role="group" aria-label="实验室视图">${each(Object.entries(tabs),([key,title])=>
      btn(go(p.id,key),title,'','aria-pressed="'+(key===tab)+'"'))}</div>
    <div class="lab-tools"><select id="lab-person" aria-label="切换查阅人物">${each(w.people,q=>
      `<option value="${q.id}" ${p.id===q.id?'selected':''}>${q.name} · ${q.role}</option>`)}</select>
      ${link('fate:'+p.id,'命书')}${link('fork:'+p.id,'平行推演')}<small>第 ${w.day} 日</small></div>
    ${tab==='power'?power(game):tab==='estate'?estate(w,p,game.role):tab==='network'?network(w,p):overview(w,p)}
  </div>`
}
