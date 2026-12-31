// Finds arms, hands, neck, chest, legs and the rest in the live camera picture, so a scent can
// stay marked on the exact skin it was sprayed on. Everything runs on the phone. No picture is
// sent anywhere. Load it with import('/body.js') when the scent map opens, never before:
// openTracker() then fetches about 17 MB from /body/, once.
//
// Everything above "In the browser" is plain geometry and runs in node, see
// scripts/body-test.mjs. Positions are pixels of the raw camera picture, not mirrored.
// Left and right are the person's own.
//
// A spot is {x,y,size,angle,score,flip,side?}. `size` is about as wide as that body part.
// `angle` points up the arm toward the elbow, or down the body. `flip` is 1 or -1 and says
// which way "toward the thumb" (or the throat, or the outside) lies, so a mark keeps to its
// own edge of the wrist on either hand and either side. A forearm, upper arm, thigh and shin
// also have `long`, from joint to joint: along those a mark keeps its share of the way.
const HOLD=250
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n)),far=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}),middle=(...p)=>({x:p.reduce((n,q)=>n+q.x,0)/p.length,y:p.reduce((n,q)=>n+q.y,0)/p.length})
const toward=(a,b)=>{const d=far(a,b)||1;return {x:(b.x-a.x)/d,y:(b.y-a.y)/d}}
const move=(p,dir,n)=>({x:p.x+dir.x*n,y:p.y+dir.y*n}),side90=d=>({x:-d.y,y:d.x}),dot=(a,b)=>a.x*b.x+a.y*b.y
const within=(p,w,h,room=0)=>p.x>=-room&&p.y>=-room&&p.x<=w+room&&p.y<=h+room
const pixels=(points,w,h)=>points.map(p=>({x:p.x*w,y:p.y*h,v:p.visibility??1}))
const spot=(at,size,dir,flip,score,side,long)=>({x:at.x,y:at.y,size,angle:Math.atan2(dir.y,dir.x),flip,score,...(side?{side}:{}),...(long?{long}:{})})
// Which way the thumb lies, across the arm, seen from this side of this arm.
const thumbSide=(right,inner)=>right===inner?-1:1

