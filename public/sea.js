// The water from the website, under the one bottle that leads a page.
//
// Today's bottle on Home and the photo on a fragrance page stand on the same still sea as
// the ad and kolone.app. The sky follows the day: rain when it rains, dusk in the evening.
// The bottle is cut out of its photo first. A photo that can't be cut out, like one taken
// in someone's bathroom, keeps the plain studio light, so nothing here can break a page.
//
// It draws about 30 times a second, only while it can be seen. It stops behind a full
// page, when the app is in the background, and for anyone who asked for less motion.
const seaHeroes='.wearPhoto .art.bottle,.portrait .art.bottle'
const seaSkies={},seaCuts=new Map(),seaLive=new Map()
const seaKind=(now=new Date())=>todayContext().weather==='Rain'?'rain':now.getHours()>=17||now.getHours()<6?'dusk':'day'
function seaSky(kind){
 return seaSkies[kind]??=new Promise((resolve,reject)=>{
  const img=new Image()
  img.onload=()=>resolve(img)
  img.onerror=()=>{delete seaSkies[kind];reject(Error('No sky'))}
  img.src='/sea-'+kind+'.webp'
 })
}
// Where the bottle ends inside its photo, as parts of the whole. Faint specks don't count.
function bottleBounds(pixels,width,height){
 const rows=new Uint16Array(height),columns=new Uint16Array(width)
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(pixels[(y*width+x)*4+3]>90){rows[y]++;columns[x]++}
 const few=Math.max(2,width*.02),top=rows.findIndex(n=>n>few),left=columns.findIndex(n=>n>few)
 if(top<0||left<0)return null
 return {top:top/height,bottom:(rows.findLastIndex(n=>n>few)+1)/height,left:left/width,right:(columns.findLastIndex(n=>n>few)+1)/width}
}
async function seaCut(img,key){
 if(seaCuts.has(key))return seaCuts.get(key)
 const bitmap=await cutOut(img,()=>img.isConnected,900)
 if(!bitmap)return null
 const photo=document.createElement('canvas');photo.width=bitmap.width;photo.height=bitmap.height
 const g=photo.getContext('2d',{willReadFrequently:true});g.drawImage(bitmap,0,0);bitmap.close()
 // Take a hair off the edge, where a trace of white paper would glow against a dark sky.
 g.globalCompositeOperation='destination-in';for(const [x,y] of [[1,0],[-1,0],[0,1],[0,-1]])g.drawImage(photo,x,y)
 g.globalCompositeOperation='source-over'
 const box=bottleBounds(g.getImageData(0,0,photo.width,photo.height).data,photo.width,photo.height)
 // The mirror image is seen through moving water, so a small soft copy is enough.
 const mirror=document.createElement('canvas');mirror.width=Math.round(photo.width/2.5);mirror.height=Math.round(photo.height/2.5)
 mirror.getContext('2d').drawImage(photo,0,0,mirror.width,mirror.height)
 const cut=box&&{photo,mirror,box}
 if(seaCuts.size>7)seaCuts.delete(seaCuts.keys().next().value)
 seaCuts.set(key,cut)
 return cut
}
// Called when a photo arrives.
async function floatBottle(img){
 const art=img.parentElement
 if(!art?.matches(seaHeroes)||seaLive.has(art))return
 const id=img.dataset.id,key=toneKey(id)
 try{
  const [cut]=await Promise.all([seaCut(img,key),seaSky(seaKind())])
  if(cut&&img.isConnected&&toneKey(id)===key)await startSea(art,id,cut,true)
 }catch{/* The studio light stays. */}
}
// Called when a page is drawn again. A bottle that was just on the water is still on it.
function wakeSea(arrive=false){
 for(const art of document.querySelectorAll(seaHeroes)){
  const id=art.querySelector('img')?.dataset.id,cut=id&&seaCuts.get(toneKey(id))
  if(cut&&!seaLive.has(art))startSea(art,id,cut,false,arrive).catch(()=>{})
 }
}
async function startSea(art,id,cut,fresh,arrive=fresh){
 const kind=seaKind(),known=seaSkies[kind+'!']
 const sky=known||await seaSky(kind)
 seaSkies[kind+'!']=sky
 if(!art.isConnected||seaLive.has(art))return
 const water=document.createElement('canvas'),bottle=document.createElement('canvas')
 water.className='seaWater';bottle.className='seaBottle'
 bottle.width=cut.photo.width;bottle.height=cut.photo.height
 bottle.getContext('2d').drawImage(cut.photo,0,0)
 for(const c of [water,bottle])c.setAttribute('aria-hidden','true')
 art.append(water,bottle)
 const scene={art,id,kind,sky,cut,water,bottle,born:performance.now(),arrive:arrive&&!calmMotion(),drops:[]}
 seaLive.set(art,scene)
 drawSea(scene,performance.now())
 art.classList.add('sea')
 if(fresh&&!calmMotion())for(const c of [water,bottle])c.animate([{opacity:0},{opacity:1}],{duration:c===water?700:260,easing:'ease-out'})
 if(!seaTimer)seaTimer=requestAnimationFrame(seaTick)
}
let seaTimer=0,seaLast=0
function seaTick(now){
 seaTimer=0
 for(const [art] of seaLive)if(!art.isConnected)seaLive.delete(art)
 if(!seaLive.size)return
 seaTimer=requestAnimationFrame(seaTick)
 if(now-seaLast<30)return
 seaLast=now
 const covered=document.hidden||document.querySelector('dialog.page[open]')
 for(const s of seaLive.values()){
  const r=s.art.getBoundingClientRect(),width=s.art.clientWidth
  if(covered||r.bottom<0||r.top>innerHeight)continue
  // Less motion still needs a new picture when the phone turns or the theme changes.
  const look=width+'.'+document.documentElement.dataset.theme
  if(calmMotion()&&s.look===look)continue
  s.look=look;drawSea(s,now)
 }
}
function drawSea(s,now){
 const {art,water,bottle,cut,sky,kind}=s,W=art.clientWidth,H=art.clientHeight
 if(!W||!H)return
 const dark=document.documentElement.dataset.theme==='Dark',still=calmMotion(),t=still?0:now/1000
 const scale=Math.min(2,devicePixelRatio||1),pw=Math.round(W*scale),ph=Math.round(H*scale)
 if(water.width!==pw||water.height!==ph){water.width=pw;water.height=ph}
 const g=water.getContext('2d');g.setTransform(scale,0,0,scale,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over'
 // The bottle sits exactly where its photo would, so growing into a page still lines up.
 const img=art.querySelector('img');if(!img)return
 const ratio=cut.photo.width/cut.photo.height,bh=Math.min(img.offsetHeight,img.offsetWidth/ratio),bw=bh*ratio
 const bx=img.offsetLeft+(img.offsetWidth-bw)/2,by=img.offsetTop+(img.offsetHeight-bh)/2,foot=by+bh*cut.box.bottom
 // It comes down onto the water once, then barely moves.
 const age=(now-s.born)/1000,lift=still?0:(s.arrive?26*Math.exp(-5.2*age)*Math.cos(3.4*age):0)+.7*(1+Math.sin(t*.9))
 Object.assign(bottle.style,{left:bx+'px',top:by+'px',width:bw+'px',height:bh+'px',transform:`translate3d(0,${-lift.toFixed(2)}px,0)`})
 // The horizon stays behind the lower half of the bottle.
 const horizon=foot-H*.2,half=sky.height/2,down=Math.max((H-horizon)/half,horizon/half,(W+16)/sky.width),wide=sky.width*down,left=(W-wide)/2
 g.drawImage(sky,0,half-horizon/down,sky.width,horizon/down,left,0,wide,horizon)
 // Water in thin strips. Each slides sideways a little, more the closer it is.
 for(let y=horizon;y<H;){
  const near=(y-horizon)/(H-horizon),step=1.5+near*2.5,sway=still?0:(Math.sin(y*.55-t*1.7)+.6*Math.sin(y*.23+t*1.1))*near*2.2
  g.drawImage(sky,0,half+(y-horizon)/down,sky.width,step/down,left+sway,y,wide,step+.6)
  y+=step
 }
 const tone=tones.get(toneKey(s.id))
 if(tone){
  // The bottle's own color, as light in the air around it.
  const glow=g.createRadialGradient(W/2,by+bh*.55,0,W/2,by+bh*.55,Math.max(W,H)*.62)
  glow.addColorStop(0,`hsla(${tone.hue},${tone.saturation}%,${dark?62:80}%,${dark?.34:.42})`);glow.addColorStop(1,`hsla(${tone.hue},${tone.saturation}%,70%,0)`)
  g.fillStyle=glow;g.fillRect(0,0,W,H)
 }
 if(dark){
  g.globalCompositeOperation='multiply'
  const night=g.createLinearGradient(0,0,0,H),[a,b]={day:['#4a5b6e','#8294a6'],rain:['#5a6675','#8d99a6'],dusk:['#7d7a90','#c9b9bf']}[kind]
  night.addColorStop(0,a);night.addColorStop(Math.min(.95,horizon/H),b);night.addColorStop(1,a)
  g.fillStyle=night;g.fillRect(0,0,W,H);g.globalCompositeOperation='source-over'
 }
 // The shadow where glass meets water, then the bottle upside down, broken up by the ripples.
 const cx=bx+bw*(cut.box.left+cut.box.right)/2,rw=bw*(cut.box.right-cut.box.left)/2
 g.save();g.translate(cx,foot);g.scale(1,.1);const shade=g.createRadialGradient(0,0,rw*.3,0,0,rw*1.25)
 shade.addColorStop(0,`rgba(12,20,32,${dark?.5:.3})`);shade.addColorStop(1,'rgba(12,20,32,0)')
 g.fillStyle=shade;g.fillRect(-rw*1.3,-rw*1.3,rw*2.6,rw*2.6);g.restore()
 // It is put together on its own layer first, so strips that touch never show a seam.
 const m=cut.mirror,room=H-foot,tall=Math.min(room,bh*(cut.box.bottom-cut.box.top)+lift),layer=s.layer??=document.createElement('canvas')
 if(tall>2){
  const lw=Math.ceil(bw+16),lh=Math.ceil(tall)
  layer.width=lw*scale;layer.height=lh*scale
  const l=layer.getContext('2d');l.scale(scale,scale)
  for(let d=lift;d<tall;){
   const step=Math.max(1/scale,1+Math.floor(d/40)),from=cut.box.bottom*m.height-(d-lift+step)/bh*m.height
   if(from<0)break
   const wave=still?Math.sin(d*.5)*d*.03:(Math.sin(d*.42-t*2.3)+.55*Math.sin(d*.19+t*1.5))*Math.min(5,.25+d*.05)
   // One or two pixels have no upside, so each strip can be drawn the right way up.
   l.drawImage(m,0,from,m.width,Math.max(.5,step/bh*m.height),8+wave,d,bw,step+.6)
   d+=step
  }
  const fade=l.createLinearGradient(0,0,0,room)
  for(let k=0;k<=10;k++)fade.addColorStop(k/10,`rgba(0,0,0,${((dark?.6:.55)*Math.pow(1-k/10,1.15)).toFixed(3)})`)
  l.globalCompositeOperation='destination-in';l.fillStyle=fade;l.fillRect(0,0,lw,lh)
  g.drawImage(layer,bx-8,foot,lw,lh)
 }
 if(kind==='rain'&&!still)rainOver(g,s,W,H,now,dark)
}
// Fine rain, blurred by its own speed like in a photo.
function rainOver(g,s,W,H,now,dark){
 if(!s.drops.length)for(let i=0;i<46;i++)s.drops.push([Math.random(),Math.random(),.5+Math.random()*.5])
 g.lineCap='round'
 for(const [x,y,near] of s.drops){
  const fall=(y+now/1000*(.9+near*.8))%1.2-.1,length=9+near*17
  g.strokeStyle=`rgba(${dark?'210,224,238':'255,255,255'},${(dark?.16:.4)*near})`;g.lineWidth=.5+near*.5
  g.beginPath();g.moveTo(x*W,fall*H);g.lineTo(x*W-length*.05,fall*H+length);g.stroke()
 }
}
