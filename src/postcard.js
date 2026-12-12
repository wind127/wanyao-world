// All assets are embedded by build.js. The only information drawn is the
// selected dispatch, never the full save, seed, stored clock or action history.
const ink = '#173b37', paper = '#faf0da', gold = '#ebcf91', red = '#9c3b25'
const face = '"Noto Serif SC","Songti SC","STSong","SimSun",serif'
const cardName = '万妖山 · 归山札记'
const duration = 12000

function surface(w, h) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  return el
}
async function mapAsset() {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--painting').trim()
  const url = value.match(/^url\(["']?(data:image\/[^"')]+)["']?\)$/)?.[1]
  if (!url) throw Error('找不到鹭江山河图')
  const img = new Image()
  img.src = url
  await Promise.all([img.decode(), document.fonts.ready])
  return img
}
function writeLines(ctx, text, x, y, max, limit, dy) {
  const rows = ['']
  for (const char of text) {
    if (ctx.measureText(rows.at(-1) + char).width > max) rows.push('')
    rows[rows.length-1] += char
  }
  if (rows.length > limit) rows[limit-1] = Array.from(rows[limit-1]).slice(0,-1).join('') + '…'
  rows.slice(0,limit).forEach((line,i)=>ctx.fillText(line,x,y+dy*i,max))
}
function leaf(map, r, page) {
  const still = page === -1
  const el = surface(900,still?1200:1600)
  const c = el.getContext('2d')
  const bar = (x,y,w,h,color) => {
    c.fillStyle = color
    c.fillRect(x,y,w,h)
  }
  const text = (str,x,y,size,color,max=780,weight=600) => {
    c.fillStyle = color
    c.font = weight+' '+size+'px '+face
    c.fillText(str,x,y,max)
  }
  const { lead,spot,pocket,market,summary,title,excerpt } = r
  const chapters = [
    ['江 上 头 条',lead.title,lead.text],
    ['人 间 冷 暖',r.person.name+'的近况',pocket+market],
    ['话 本 节 选  ·  演 绎','《'+title+'》',excerpt.join('')]
  ]
  const [label,headline,body] = chapters[Math.max(0,page)]
  const h = el.height, cut = still ? 556 : 855
  bar(0,0,900,h,paper)
  bar(0,0,900,111,ink)
  text(cardName,54,74,48,'#fff2cd')
  text('第 '+lead.day+' 日  ·  '+spot.name,571,70,28,gold,272)
  const srcH = Math.min(map.height,map.width*(cut-111)/900)
  const srcW = srcH*900/(cut-111)
  const cx = map.width*[.47,.1,.93][Math.max(0,page)]
  c.drawImage(map,Math.max(0,Math.min(map.width-srcW,cx-srcW/2)),(map.height-srcH)/2,srcW,srcH,0,111,900,cut-111)
  const shade = c.createLinearGradient(0,cut-275,0,cut)
  shade.addColorStop(0,'#0f292400')
  shade.addColorStop(1,'#0c2926f5')
  bar(0,cut-275,900,275,shade)
  bar(50,cut-172,page===2?310:206,52,red)
  text(label,66,cut-136,27,'#fff2d6')
  text(headline,49,cut-40,59,'#fff8dc',804,800)
  bar(0,cut,900,5,gold)
  text(summary,54,cut+74,32,red)
  bar(55,cut+104,790,2,'#bc986e')
  c.fillStyle=ink
  c.font='600 '+(still?35:41)+'px '+face
  writeLines(c,body,54,cut+173,790,still?4:6,still?54:65)
  if(still) {
    bar(55,cut+383,5,123,red)
    c.font='500 26px '+face
    writeLines(c,pocket+market,79,cut+415,748,3,41)
    text('话本  ·  《'+title+'》',54,h-51,27,ink,645)
  } else {
    text('万 妖 山    /    鹭 江 绘 卷',54,h-84,27,ink)
    text('0'+(page+1)+'   /   03',567,h-84,25,red,123)
  }
  c.save()
  c.translate(792,h-84)
  c.rotate(-.075)
  bar(-46,-46,92,92,red)
  c.strokeStyle=paper
  c.lineWidth=2
  c.strokeRect(-40,-40,80,80)
  text('归山',-34,-4,32,paper,68)
  text('札记',-34,31,32,paper,68)
  c.restore()
  bar(0,h-16,900,16,ink)
  return el
}

function save(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}