// One hand from the hand model: where it is, how big, and which of its sides faces us.
// `turn` is negative for the palm of a right hand and the back of a left one.
export function readHand(points,w,h){
 const p=pixels(points,w,h),knuckles=middle(p[5],p[9],p[13],p[17]),wrist=p[0]
 // Pixels per centimeter, from an adult hand. Whichever length is less foreshortened wins.
 const cm=Math.max(far(wrist,knuckles)/8.5,far(p[5],p[17])/6.5)
 const a={x:p[5].x-wrist.x,y:p[5].y-wrist.y},b={x:p[17].x-wrist.x,y:p[17].y-wrist.y}
 return {wrist,knuckles,cm,dir:toward(knuckles,wrist),turn:(a.x*b.y-a.y*b.x)/(cm*cm*50)}
}
export function handSpots(hand,{right,inner,score=1,elbow},w,h){
 const L=right?'R':'L',{wrist,knuckles,cm}=hand,out={}
 // With the elbow in view the forearm is known. Otherwise it is taken to follow the hand.
 const known=elbow&&far(elbow,wrist)>8*cm,dir=known?toward(wrist,elbow):hand.dir
 const at=move(wrist,dir,2*cm),flip=thumbSide(right,inner),side=inner?'inner':'back'
 if(within(at,w,h))out['wrist'+L]=spot(at,6*cm,dir,flip,score,side)
 if(within(wrist,w,h))out['fore'+L]=spot(wrist,7*cm,dir,flip,score,side,known?far(elbow,wrist):24*cm)
 const palm=mix(wrist,knuckles,.6)
 if(within(palm,w,h))out['hand'+L]=spot(palm,8*cm,hand.dir,flip,score,side)
 return out
}
// The body model always answers with a whole body, also for a lone arm. Only believe it when
// it is sure of both shoulders and the face. An arm it can't see, crossed or behind something,
// it guesses, up to a hand's length off, with a visibility of up to .8. An arm in plain view
// gets .9 and more. `shown` names the spots of the last look, which stay a little longer.
export function poseSpots(points,w,h,shown){
 const p=pixels(points,w,h),[nose]=p,[earL,earR]=[p[7],p[8]],[L,R]=[p[11],p[12]],out={}
 const wide=far(L,R)
 if(Math.min(L.v,R.v)<.6||nose.v<.5||!within(nose,w,h)||!within(middle(L,R),w,h))return null
 const mid=middle(L,R),ears=middle(earL,earR),hips=middle(p[23],p[24]),sure=i=>p[i].v>=.5&&within(p[i],w,h)
 const left=toward(R,L),square={x:left.y,y:-left.x},head=toward(ears,mid)
 let down=dot(square,head)<0?{x:-square.x,y:-square.y}:square
 const torso=sure(23)&&sure(24)
 if(torso)down=toward(mid,hips)
 // Nobody holds the phone upside down, but an invented body often is, or is bent in two.
 if(down.y<.2||torso&&dot(square,down)**2<.25)return null
 const cm=Math.max(wide/34,far(earL,earR)/16,torso?far(mid,hips)/50:0)
 // Too far away to mark anything. Shoulders alone won't tell, they narrow as someone turns.
 if(cm*34<.08*w)return null
 // Facing us, their left is on the right of the picture. From behind, no front to mark.
 const front=dot(side90(down),left)<0
 const add=(name,at,size,dir,flip,score,long)=>{if(within(at,w,h))out[name]=spot(at,size,dir,flip,score,'',long)}
 for(const [k,s,shoulder,ear,out1] of [['L',1,L,earL,left],['R',-1,R,earR,{x:-left.x,y:-left.y}]]){
  const outer=s===1?-1:1,shape=front?1:-1,right=k==='R'
  if(shoulder.v>=.6)add('shoulder'+k,move(shoulder,down,1*cm),11*cm,down,outer*shape,shoulder.v)
  if(front){
   // A turned head hides the side of the neck it turns to.
   const turned=dot({x:nose.x-ears.x,y:nose.y-ears.y},out1)/(cm*7.5)
   if(turned<.6)add('neck'+k,move(mix(mid,ears,.42),out1,5*cm),6*cm,down,-outer,Math.min(ear.v,shoulder.v))
  }
  const [e,wr]=right?[p[14],p[16]]:[p[13],p[15]],[ei,wi]=right?[14,16]:[13,15]
  const arm=Math.max(cm*.8,far(e,wr)/25)
  const clear=(i,name,least)=>sure(i)&&p[i].v>=least-(shown&&name+k in shown?.2:0)
  // Up the upper arm, because the forearm comes and goes from view and would swing it around.
  if(clear(ei,'elbow',.8)&&front)add('elbow'+k,e,8*arm,toward(e,shoulder),thumbSide(right,true),e.v)
  // The body model can't tell the inside of a wrist from the back, so no side here.
  if(sure(ei)&&clear(wi,'wrist',.85)){
   add('wrist'+k,move(wr,toward(wr,e),2*arm),6*arm,toward(wr,e),thumbSide(right,true),wr.v*.8)
   add('fore'+k,wr,7*arm,toward(wr,e),thumbSide(right,true),wr.v*.8,far(e,wr))
  }
  if(!front)continue
  if(clear(ei,'upper',.8)&&shoulder.v>=.6)add('upper'+k,shoulder,10*cm,toward(shoulder,e),-outer,e.v,far(shoulder,e))
  const [hip,knee,foot]=right?[24,26,28]:[23,25,27]
  if(sure(hip)&&sure(knee)&&clear(knee,'thigh',.8))add('thigh'+k,p[hip],16*cm,toward(p[hip],p[knee]),-outer,p[knee].v,far(p[hip],p[knee]))
  if(sure(knee)&&sure(foot)&&clear(foot,'shin',.8))add('shin'+k,p[knee],11*cm,toward(p[knee],p[foot]),-outer,p[foot].v,far(p[knee],p[foot]))
 }
 if(front&&Math.min(earL.v,earR.v)>=.5)add('head',ears,16*cm,toward(ears,mid),-1,nose.v)
 if(front)add('chest',move(mid,down,11*cm),14*cm,down,-1,Math.min(L.v,R.v))
 return {spots:out,cm,wristL:p[15].v>=.5?p[15]:null,wristR:p[16].v>=.5?p[16]:null,elbowL:p[13].v>=.75?p[13]:null,elbowR:p[14].v>=.75?p[14]:null}
}

