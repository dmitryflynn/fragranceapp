// What the next plan adds to the water, and what the weather drops on it.
//
// The skyline, stadium, mountains, islands and sails are 3D renders with clear backgrounds.
// They sit on the horizon and mirror in the sea. Candles and petals float nearer. The
// fireworks, stage lights and lanterns are light, so they are added to the picture the way
// light adds up in a photo. public/sea.js decides which scene shows and when.
const seaArt={}
const seaFiles={city:s=>s.phase==='day'?'city':'citynight',stadium:()=>'stadium',peaks:()=>'peaks',island:()=>'island',sails:()=>'sails',candles:()=>'candle',petals:()=>'petals',lanterns:()=>'lantern'}
const seaNeeds=scene=>scene.extras.map(x=>seaFiles[x]?.(scene)).filter(Boolean)
function seaPicture(name){
 return seaArt[name]??=new Promise(resolve=>{
  const img=new Image()
  img.onload=()=>resolve(seaArt[name+'!']=img)
  // A scene that can't load leaves an empty sea, which is still a good picture.
  img.onerror=()=>{delete seaArt[name];resolve(null)}
  img.src='/sea-'+name+'.webp'
 })
}
const seaProps=async scene=>{const names=seaNeeds(scene),found=await Promise.all(names.map(seaPicture));return Object.fromEntries(names.map((n,i)=>[n,found[i]]))}
const seaPropsNow=scene=>{const names=seaNeeds(scene);return names.every(n=>seaArt[n+'!'])?Object.fromEntries(names.map(n=>[n,seaArt[n+'!']])):null}
// The color of the air at the horizon. Far things fade into it.
function seaAir(s){
 if(s.air)return s.air
 const c=document.createElement('canvas');c.width=c.height=1
 const g=c.getContext('2d',{willReadFrequently:true}),{sky}=s
 g.drawImage(sky,0,sky.height*.43,sky.width,sky.height*.06,0,0,1,1)
 // At night the air is dark too, whatever the picture of the day looks like.
 const dim=s.phase==='night'&&s.kind!=='night'?.24:1
 return s.air=[...g.getImageData(0,0,1,1).data].slice(0,3).map(n=>Math.round(n*dim))
}
// How much air there is between here and the shore.
const seaHaze={fog:.8,snow:.62,rain:.55,storm:.42,overcast:.34,day:.4,dawn:.42,dusk:.34,clouds:.16,clear:.14,night:.2}
// size is the picture's width against the card's. lit things wait until dark has fallen.
const shoreLook={city:{size:1.2,haze:1.5},citynight:{size:1.2,haze:.4,lit:true},stadium:{size:.98,haze:.3,lit:true},peaks:{size:1.75,haze:.7},island:{size:1.45,haze:1},sails:{size:1.04,haze:0}}
function seaShore(at,lit){
 const {g,s,W,H,horizon,scale,t,still}=at
 for(const name of Object.keys(s.props)){
  const look=shoreLook[name],img=s.props[name]
  if(!look||!img||!!look.lit!==lit)continue
  const w=Math.round(W*look.size),h=Math.round(w*img.height/img.width),key=name+w+scale
  if(s.shoreKey!==key){
   s.shoreKey=key
   const c=document.createElement('canvas');c.width=w*scale;c.height=h*scale
   const k=c.getContext('2d');k.imageSmoothingQuality='high';k.drawImage(img,0,0,c.width,c.height)
   const air=seaAir(s),thick=Math.min(.92,seaHaze[s.kind]*look.haze),mist=k.createLinearGradient(0,0,0,c.height)
   // Air is thicker close to the water.
   mist.addColorStop(0,`rgba(${air},${thick*.6})`);mist.addColorStop(1,`rgba(${air},${Math.min(.95,thick*1.25)})`)
   k.globalCompositeOperation='source-atop';k.fillStyle=mist;k.fillRect(0,0,c.width,c.height)
   s.shore=c
  }
  const left=(W-w)/2,drift=name==='sails'&&!still?Math.sin(t*.12)*5:0,c=s.shore
  g.globalAlpha=s.kind==='fog'?.5:1
  g.drawImage(c,left+drift,horizon-h+.5,w,h)
  // The mirror image, shorter and broken up by the waves.
  const tall=Math.min(H-horizon,h*.8)
  for(let d=0;d<tall;){
   const step=Math.max(1,1+d/40),from=c.height*(1-(d+step)/(h*.8))
   if(from<0)break
   g.globalAlpha=(lit?.62:.42)*Math.pow(1-d/tall,1.3)*(s.kind==='fog'?.4:1)
   g.drawImage(c,0,from,c.width,step/(h*.8)*c.height,left+drift+at.sway(d,3.2),horizon+d,w,step+.5)
   d+=step
  }
  g.globalAlpha=1
 }
 if(lit&&s.props.stadium)for(const x of [.07,.167,.833,.93])seaGlow(g,(x-.5)*W*.98+W/2,horizon-W*.98*(x<.1||x>.9?.182:.142),W*.12,'214,232,255',.55)
 if(lit&&s.extras.includes('beams'))beams(at)
 if(lit&&s.extras.includes('fireworks'))fireworks(at)
 if(lit&&s.props.lantern)lanterns(at)
 if(!lit&&s.extras.includes('plane')&&(s.kind==='clear'||s.kind==='day'||s.kind==='dawn'||s.kind==='dusk'))contrail(at)
}
function seaGlow(g,x,y,r,color,strength){
 const light=g.createRadialGradient(x,y,0,x,y,r)
 light.addColorStop(0,`rgba(${color},${strength})`);light.addColorStop(.35,`rgba(${color},${strength*.32})`);light.addColorStop(1,`rgba(${color},0)`)
 g.globalCompositeOperation='lighter';g.fillStyle=light;g.fillRect(x-r,y-r,r*2,r*2);g.globalCompositeOperation='source-over'
}
// Stage lights beyond the skyline, sweeping slowly.
function beams({g,W,horizon,t}){
 g.save();g.globalCompositeOperation='lighter'
 const from=[.2,.36,.64,.8],colors=['255,196,140','196,206,255','255,176,196','214,226,255']
 from.forEach((x,i)=>{
  const lean=(x<.5?-.16:.16)+Math.sin(t*.22+i*1.7)*.2,length=horizon*1.15
  g.save();g.translate(x*W,horizon-4);g.rotate(lean)
  const light=g.createLinearGradient(0,0,0,-length)
  light.addColorStop(0,`rgba(${colors[i]},.34)`);light.addColorStop(.5,`rgba(${colors[i]},.11)`);light.addColorStop(1,`rgba(${colors[i]},0)`)
  g.fillStyle=light
  // Three cones inside each other, so the sides are soft.
  for(const wide of [.03,.055,.085]){g.beginPath();g.moveTo(-1.5,0);g.lineTo(-length*wide,-length);g.lineTo(length*wide,-length);g.lineTo(1.5,0);g.fill()}
  g.restore()
  seaGlow(g,x*W,horizon-3,W*.09,colors[i],.4);g.globalCompositeOperation='lighter'
 })
 g.restore()
}
// Long-exposure fireworks: every spark leaves a line that bends as it falls.
function fireworks({g,s,W,H,horizon,t,still}){
 const life=3.4,colors=['255,206,128','255,236,206','255,150,140','168,196,255']
 g.save();g.globalCompositeOperation='lighter';g.lineCap='round'
 for(let lane=0;lane<3;lane++){
  const clock=(still?1.15+lane*3.4:t)+lane*1.45,turn=Math.floor(clock/4.35),age=still?1+lane*.25:clock-turn*4.35
  if(age>life)continue
  const seed=n=>{const v=Math.sin(turn*91.7+lane*37.3+n*12.9898)*43758.5453;return v-Math.floor(v)}
  const x=W*((lane===0?.04:lane===1?.7:.1)+seed(1)*.24),y=horizon*(.2+seed(2)*.24),size=W*(.13+seed(3)*.08),color=colors[Math.floor(seed(4)*4)]
  const open=1-Math.exp(-age*3),fade=Math.max(0,1-Math.pow(age/life,1.6)),sparks=54
  for(let i=0;i<sparks;i++){
   // Points spread over a ball, so the middle is denser, as in a real shell.
   const up=1-2*(i+.5)/sparks,around=i*2.39996+seed(5)*6,flat=Math.sqrt(1-up*up),dx=Math.cos(around)*flat,dy=up,reach=size*(.86+seed(i+9)*.2)
   const end=open*reach,start=Math.max(0,open-.42)*reach,drop=age*age*W*.007
   const ex=x+dx*end,ey=y+dy*end+drop,line=g.createLinearGradient(x+dx*start,y+dy*start+drop*.4,ex,ey)
   line.addColorStop(0,`rgba(${color},0)`);line.addColorStop(1,`rgba(${color},${.95*fade})`)
   g.strokeStyle=line;g.lineWidth=1.25
   g.beginPath();g.moveTo(x+dx*start,y+dy*start+drop*.4);g.quadraticCurveTo(x+dx*(start+end)/2,y+dy*(start+end)/2+drop*.6,ex,ey);g.stroke()
  }
  seaGlow(g,x,y,size*1.7,color,.5*fade*Math.exp(-age*.9)+.05*fade)
  // Its light on the water.
  g.save();g.translate(x,horizon+(H-horizon)*.3);g.scale(.45,1);seaGlow(g,0,0,(H-horizon)*.75,color,.2*fade);g.restore();g.globalCompositeOperation='lighter'
 }
 g.restore()
}
// Paper lanterns, rising out of sight and starting again.
function lanterns({g,s,W,H,horizon,t,still}){
 const img=s.props.lantern
 for(let i=0;i<11;i++){
  const near=[1,.36,.62,.28,.8,.42,.24,.55,.3,.7,.34][i],lane=[.1,.3,.9,.2,.78,.95,.68,.04,.4,.24,.62][i]
  const travel=((i*.377+(still?0:t*.011*(.6+near)))%1),y=horizon*(1.02-travel*1.2),x=W*lane+Math.sin((still?0:t*.35)+i*2)*5*near
  const w=W*.092*near,h=w*img.height/img.width,shine=Math.min(1,travel*9)*(.93+.07*Math.sin(t*3+i*5))
  g.globalAlpha=shine
  g.drawImage(img,x-w/2,y-h/2,w,h);g.globalAlpha=1
  seaGlow(g,x,y+h*.1,w*1.7,'255,150,60',.26*shine)
  // A streak of the same light on the sea below it.
  g.save();g.translate(x,horizon+(H-horizon)*(.12+near*.4));g.scale(.16,1);seaGlow(g,0,0,(H-horizon)*.34*(.5+near),'255,160,80',.34*shine*(1-travel*.6));g.restore()
 }
}
function contrail({g,W,horizon,t,still}){
 const far=still?.6:(t*.012)%1.5,x0=W*(-.1),y0=horizon*.62,x=W*(-.1+far*1.2),y=y0-far*horizon*.46
 const line=g.createLinearGradient(x0,y0,x,y);line.addColorStop(0,'rgba(255,255,255,0)');line.addColorStop(.6,'rgba(255,255,255,.35)');line.addColorStop(.97,'rgba(255,255,255,.9)');line.addColorStop(1,'rgba(255,255,255,0)')
 g.fillStyle=line
 // Wide and faint where it has had time to spread.
 for(const [old,young] of [[3.6,.7],[2.2,.5]]){g.beginPath();g.moveTo(x0,y0-old);g.lineTo(x,y-young);g.lineTo(x,y+young);g.lineTo(x0,y0+old);g.fill()}
}
// Things that float near the bottle, over its reflection.
function seaFront(at){
 const {g,s,W,H,horizon,foot,t,still,dark}=at,deep=H-horizon
 if(s.props.petals){
  const img=s.props.petals,w=W*1.16,h=w*img.height/img.width,dx=still?0:Math.sin(t*.16)*3
  g.globalAlpha=s.night?.5:dark?.72:.96
  g.drawImage(img,(W-w)/2+dx,horizon+deep*.05+(still?0:Math.sin(t*.8)*.6),w,h);g.globalAlpha=1
 }
 const img=s.props.candle
 if(img)for(const [x,down,size,i] of [[.3,.13,.05,0],[.79,.16,.058,1],[.13,.24,.085,2],[.9,.4,.11,3],[.17,.5,.122,4]]){
  const w=W*size*1.35,h=w*img.height/img.width,bob=still?0:Math.sin(t*.9+i*1.9)*.7*size*9,y=horizon+deep*down+bob,cx=W*x+(still?0:Math.sin(t*.13+i)*2)
  const flame=still?1:.9+.07*Math.sin(t*7.3+i*3)+.05*Math.sin(t*12.1+i*7)
  // Light on the water first, then the mirrored glass, then the candle itself.
  g.save();g.translate(cx,y+h*.55);g.scale(.42,1);seaGlow(g,0,0,h*1.25,'255,150,64',.42*flame);g.restore()
  g.save();g.globalAlpha=.32;g.translate(cx+at.sway(20,1.2),y+h*.36);g.scale(1,-1);g.drawImage(img,-w/2,-h*.36,w,h);g.restore()
  g.drawImage(img,cx-w/2,y-h*.62,w,h)
  seaGlow(g,cx,y-h*.2,w*1.25,'255,158,74',.34*flame)
 }
}
// Low cloud sliding over the water.
function mistOver({g,W,H,horizon,t},strength){
 for(let i=0;i<4;i++){
  const x=W*(.5+.55*Math.sin(t*.05*(1+i*.3)+i*2.1)),y=horizon+(i-1.6)*H*.05
  g.save();g.translate(x,y);g.scale(1,.13);const mist=g.createRadialGradient(0,0,0,0,0,W*.7)
  mist.addColorStop(0,`rgba(244,246,247,${strength})`);mist.addColorStop(1,'rgba(244,246,247,0)')
  g.fillStyle=mist;g.fillRect(-W*.7,-W*.7,W*1.4,W*1.4);g.restore()
 }
}
// Lightning inside the clouds. One slow bloom every so often, never a strobe.
function lightning({g,W,horizon,t,still}){
 if(still)return
 const turn=Math.floor(t/8.5),age=t-turn*8.5,power=age<.12?age/.12:Math.exp(-(age-.12)*3.2)
 if(power<.02)return
 const v=Math.sin(turn*78.233)*43758.5453,x=W*(.12+.76*(v-Math.floor(v)))
 g.save();g.translate(x,horizon*.52);g.scale(1,.5);seaGlow(g,0,0,W*.6,'206,218,255',.5*power);g.restore()
}
// Falling rain and snow, in depth. Each layer is a picture made once that wraps around at
// its edges, so moving it is cheap. Far layers fall behind the bottle and near ones in
// front of it. The nearest flakes and drops are out of focus, as they are for a camera.
const fallLayers={}
function fallLayer(name,size,draw){
 return fallLayers[name]??=(()=>{
  const c=document.createElement('canvas');c.width=c.height=size*2
  const g=c.getContext('2d');g.scale(2,2)
  let n=0;const seed=[...name].reduce((a,x)=>a*31+x.charCodeAt(0)|0,7),random=()=>{const v=Math.sin(seed+ ++n*12.9898)*43758.5453;return v-Math.floor(v)}
  // Whatever crosses an edge is drawn again on the other side.
  draw((x,y,reach,paint)=>{for(const dx of [-size,0,size])for(const dy of [-size,0,size])if(x+dx>-reach&&x+dx<size+reach&&y+dy>-reach&&y+dy<size+reach){g.save();g.translate(x+dx,y+dy);paint(g);g.restore()}},random)
  return {c,size}
 })()
}
function flakes(count,small,big,strength,focus){
 return (put,random)=>{for(let i=0;i<count;i++){
  const r=small+(big-small)*random()**2.4,a=strength*(.45+.55*random()),turn=random()*3.14,long=1+random()*.55,x=random(),y=random()
  put(x*300,y*300,r*2.4,g=>{
   g.rotate(turn);g.scale(1,1/long)
   const f=g.createRadialGradient(0,0,0,0,0,r*long)
   // Sharp ones have a bright core. Blurred ones are an even disc with a soft rim.
   f.addColorStop(0,`rgba(250,252,255,${a})`);f.addColorStop(focus,`rgba(248,251,255,${a*.86})`);f.addColorStop(1,'rgba(246,250,255,0)')
   g.fillStyle=f;g.beginPath();g.arc(0,0,r*long,0,7);g.fill()
  })
 }}
}
function streaks(count,length,wide,strength,lean){
 return (put,random)=>{for(let i=0;i<count;i++){
  const l=length*(.55+.45*random()),a=strength*(.3+.7*random()),x=random()*300,y=random()*300,w=wide*(.7+.6*random())
  put(x,y,l+4,g=>{
   const f=g.createLinearGradient(0,0,-l*lean,l);f.addColorStop(0,'rgba(226,234,242,0)');f.addColorStop(.55,`rgba(226,234,242,${a})`);f.addColorStop(1,'rgba(226,234,242,0)')
   g.strokeStyle=f;g.lineWidth=w;g.lineCap='round';g.beginPath();g.moveTo(0,0);g.lineTo(-l*lean,l);g.stroke()
  })
 }}
}
function fallOver(g,{c,size},W,H,x,y){
 const left=((x%size)+size)%size-size,top=((y%size)+size)%size-size
 for(let a=left;a<W;a+=size)for(let b=top;b<H;b+=size)g.drawImage(c,a,b,size,size)
}
function weatherOver({g,s,W,H,scale,t,dark}){
 const snow=s.kind==='snow',hard=s.kind==='storm'||s.wind,dim=dark||s.night,near=s.near
 if(near.width!==Math.round(W*scale)||near.height!==Math.round(H*scale)){near.width=Math.round(W*scale);near.height=Math.round(H*scale)}
 const n=near.getContext('2d');n.setTransform(scale,0,0,scale,0,0);n.clearRect(0,0,W,H)
 const layers=snow?[
  // name, how it looks, fall and drift in points a second, sway, strength, in front
  ['snow1',flakes(1500,.3,.75,.8,.3),17,2,1,.8],['snow2',flakes(520,.5,1.3,.95,.38),30,4,3,.95],
  ['snow3',flakes(95,.9,2.2,.95,.45),50,7,6,.95,1],['snow4',flakes(13,3,7,.34,.7),86,13,10,1,1]
 ]:[
  [hard?'rain1h':'rain1',streaks(260,hard?15:12,.45,.34,hard?.2:.035),hard?520:430,0,0,1],[hard?'rain2h':'rain2',streaks(80,hard?32:25,.65,.4,hard?.2:.035),hard?760:620,0,0,1],
  [hard?'rain3h':'rain3',streaks(12,hard?62:48,1.15,.26,hard?.2:.035),hard?1050:860,0,0,1,1]
 ]
 for(const [name,draw,fall,drift,sway,strength,front] of layers){
  const y=t*fall,lean=snow?(hard?.8:0)*fall*t+t*drift+Math.sin(t*.5+fall)*sway:-y*(hard?.2:.035),to=front?n:g
  to.globalAlpha=strength*(dim?snow?.8:.7:1);fallOver(to,fallLayer(name,300,draw),W,H,lean,y);to.globalAlpha=1
 }
 seaFade(n,W,H,dark)
}
