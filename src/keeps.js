// Roster membership and identifiers stay fixed within one timeline. Rebuild
// the lookup for each fresh import, checkpoint and parallel copy.
const indices = new WeakMap()
function person(w,id) {
  if (!indices.has(w.people)) indices.set(w.people,new Map(w.people.map(p=>[p.id,p])))
  return indices.get(w.people).get(id)
}

// Long memory stores the source, not a fabricated debt. A repayment can clear
// the immediate loan without cancelling the gratitude. Preserve player gifts
// first when space runs out, then prefer outstanding promises to settled ones.
export function remember(w, events) {
  for (const e of events) {
    if (e.tag !== 'gift' && e.tag !== 'breach' && e.tag !== 'peace') continue
    const [from, to] = e.actors
    if (!to) continue
    const p = person(w,to)
    if (e.tag === 'peace') {
      for (const [owner,id] of [[p,from],[person(w,from),to]]) {
        const note = owner.keeps.find(m=>m.from===id && m.tag==='breach' && !m.answered)
        if (note) note.answered = w.day
      }
      continue
    }
    const old = p.keeps.find(m=>m.from===from && m.tag===e.tag)
    if (old) {
      if (old.player && !e.player || (!old.answered && !e.player)) continue
      p.keeps.splice(p.keeps.indexOf(old),1)
    }
    const note = {id:e.id,day:e.day,place:e.place,from,tag:e.tag,player:e.player}
    p.keeps.push(note)
    if (p.keeps.length>6) {
      const priority = m=>Number(m.player)*2 + Number(!m.answered)
      const least = p.keeps.reduce((a,b)=>priority(a)<=priority(b)?a:b)
      p.keeps.splice(p.keeps.indexOf(least),1)
    }
  }
}

// A soured partnership matters when the parties have rebuilt enough trust to
// trade again. Taking this path consumes the opportunity to sign today.
export function decline(w, a, b, record) {
  for (const [hurt,former] of [[a,b],[b,a]]) {
    const note = hurt.keeps.find(m=>m.from===former.id && m.tag==='breach' &&
      !m.answered && w.day-m.day>=60)
    if (!note) continue
    const e = record(w, '交游', hurt.place, [hurt,former], hurt.name+'收起了合铺的契纸',
      former.name+'在桌上摊开新契。'+hurt.name+'将纸折好，退了回去。“第'+note.day+
      '日拆牌子那回，咱俩已经算过一回账了。这趟还是各做各的吧。”',3,false,'echo')
    e.origin = {...note}
    e.recipient = former.id
    note.answered = w.day
    return e
  }
}

// Only the benefactor's identity is remembered. Whether help is affordable,
// needed, or due for an anniversary is decided with today's information.
// The same player gift can be remembered once more after a decade.
export function gratitude(w,record,change) {
  if (w.day<=360) return false
  let best, score = -1
  for (const p of w.people) {
    if (p.last===w.day || p.hunger || p.coins<30) continue
    for (const note of p.keeps) {
      if (note.tag!=='gift') continue
      const age = w.day-note.day
      const decade = note.player && age>=3600
      if (age<360 || (note.answered && (!decade || note.answered-note.day>=3600))) continue
      const peer = person(w,note.from)
      if (peer.last===w.day) continue
      const need = peer.hunger>0 || peer.coins<25
      const anniversary = age%360<30
      if (!need && !anniversary && !(p.generous && (w.water<24 || w.water>77))) continue
      const goodwill = p.relations[peer.id] ?? 0
      if (goodwill < (p.generous ? -60 : -25) && !need) continue
      const value = (decade?16:0)+(note.player?8:0)+(need?4:0)+(p.generous?2:0)+Math.min(1,age/3600)
      if (value>score) {
        score=value
        best={p,peer,note,need,decade}
      }
    }
  }
  if (!best) return false
  const {p,peer,note,need,decade} = best
  const town = w.places.find(l=>l.id===note.place).name
  const when = decade?'十年过去了，铜钱上的字都磨平了。':''
  const words = decade?'“十年前我摊着手，心里想的全是明天怎么过。如今我能替别人想想明天了。”':
    need?'“先添点米。明儿有了力气，再想明儿的事。”':
    p.generous?'“够你在路上吃两碗粉。多的那碗，留给饿肚子的人。”':'“那天的八文，救了我的急。这六文你收着，别记在账上。”'
  p.coins-=6
  peer.coins+=6
  change(p,peer,5,12)
  const together = p.place===peer.place
  const e = record(w,'交游',p.place,together?[p,peer]:[p],p.name+(decade?'记了十年的八文钱':'还记得那八文钱'),
    when+p.name+'还记得，第'+note.day+'日在'+town+'，'+peer.name+'替自己垫过八文。'+
    (together?'今天见了面，便递给'+peer.name+'六文钱。':'今日托脚夫给'+peer.name+'捎去六文钱，另带一句话。')+words,
    3,false,'echo')
  e.origin={...note}
  e.recipient=peer.id
  e.amount=6
  note.answered=w.day
  return true
}