// How far from its spot a tap still counts, in spot sizes: [back, onward, across], and how wide
// that part is in centimeters. A long part counts from its middle, in shares of its length.
const parts={
 wrist:[-.7,1.2,.8,6],hand:[-1.7,.6,1.05,8],fore:[.55,.55,.85,7],elbow:[-.9,.9,.8,8],
 upper:[.55,.5,.75,10],neck:[-1.4,.9,.8,6],chest:[-.9,3,1.6,14],shoulder:[-.7,.8,.75,11],
 head:[-1.1,.6,.7,16],thigh:[.55,.55,.75,16],shin:[.55,.55,.75,11]}
const kind=name=>name.replace(/[LR]$/,''),limb=/^(wrist|hand|fore|elbow|upper|shoulder)/
// A tap anywhere on a body part belongs to the nearest spot, and `u` and `v` say how far from it.
// An arm held in front of the body wins, since that is what the finger touches.
export function place(tap,frame){
 let best=null,least=1e9
 for(const [name,s] of Object.entries(frame?.spots||{})){
  const dx=tap.x-s.x,dy=tap.y-s.y,c=Math.cos(s.angle),n=Math.sin(s.angle)
  const u=(dx*c+dy*n)/(s.long||s.size),v=(dy*c-dx*n)/s.size*s.flip,[a,b,across,cm]=parts[kind(name)]
  // Without the elbow in view the arm's direction is a guess, a little further off up the arm.
  const off=s.long?Math.hypot((u-a)/b,v/(across+(s.side?.3*Math.max(u,0):0))):Math.hypot(u/(u<0?a:b),v/across)
  // Fingers spread and wrists bend, so skin a little outside the usual shape counts as well.
  if(off>=1&&Math.hypot(dx,dy)*(1-1/off)>3.5*s.size/cm)continue
  const rank=off+(limb.test(name)?0:1)
  if(rank<least){least=rank;best={spot:name,u:+u.toFixed(3),v:+v.toFixed(3),...(s.side?{side:s.side}:{})}}
 }
 return best
}
export function project(mark,frame){
 const s=mark&&Object.hasOwn(frame?.spots||{},mark.spot)?frame.spots[mark.spot]:null
 // The inside of a wrist is out of sight while its back faces the camera.
 if(!s||mark.side&&s.side&&mark.side!==s.side)return null
 // The body model can't tell the sides and takes every arm for its inside. When only one of the
 // two looks knew, the arm most likely hasn't turned, so the mark stays where it was touched.
 const flip=(mark.side||'inner')===(s.side||'inner')?s.flip:-s.flip
 const v=mark.v*flip*s.size,u=mark.u*(s.long||s.size),c=Math.cos(s.angle),n=Math.sin(s.angle)
 return {x:s.x+u*c-v*n,y:s.y+u*n+v*c,size:s.size,cm:s.size/parts[kind(mark.spot)][3],score:s.score}
}

// One-euro filter: steady when still, quick when moving. Speeds are in spot sizes a second,
// so near and far behave alike.
export function smoother({still=1.5,quick=3}={}){
 let last=null,t0=0,speed={x:0,y:0,a:0,z:0}
 const ease=(cut,dt)=>1/(1+1/(2*Math.PI*cut*dt))
 const run=(s,t)=>{
  if(!last||t-t0>600){last={...s};t0=t;speed={x:0,y:0,a:0,z:0};return last}
  const dt=clamp((t-t0)/1000,.001,.5);t0=t
  const turn=Math.atan2(Math.sin(s.angle-last.angle),Math.cos(s.angle-last.angle))
  const step={x:(s.x-last.x)/s.size,y:(s.y-last.y)/s.size,a:turn,z:Math.log(s.size/last.size)}
  for(const k in step)speed[k]+=ease(2,dt)*(step[k]/dt-speed[k])
  const pace=Math.hypot(speed.x,speed.y),k=ease(still+quick*pace,dt),ka=ease(still+quick*Math.abs(speed.a),dt),kz=ease(still+quick*Math.abs(speed.z),dt)
  last={...s,x:last.x+step.x*s.size*k,y:last.y+step.y*s.size*k,angle:last.angle+step.a*ka,size:last.size*Math.exp(step.z*kz),...(s.long?{long:last.long+(s.long-last.long)*kz}:{})}
  return last
 }
 return Object.assign(run,{speed:()=>speed})
}