export function attachPostcard(container, report) {
  const make = (id, label) => {
    const b = document.createElement('button')
    b.id=id
    b.type='button'
    b.textContent=label
    container.append(b)
    return b
  }
  const png=make('cardPNG','保存归报图')
  const film=make('cardVideo','录制短片')
  const status=document.createElement('p')
  status.setAttribute('role','status')
  container.append(status)
  container.style.marginTop='12px'
  film.style.marginLeft='8px'
  const format=window.MediaRecorder && HTMLCanvasElement.prototype.captureStream &&
    ['video/mp4;codecs=avc1.42e01f','video/webm;codecs=vp8'].find(t=>MediaRecorder.isTypeSupported(t))
  film.hidden=!format
  const say=s=>status.textContent=s
  const name='归山札记-第'+report.lead.day+'日'
  say(format?'短片为 12 秒竖屏默片，依次讲述头条、近况和话本。':'这个浏览器可以保存归报图。')
  png.onclick=async()=>{
    try {
      const sheet=leaf(await mapAsset(),report,-1)
      sheet.toBlob(blob=>{
        if(!container.isConnected)return
        if(blob)save(blob,name+'.png')
        else say('图片未生成，可改存文字。')
      })
    } catch {say('图片未生成，可改存文字。')}
  }
  if (!format) return
  let download=null, cancel=null
  const dialog=container.closest('dialog')
  const visible=()=>container.isConnected&&!document.hidden&&(!dialog||dialog.open)
  film.onclick=async()=>{
    if(download){save(download,name+(format.startsWith('video/mp4')?'.mp4':'.webm'));return}
    if(cancel){cancel();return}
    let stream,rec,raf,observer,closed=false
    function release(){
      if(closed)return
      closed=true
      cancel=null
      cancelAnimationFrame(raf)
      observer?.disconnect()
      dialog?.removeEventListener('close',interrupt)
      document.removeEventListener('visibilitychange',interrupt)
      if(rec){
        rec.onstop=rec.onerror=null
        if(rec.state!=='inactive')rec.stop()
      }
      stream?.getTracks().forEach(t=>t.stop())
      film.textContent='录制短片'
    }
    function interrupt(){
      release()
      say('录制已取消。重新录制时请保持归报页打开。')
    }
    function fail(){
      release()
      say('当前浏览器未能录制，仍可下载图片和文字。')
    }
    try{
      film.textContent='取消录制'
      cancel=interrupt
      say('正在准备三页归报…')
      document.addEventListener('visibilitychange',interrupt)
      dialog?.addEventListener('close',interrupt)
      observer=new MutationObserver(()=>{if(!visible())interrupt()})
      observer.observe(document.body,{childList:true,subtree:true})
      const map=await mapAsset()
      if(closed)return
      if(!visible())return interrupt()
      const pages=[0,1,2].map(i=>leaf(map,report,i))
      const canvas=surface(720,1280), c=canvas.getContext('2d')
      const draw=t=>{
        const i=Math.min(2,Math.floor(t/4000))
        c.drawImage(pages[i],0,0,720,1280)
        if(i>0 && t<4000*i+325){
          c.globalAlpha=1-(t-4000*i)/325
          c.drawImage(pages[i-1],0,0,720,1280)
          c.globalAlpha=1
        }
        c.fillStyle=gold
        c.fillRect(0,1268,720*Math.min(1,t/duration),8)
      }
      draw(0)
      stream=canvas.captureStream(24)
      rec=new MediaRecorder(stream,{mimeType:format,videoBitsPerSecond:3200000})
      const chunks=[]
      rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
      rec.onerror=fail
      rec.onstop=()=>{
        if(!visible())return interrupt()
        if(!chunks.length)return fail()
        release()
        download=new Blob(chunks,{type:format.split(';')[0]})
        film.textContent='下载短片'
        say('短片已备好，可下载到本机。')
      }
      rec.start()
      const begun=performance.now()
      let second=-1
      const frame=t=>{
        if(!visible())return interrupt()
        const elapsed=Math.max(0,t-begun)
        draw(elapsed)
        const left=Math.ceil((duration-elapsed)/1000)
        if(left!==second){second=left;say('请保持归报页打开，还需 '+Math.max(0,left)+' 秒。')}
        if(elapsed<duration)raf=requestAnimationFrame(frame)
        else if(rec.state==='recording')rec.stop()
      }
      raf=requestAnimationFrame(frame)
    }catch{fail()}
  }
}
