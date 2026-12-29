// The water from the website, under the one bottle that leads a page.
//
// Today's bottle on Home and the photo on a fragrance page stand on the same still sea as
// the ad and kolone.app. The sky follows the weather and the hour, and the next plan brings
// its own scene: candles for dinner, a skyline for work, mountains for a workout. See
// seaScene for what decides, and public/sea-scenes.js for how the plans are drawn.
// The bottle is cut out of its photo first. A photo that can't be cut out, like one taken
// in someone's bathroom, keeps the plain studio light, so nothing here can break a page.
//
// It draws about 30 times a second, only while it can be seen. It stops behind a full
// page, when the app is in the background, and for anyone who asked for less motion.
const seaHeroes='.wearPhoto .art.bottle,.portrait .art.bottle'
const seaSkies={},seaCuts=new Map(),seaLive=new Map()
const seaShut=new Set(['rain','storm','snow','fog','overcast'])
// Open-Meteo's weather numbers as the skies we have.
const skyOf=code=>code>=95?'storm':code>=85||code>=71&&code<80?'snow':code>=51?'rain':code>=45?'fog':code===3?'overcast':code===2?'clouds':code>=0?'clear':''
// What each plan looks like. A plan without a word, like a funeral or an interview, stays
// out of this on purpose, so nothing festive ever turns up behind it.
const planScenes={
 dinner:['city','candles'],date:['candles','petals'],party:['city','fireworks'],
 concert:['city','beams'],show:['city','beams'],movie:['city','beams'],
 wedding:['petals'],prom:['lanterns'],graduation:['lanterns'],'formal event':['lanterns'],
 work:['city'],meeting:['city'],school:['city'],game:['stadium'],workout:['peaks'],trip:['island','plane'],
 brunch:['sails'],lunch:['sails'],coffee:['sails'],'time with friends':['sails']
}
const handScenes={Work:['city'],Casual:['sails'],Evening:['city','candles'],Formal:['lanterns']}
// Discover and Profile are not about tonight, so they only get the sky (`plain`).
const plainSea=art=>!!art.closest('.leadPick,.tasteLead')
// Everything the picture depends on. The hour is the plan's own once there is one, because
// that is when the bottle will be worn.
function seaScene(now=new Date(),plain=false){
 const ctx=todayContext(),auto=autoWeather(),byHandWeather=byHand(),plan=plain||occasionByHand()?null:planAhead(),chosen=!plain&&occasionByHand()?ctx.occasion:''
 let hour=now.getHours()+now.getMinutes()/60
 if(plan&&plan.at!==null&&plan.at/60>hour)hour=plan.at/60
 if(chosen==='Evening'||chosen==='Formal')hour=hour<5?hour:Math.max(hour,20)
 const [rise,set]=auto?.sun?.map(m=>m/60)||[6.5,18]
 const phase=hour<rise-.75||hour>=set+1.25?'night':hour<rise+.9?'dawn':hour>=set-1?'dusk':'day'
 const seen=byHandWeather?{Rain:'rain',Warm:'clear',Cool:'overcast'}[ctx.weather]||'':auto?.sky?skyOf(auto.sky[Math.floor(hour)%24]):ctx.weather==='Rain'?'rain':''
 // An open sky shows the hour itself. A closed one keeps its weather and only gets darker.
 const kind=seaShut.has(seen)?seen:phase!=='day'?phase:seen||'day'
 const extras=plan?planScenes[plan.what]||[]:handScenes[chosen]||[]
 return {kind,phase,extras,wind:!byHandWeather&&auto?.wind?.[Math.floor(hour)%24]>=22,night:kind==='night'||phase==='night'}
}
// The top of every page takes its tint from the same sky.
function setAir(){const {kind,night}=seaScene();Object.assign(document.documentElement.dataset,{sky:night?'night':kind})}
const seaKind=now=>seaScene(now).kind
function seaSky(kind){
 return seaSkies[kind]??=new Promise((resolve,reject)=>{
  const img=new Image()
  img.onload=()=>resolve(img)
  // Offline before this sky was ever seen: the plain day one is always on the phone.
  img.onerror=()=>{delete seaSkies[kind];if(kind==='day')reject(Error('No sky'));else seaSky('day').then(resolve,reject)}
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
// Photo grain leaves the cut a little ragged, with traces of white paper that would glow
// against a dark sky. Each edge follows the average of its surroundings instead.
function smoothEdge(pixels,width,height,reach=3){
 const size=width*height,span=reach*2+1,across=new Float32Array(size),soft=new Float32Array(size)
 for(let y=0;y<height;y++){let sum=0;for(let x=-reach;x<width;x++){if(x+reach<width)sum+=pixels[(y*width+x+reach)*4+3];if(x-reach-1>=0)sum-=pixels[(y*width+x-reach-1)*4+3];if(x>=0)across[y*width+x]=sum/span}}
 for(let x=0;x<width;x++){let sum=0;for(let y=-reach;y<height;y++){if(y+reach<height)sum+=across[(y+reach)*width+x];if(y-reach-1>=0)sum-=across[(y-reach-1)*width+x];if(y>=0)soft[y*width+x]=sum/span}}
 for(let i=0;i<size;i++){const k=Math.max(0,Math.min(1,(soft[i]/255-.52)/.3));pixels[i*4+3]=Math.min(pixels[i*4+3],Math.round(255*k*k*(3-2*k)))}
}
async function seaCut(img,key){
 if(seaCuts.has(key))return seaCuts.get(key)
 const bitmap=await cutOut(img,()=>img.isConnected,900)
 if(!bitmap)return null
 const photo=document.createElement('canvas');photo.width=bitmap.width;photo.height=bitmap.height
 const g=photo.getContext('2d',{willReadFrequently:true});g.drawImage(bitmap,0,0);bitmap.close()
 const picture=g.getImageData(0,0,photo.width,photo.height)
 smoothEdge(picture.data,photo.width,photo.height);g.putImageData(picture,0,0)
 const box=bottleBounds(picture.data,photo.width,photo.height)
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
  const scene=seaScene(new Date(),plainSea(art)),[cut]=await Promise.all([seaCut(img,key),seaSky(scene.kind),seaProps(scene)])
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
// A bottle photographed on white paper is too bright for a dark place. It takes on the light
// around it, most at the foot, and keeps its shine in the middle where the light stands.
function standIn(b,{width,height},{kind,phase}){
 const deep=phase==='night'||kind==='night',shade=deep?['#d3dbe8','#8c99af']:kind==='storm'?['#d9dfe4','#9aa5af']:kind==='dusk'?['#f4e6e4','#c9b0ba']:kind==='rain'?['#e6eaed','#b9c1c8']:null
 if(!shade)return
 const light=b.createRadialGradient(width/2,height*.42,0,width/2,height*.42,height*.62)
 light.addColorStop(0,'#fff');light.addColorStop(.55,shade[0]);light.addColorStop(1,shade[1])
 b.globalCompositeOperation='source-atop'
 const c=document.createElement('canvas');c.width=width;c.height=height
 const g=c.getContext('2d');g.drawImage(b.canvas,0,0);g.globalCompositeOperation='multiply';g.fillStyle=light;g.fillRect(0,0,width,height)
 b.drawImage(c,0,0);b.globalCompositeOperation='source-over'
}
async function startSea(art,id,cut,fresh,arrive=fresh){
 const set=seaScene(new Date(),plainSea(art)),{kind}=set,known=seaSkies[kind+'!'],ready=seaPropsNow(set)
 const sky=known||await seaSky(kind),props=ready||await seaProps(set)
 seaSkies[kind+'!']=sky
 if(!art.isConnected||seaLive.has(art))return
 const water=document.createElement('canvas'),bottle=document.createElement('canvas'),near=['rain','storm','snow'].includes(kind)?document.createElement('canvas'):null
 water.className='seaWater';bottle.className='seaBottle';if(near)near.className='seaWater'
 const layers=[water,bottle,near].filter(Boolean)
 bottle.width=cut.photo.width;bottle.height=cut.photo.height
 const b=bottle.getContext('2d');b.drawImage(cut.photo,0,0)
 standIn(b,bottle,set)
 for(const c of layers)c.setAttribute('aria-hidden','true')
 art.append(...layers)
 const scene={...set,art,id,props,sky,cut,water,bottle,near,layers,born:performance.now(),arrive:arrive&&!calmMotion()}
 seaLive.set(art,scene)
 drawSea(scene,performance.now())
 art.classList.add('sea')
 // Words over a dark sky turn white, also in light mode. Not over the plain day sky that
 // stands in for one that couldn't load.
 const dark=seaShut.has(kind)&&set.phase==='night'||['night','storm','rain','dusk'].includes(kind)&&sky.src.includes(kind)
 const frame=art.closest('#rotation,.portrait,.leadPick,.tasteLead');if(frame)frame.dataset.night=dark
 if(fresh&&!calmMotion())for(const c of layers)c.animate([{opacity:0},{opacity:1}],{duration:c===bottle?260:700,easing:'ease-out'})
 if(!seaTimer)seaTimer=requestAnimationFrame(seaTick)
}
// The weather turns, evening comes and plans end while the app is open. The new picture
// fades in over the old one.
function refreshSea(){
 setAir()
 for(const [art,s] of [...seaLive]){
  const next=seaScene(new Date(),plainSea(art)),key=x=>[x.kind,x.phase,x.wind,...x.extras].join()
  if(key(next)===key(s))continue
  seaLive.delete(art)
  startSea(art,s.id,s.cut,true,false).then(()=>setTimeout(()=>{for(const c of s.layers)c.remove()},800)).catch(()=>{})
 }
}
let seaTimer=0,seaLast=0,seaChecked=0
function seaTick(now){
 seaTimer=0
 for(const [art] of seaLive)if(!art.isConnected)seaLive.delete(art)
 if(!seaLive.size)return
 seaTimer=requestAnimationFrame(seaTick)
 if(now-seaLast<30)return
 seaLast=now
 const covered=document.hidden||document.querySelector('dialog.page[open]')
 if(!covered&&now-seaChecked>20000){seaChecked=now;refreshSea()}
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
 const {art,water,bottle,cut,sky,kind,phase,wind}=s,W=art.clientWidth,H=art.clientHeight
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
 const horizon=foot-H*.2,rough=wind||kind==='storm'?2:1,half=sky.height/2,down=Math.max((H-horizon)/half,horizon/half,(W+16)/sky.width),wide=sky.width*down,left=(W-wide)/2
 g.drawImage(sky,0,half-horizon/down,sky.width,horizon/down,left,0,wide,horizon)
 const at={g,s,W,H,horizon,foot,scale,t,still,dark,now,sway:(d,k)=>still?Math.sin(d*.5)*d*.02:(Math.sin(d*.42-t*2.3)+.55*Math.sin(d*.19+t*1.5))*Math.min(k,.25+d*.05)}
 // Water in thin strips. Each slides sideways a little, more the closer it is.
 for(let y=horizon;y<H;){
  const near=(y-horizon)/(H-horizon),step=1.5+near*2.5,sway=still?0:(Math.sin(y*.55-t*1.7*rough)+.6*Math.sin(y*.23+t*1.1*rough))*near*2.2*rough
  g.drawImage(sky,0,half+(y-horizon)/down,sky.width,step/down,left+sway,y,wide,step+.6)
  y+=step
 }
 if(kind==='fog')mistOver(at,.5)
 seaShore(at,false)
 const tone=tones.get(toneKey(s.id))
 if(tone){
  // The bottle's own color, as light in the air around it.
  const glow=g.createRadialGradient(W/2,by+bh*.55,0,W/2,by+bh*.55,Math.max(W,H)*.62)
  // A real sky has colors of its own, so there it stays a hint.
  const hint=kind==='day'?1:s.night?.3:.42
  glow.addColorStop(0,`hsla(${tone.hue},${tone.saturation}%,${dark?62:80}%,${(dark?.34:.42)*hint})`);glow.addColorStop(1,`hsla(${tone.hue},${tone.saturation}%,70%,0)`)
  g.fillStyle=glow;g.fillRect(0,0,W,H)
 }
 // Night falls on closed skies too, and dark mode turns every picture down.
 const grade=seaShut.has(kind)&&phase!=='day'?phase==='night'?kind==='snow'?['#33415a','#8191ad']:['#263145','#56657d']:['#6d7289','#a99fae']:dark?{day:['#4a5b6e','#8294a6'],clear:['#5d6f84','#93a4b4'],clouds:['#5b6b7e','#8f9dac'],fog:['#4d5864','#7f8a95'],snow:['#4c5a6a','#8794a3'],overcast:['#4c5764','#828d99'],rain:['#5a6675','#8d99a6'],storm:['#7d8792','#a3abb4'],dusk:['#7d7a90','#c9b9bf'],dawn:['#7c7c8c','#bdb0ab'],night:['#c3cbd6','#dfe4ea']}[kind]:null
 if(grade){
  g.globalCompositeOperation='multiply'
  const night=g.createLinearGradient(0,0,0,H),[a,b]=grade
  night.addColorStop(0,a);night.addColorStop(Math.min(.95,horizon/H),b);night.addColorStop(1,a)
  g.fillStyle=night;g.fillRect(0,0,W,H);g.globalCompositeOperation='source-over'
 }
 // Lights are lit after dark falls, so nothing dims them.
 seaShore(at,true)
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
 seaFront(at)
 if(kind==='storm')lightning(at)
 if(s.near)weatherOver(at)
}