// Puts both models' answers together over time. `hands` and `pose` take their raw results.
export function fusion(){
 let known=[],body=null,wrong=0,bodyAt=-1e9,handAt=-1e9,handCm=0,maybe=-1e9,w=0,h=0
 const from={hand:new Map(),pose:new Map()},ran={hand:-1e9,pose:-1e9},smooth=new Map()
 const store=(source,spots,t)=>{for(const [k,s] of Object.entries(spots))from[source].set(k,{s,t});ran[source]=t}
 const sized=(a,b)=>{if(a!==w||b!==h){known=[];body=null;from.hand.clear();from.pose.clear();smooth.clear();w=a;h=b}}
 return {
  hands(result,a,b,t){
   sized(a,b)
   const near=t-bodyAt<600?body:null
   let list=(result.landmarks||[]).map((points,i)=>{
    // The model names hands as if it looked in a mirror, so the names swap here.
    const c=(result.handedness?.[i]||result.handednesses?.[i]||[])[0]||{score:.5,categoryName:'Left'}
    return {...readHand(points,w,h),score:c.score,right:HAND_NAMES_MIRRORED===(c.categoryName==='Left')?c.score:1-c.score}
   })
   // The same hand is sometimes found twice.
   list=list.filter((x,i)=>!list.some((y,j)=>far(x.knuckles,y.knuckles)<3*x.cm&&(y.score>x.score||y.score===x.score&&j<i)))
   const next=[],pairs=list.flatMap(x=>known.filter(k=>t-k.t<500).map(k=>({x,k,d:far(k.knuckles,x.knuckles)/x.cm}))).filter(p=>p.d<10).sort((a,b)=>a.d-b.d),was=new Map()
   // Nearest first, so a second hand can't take the place of the one already followed.
   for(const {x,k} of pairs)if(!was.has(x)&&![...was.values()].includes(k))was.set(x,k)
   for(const x of list){
    const same=was.get(x)
    // The model may waver on left or right for a frame. A followed hand doesn't change sides.
    const right=same?same.right*.85+x.right*.15:x.right
    next.push({...x,right,old:same,t,turn:same&&Math.abs(x.turn)<.15?same.turn:x.turn})
   }
   if(near)for(const x of next){
    const [l,r]=[near.wristL,near.wristR].map(p=>p?far(p,x.wrist)/x.cm:1e3)
    // The body knows whose arm it is, if this hand is clearly at the end of one of them.
    // A wrist it only guesses is often put on the other hand.
    if(Math.min(l,r)<7&&Math.abs(l-r)>5&&(l<r?near.wristL:near.wristR).v>=.8){x.right=r<l?1:0;x.sure=true}
   }
   if(next.length===2&&next[0].right>.5===next[1].right>.5){
    // One person has one of each. Rename the doubtful one, or if there is no doubt it is
    // someone else's hand, so stay with the one already followed, or else the nearer.
    const [a,b]=next,doubt=x=>x.sure?9:Math.abs(x.right-.5),weak=doubt(a)<doubt(b)?a:b
    if(doubt(weak)<.25)weak.right=1-weak.right
    else next.splice((!!a.old===!!b.old?a.cm<b.cm:!a.old)?0:1,1)
   }
   const spots={}
   for(const x of next){
    delete x.old
    const right=x.right>.5
    Object.assign(spots,handSpots(x,{right,inner:x.turn<0===right,score:x.score,elbow:near?.[right?'elbowR':'elbowL']},w,h))
   }
   known=next
   if(next.length){handAt=t;handCm=Math.max(...next.map(x=>x.cm))}
   // A hand that turned over took every part of its old side along.
   for(const L of 'LR')for(const part of ['wrist','hand','fore']){
    const side=(spots['hand'+L]||spots['wrist'+L]||spots['fore'+L])?.side
    if(side&&!spots[part+L]&&from.hand.get(part+L)?.s.side!==side)from.hand.delete(part+L)
   }
   store('hand',spots,t)
  },
  pose(result,a,b,t){
   sized(a,b)
   const points=result.landmarks?.[0]
   let seen=points&&poseSpots(points,w,h,t-bodyAt<600?body?.spots:null)
   // A hand far too big for this body means the body was read into a picture of a hand.
   if(seen&&t-handAt<1200&&handCm>2.8*seen.cm)seen=null
   wrong=points&&!seen?wrong+1:0
   // And a body counts from its second look.
   if(seen){const again=t-maybe<1500;maybe=t;if(again){body=seen;bodyAt=t}else seen=null}else maybe=-1e9
   store('pose',seen?seen.spots:{},t)
  },
  seen:t=>({hand:t-handAt<500,body:t-bodyAt<500}),
  // The model holds on to whatever it took for a body and won't look for another. After a few
  // answers that can't be right, it has to be made to let go.
  stuck:()=>wrong>=4&&!(wrong=0),
  // A body was seen once and wants its second look.
  unsure:t=>t-maybe<1500&&t-bodyAt>=1500,
  frame(t,a=w,b=h){
   if(a!==w||b!==h)sized(a,b)
   const spots={}
   for(const source of ['pose','hand'])for(const [k,{s,t:at}] of from[source]){
    const age=t-at,missed=ran[source]>at
    if(missed&&age>HOLD||age>900){from[source].delete(k);continue}
    spots[k]={...s,at,score:s.score*(missed?1-.6*age/HOLD:1)}
   }
   // With crossed arms the body model puts both wrists on the one hand it sees.
   for(const [a,b] of [['wristL','wristR'],['wristR','wristL']]){
    const guess=spots[a],hand=spots[b]
    if(guess&&hand&&hand.side&&!guess.side&&far(guess,hand)<1.6*hand.size){delete spots[a];delete spots[a.replace('wrist','fore')]}
   }
   for(const k of [...smooth.keys()])if(!spots[k])smooth.delete(k)
   for(const [k,s] of Object.entries(spots)){
    let f=smooth.get(k)
    if(!f)smooth.set(k,f={run:smoother(),at:-1})
    // Only a new measurement moves a spot. A repeated one would look like standing still.
    if(f.at!==s.at){f.at=s.at;f.out=f.run(s,s.at)}
    // Between two looks a moving arm goes on moving. A still one stays put.
    const v=f.run.speed(),pace=Math.hypot(v.x,v.y),on=clamp((pace-.4)/1.2,0,1)*clamp(t-s.at,0,130)*.0008
    const {at,...now}={...f.out,x:f.out.x+v.x*on*f.out.size,y:f.out.y+v.y*on*f.out.size,score:clamp(s.score,0,1)}
    spots[k]=now
   }
   return {spots,w,h,t,seen:this.seen(t)}
  }
 }
}
export const HAND_NAMES_MIRRORED=false

// Which model looks at this picture. Never both, so no frame pays twice.
export function schedule(){
 let turn=0
 const last={hand:-1e9,pose:-1e9}
 return (seen,t,unsure)=>{
  let use
  if(unsure)use='pose'
  else if(seen.hand&&!seen.body)use=t-last.pose>900?'pose':'hand' // a wrist held up close
  else if(seen.body&&!seen.hand)use=turn%3===2?'hand':'pose'
  else use=last.hand<=last.pose?'hand':'pose'
  turn++;last[use]=t
  return use
 }
}

// How much brighter a picture has to be for the models, which hardly find a hand in a dim room.
// `light` is its average, 0 to 255.
export const gain=light=>light<70?Math.min(6,110/Math.max(light,1)):1

// ---- In the browser ----
const base='/body/0.10.35/'
// Sizes in bytes, for an honest progress bar. The test checks them against the files.
export const files={'vision_wasm_internal.wasm':11153617,'hand_landmarker.task':7819105,'pose_landmarker_lite.task':5777746}
const failed=(reason,cause)=>Object.assign(Error('Body tracking: '+reason+(cause?.message?' ('+cause.message+')':''),{cause}),{reason})
const timed=(work,ms,late)=>new Promise((done,fail)=>{
 let over=false
 const clock=setTimeout(()=>{over=true;fail(Error('Timed out'))},ms)
 work.then(v=>{clearTimeout(clock);over?late?.(v):done(v)},e=>{clearTimeout(clock);fail(e)})
})
// The smallest module that uses SIMD. iPhones have it since iOS 16.4.
const simd=new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11])
const sheet=(w=300,h=150)=>{if(!globalThis.document)return new OffscreenCanvas(w,h);const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function supported(){
 try{
  if(!WebAssembly.validate(simd))return false
  const gl=sheet().getContext('webgl2')
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return !!gl
 }catch{return false}
}
async function download(onProgress,signal){
 const total=Object.values(files).reduce((a,b)=>a+b),got={}
 const tell=()=>onProgress?.(Math.min(1,Object.values(got).reduce((a,b)=>a+b,0)/total))
 return Promise.all(Object.keys(files).map(async name=>{
  // Stop when nothing arrives for a while, however long the whole download takes.
  const stop=new AbortController(),end=()=>stop.abort(signal?.reason)
  let clock
  const alive=()=>{clearTimeout(clock);clock=setTimeout(()=>stop.abort(Error('Stalled')),30000)}
  signal?.addEventListener('abort',end)
  if(signal?.aborted)end()
  try{
   alive()
   const r=await fetch(base+name,{signal:stop.signal})
   if(!r.ok||!r.body)throw Error(name+' '+r.status)
   const out=new Uint8Array(files[name]),reader=r.body.getReader()
   let at=0
   for(;;){
    const {done,value}=await reader.read()
    if(done)break
    alive()
    if(at+value.length>out.length)throw Error(name+' is too long')
    out.set(value,at);at+=value.length;got[name]=at;tell()
   }
   if(at!==out.length)throw Error(name+' is cut short')
   return out
  }catch(e){
   // A damaged copy may be the one sw.js kept, and it would fail every time.
   if(/too long|cut short/.test(e?.message))await globalThis.caches?.open('body-tracker').then(c=>c.delete(base+name)).catch(()=>{})
   throw e
  }finally{clearTimeout(clock);signal?.removeEventListener('abort',end)}
 }))
}
// The library passes its setup through two globals, so only one may start at a time.
let line=Promise.resolve()
const inLine=work=>{const next=line.then(work,work);line=next.catch(()=>{});return next}

// Measures the light twice a second and hands the models a brighter copy when it is dark.
function lamp(){
 const small=sheet(16,16),big=sheet(),eye=small.getContext('2d',{willReadFrequently:true}),pen=big.getContext('2d')
 let light=null,at=-1e9
 return {
  get light(){return light},
  look(source,w,h,t){
   if(t-at>500||t<at){
    at=t;eye.drawImage(source,0,0,16,16)
    const d=eye.getImageData(0,0,16,16).data
    let sum=0
    for(let i=0;i<d.length;i+=4)sum+=d[i]*.3+d[i+1]*.59+d[i+2]*.11
    const now=sum/256;light=light===null?now:light+(now-light)*.6
   }
   const more=gain(light)
   if(more===1)return source
   const k=Math.min(1,640/Math.max(w,h)),a=Math.round(w*k),b=Math.round(h*k)
   if(big.width!==a||big.height!==b){big.width=a;big.height=b}
   pen.globalCompositeOperation='copy';pen.drawImage(source,0,0,a,b)
   // Dodging with gray divides by what is left of white. Safari has no brightness filter here.
   const gray=Math.round(255*(1-1/more))
   pen.globalCompositeOperation='color-dodge';pen.fillStyle=`rgb(${gray},${gray},${gray})`;pen.fillRect(0,0,a,b)
   return big
  }
 }
}

// The two models, wherever they run: run(use,picture,w,h,t) answers with what one of them saw.
async function openEngine({onProgress,signal,delegate}={}){
 if(!supported())throw failed('unsupported')
 const canceled=()=>{if(signal?.aborted)throw failed('closed')}
 let vision,wasm,handModel,poseModel
 try{
  let code
  [vision,[code,handModel,poseModel]]=await Promise.all([import(base+'vision.js'),download(onProgress,signal)])
  wasm=await WebAssembly.compile(code)
 }catch(e){canceled();throw failed('load',e)}
 canceled()
 const start=(Task,model,how)=>inLine(()=>{
  const canvas=sheet()
  let broken
  const wrong=new Promise((_,fail)=>broken=fail)
  // Both models share one compiled copy of the library.
  self.Module={print(){},printErr(){},instantiateWasm(imports,done){WebAssembly.instantiate(wasm,imports).then(x=>done(x,wasm),broken);return {}}}
  const count=Task===vision.HandLandmarker?{numHands:2}:{numPoses:1}
  const made=Task.createFromOptions({wasmLoaderPath:base+'vision_wasm_internal.js',wasmBinaryPath:base+'vision_wasm_internal.wasm'},{baseOptions:{modelAssetBuffer:model.slice(),delegate:how},canvas,runningMode:'VIDEO',...count})
  const free=task=>{try{task.close()}catch{}canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()}
  return timed(Promise.race([made,wrong]),25000,free).then(task=>{
   let clock=0
   return {canvas,close:()=>free(task),run(source,t){clock=Math.max(clock+1,Math.round(t));return task.detectForVideo(source,clock)}}
  }).finally(()=>{self.Module=self.ModuleFactory=undefined})
 })
 const blank=sheet(256,256);blank.getContext('2d').fillRect(0,0,256,256)
 async function both(how){
  const made={}
  try{
   made.hand=await start(vision.HandLandmarker,handModel,how)
   canceled()
   made.pose=await start(vision.PoseLandmarker,poseModel,how)
   canceled()
   // The first run is the slow one. Get it done before the camera is waiting.
   made.hand.run(blank,1);made.pose.run(blank,1)
   const began=performance.now()
   made.hand.run(blank,2);made.pose.run(blank,2)
   return {...made,how,pace:performance.now()-began}
  }catch(e){made.hand?.close();made.pose?.close();throw e}
 }
 async function build(ways){
  let last,best=null
  for(const how of ways)try{
   const made=await both(how),slower=best&&best.pace<=made.pace?made:best
   if(slower){slower.hand.close();slower.pose.close()}
   if(slower!==made)best=made
   // Graphics that only pretend, or crawl, lose to the processor.
   if(best.pace<90)break
  }catch(e){
   last=e
   if(signal?.aborted){best?.hand.close();best?.pose.close();canceled()}
   console.warn('Body tracking on the '+how+' failed',e?.message)
  }
  if(!best)throw failed('load',last)
  return best
 }
 let models=await build(delegate?[delegate]:['GPU','CPU']),closed=false,mending=false,mends=0,mended=0
 const lit=lamp()
 // iPhone takes the graphics away from a page in the background. Start again, and on the
 // processor if that keeps happening.
 async function mend(){
  if(closed||mending)return
  mending=true
  // Only trouble that keeps coming back counts, not every trip to another app.
  if(performance.now()-mended>30000)mends=0
  models?.hand.close();models?.pose.close();models=null
  try{
   if(++mends>4)throw Error('Keeps failing')
   const fresh=await build(mends>2?['CPU']:['GPU','CPU'])
   if(closed){fresh.hand.close();fresh.pose.close()}else{models=fresh;watch()}
  }catch(e){engine.failed=true;console.warn(e?.message)}
  mended=performance.now();mending=false
 }
 const watch=()=>{const mine=models;for(const m of [mine.hand,mine.pose])m.canvas.addEventListener('webglcontextlost',()=>{if(models===mine)mend()})}
 watch()
 const engine={
  failed:false,
  get delegate(){return models?.how||null},
  // Nothing while it starts again.
  run(use,picture,w,h,t){
   if(closed||!models)return null
   const began=performance.now()
   try{
    const {landmarks,handedness}=models[use].run(lit.look(picture,w,h,t),t)
    return {landmarks,handedness,light:lit.light,spent:performance.now()-began}
   }catch(e){console.warn('Body tracking stopped',e?.message);mend();return null}
  },
  // Shows the body model an empty picture, so that it lets go of what it holds.
  forget(t){try{models?.pose.run(blank,t)}catch{}},
  close(){
   if(closed)return
   closed=true
   models?.hand.close();models?.pose.close()
   models=vision=wasm=handModel=poseModel=null
  }
 }
 return engine
}

// Looking at one picture takes a phone many times longer than a frame lasts. On the page that
// would hold up the camera and every touch, so it happens in a worker, body-worker.js.
export function serve(port){
 let engine=null
 port.onmessage=async({data:m})=>{
  if(m.open)return openEngine({delegate:m.delegate,onProgress:n=>port.postMessage({progress:n})}).then(e=>{engine=e;port.postMessage({ready:true,delegate:e.delegate})},e=>port.postMessage({error:e.reason||'load'}))
  if(m.forget)return engine?.forget(m.t)
  if(!m.picture)return
  let seen=null
  try{seen=engine.run(m.use,m.picture,m.w,m.h,m.t)}finally{m.picture.close()}
  port.postMessage({id:m.id,seen,failed:engine.failed,delegate:engine.delegate})
 }
 port.postMessage({hello:true})
}
function openWorker({onProgress,signal,delegate}={}){
 return new Promise((done,fail)=>{
  const worker=new Worker('/body-worker.js'),engine={failed:false,delegate:null}
  let answer=null,late,asked=0,silent=0,clock=setTimeout(()=>quit('worker'),8000),spare=null
  const quit=reason=>{clearTimeout(clock);worker.terminate();signal?.removeEventListener('abort',end);engine.failed=true;answer?.(null);fail(failed(reason))},end=()=>quit('closed')
  signal?.addEventListener('abort',end)
  worker.onerror=e=>{e.preventDefault?.();quit('worker')}
  worker.onmessage=({data:m})=>{
   if(m.hello){clearTimeout(clock);worker.postMessage({open:true,delegate})}
   else if('progress' in m)onProgress?.(m.progress)
   else if(m.error)quit(m.error)
   else if(m.ready){signal?.removeEventListener('abort',end);engine.delegate=m.delegate;done(engine)}
   else if(m.id===asked){clearTimeout(late);silent=0;engine.failed=m.failed;engine.delegate=m.delegate;answer?.(m.seen);answer=null}
  }
  // The models look at a small part of the picture at a time, so a smaller one does.
  const snap=async(video,w,h)=>{
   const k=Math.min(1,640/Math.max(w,h)),a=Math.round(w*k),b=Math.round(h*k)
   try{return await createImageBitmap(video,{resizeWidth:a,resizeHeight:b})}
   catch{
    spare??=sheet();if(spare.width!==a||spare.height!==b){spare.width=a;spare.height=b}
    spare.getContext('2d').drawImage(video,0,0,a,b);return createImageBitmap(spare)
   }
  }
  engine.run=async(use,video,w,h,t)=>{
   const picture=await timed(snap(video,w,h),4000,p=>p.close())
   if(engine.failed){picture.close();return null}
   return new Promise(ok=>{
    answer=ok
    // It may have been asleep with the phone, so one missing answer means nothing. A few in a
    // row mean that the phone ended it, which it does without a word.
    late=setTimeout(()=>{asked++;answer=null;ok(null);if(++silent>2)quit('worker')},4000)
    worker.postMessage({id:++asked,picture,use,w,h,t},[picture])
   })
  }
  engine.forget=t=>worker.postMessage({forget:true,t})
  engine.close=()=>{clearTimeout(late);engine.failed=true;worker.terminate();answer?.(null);answer=null}
 })
}

export async function openTracker(options={}){
 const {signal}=options
 if(signal?.aborted)throw failed('closed')
 let engine=null,apart=true
 try{
  if(!globalThis.Worker||!globalThis.OffscreenCanvas||!globalThis.createImageBitmap||options.worker===false)throw failed('worker')
  engine=await openWorker(options)
 }catch(e){
  if(signal?.aborted)throw failed('closed')
  // A phone that can't do this in a worker may still do it on the page.
  console.warn(e?.message);apart=false;engine=await openEngine(options)
 }
 let fused=fusion(),pick=schedule(),frame=null,shown=-1,free=0,busy=false,closed=false,light=null
 const cost={hand:0,pose:0}
 const take=(use,seen,w,h,t,mine=fused)=>{
  if(closed||!seen||mine!==fused)return
  light=seen.light
  fused[use==='hand'?'hands':'pose'](seen,w,h,t)
  if(use==='pose'&&fused.stuck())engine.forget(t)
  cost[use]=cost[use]?cost[use]*.9+seen.spent*.1:seen.spent
 }
 return {
  cost,place,project,
  get failed(){return engine.failed},
  get delegate(){return engine.delegate},
  get apart(){return apart},
  read(video,now=performance.now()){
   const w=video.videoWidth||video.naturalWidth||video.width||0,h=video.videoHeight||video.naturalHeight||video.height||0
   const ready=!closed&&!busy&&!engine.failed&&w&&h&&!(video.readyState<2),at=video.currentTime
   // One picture is looked at once, and the phone gets time between looks to draw and to cool.
   if(ready&&!(at!==undefined&&at===shown)&&now>=free){
    const use=pick(fused.seen(now),now,fused.unsure(now))
    shown=at
    if(apart){
     busy=true;free=now+30
     const mine=fused
     engine.run(use,video,w,h,now).then(seen=>{take(use,seen,w,h,now,mine)},()=>{}).finally(()=>busy=false)
    }else{
     const seen=engine.run(use,video,w,h,now)
     take(use,seen,w,h,now);
     // Each look holds up the page, so there are fewer. Marks glide on in between.
     free=now+Math.max(seen?.spent>8?80:0,(seen?.spent||0)*3.5)
    }
   }
   return frame={...fused.frame(now,w||frame?.w,h||frame?.h),light}
  },
  // Another camera sees something else. Nothing of the last one stays.
  reset(){fused=fusion();pick=schedule();frame=null;shown=-1;light=null},
  close(){if(closed)return;closed=true;engine.close();fused=fusion()}
 }
}
