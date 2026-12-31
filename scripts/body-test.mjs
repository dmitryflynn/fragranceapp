// The scent map's tracker: where the spots are, that a mark stays on its skin while the arm
// moves, and that the big files are served right and never loaded early. No browser needed.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {readHand,handSpots,poseSpots,place,project,smoother,fusion,schedule,gain,files} from '../public/body.js'
import {appPolicy,permissions} from '../vercel/policy.mjs'
const W=720,H=1280,near=(a,b,by=.01,why='')=>assert(Math.abs(a-b)<=by,why+' '+a+' is not '+b)
// The palm of a right hand held up, 10 pixels to the centimeter: thumb to the right, as the
// person opposite sees it. Points that aren't used stay at the knuckles.
const palm=()=>{const p=Array.from({length:21},()=>[0,-85]);p[0]=[0,0];p[5]=[32,-88];p[9]=[10,-90];p[13]=[-12,-85];p[17]=[-32,-75];p[4]=[70,-60];return p}
const put=(points,{x=360,y=700,turn=0,scale=1,mirror=false}={})=>points.map(([a,b])=>{
 const c=Math.cos(turn)*scale,s=Math.sin(turn)*scale,m=mirror?-a:a
 return {x:(x+m*c-b*s)/W,y:(y+m*s+b*c)/H}
})
const skin=([a,b],{x=360,y=700,turn=0,scale=1,mirror=false}={})=>{const c=Math.cos(turn)*scale,s=Math.sin(turn)*scale,m=mirror?-a:a;return {x:x+m*c-b*s,y:y+m*s+b*c}}
const RIGHT=['wristR','foreR','handR']
const named=(name,score=.98)=>[{categoryName:name,score}]
const one=(points,name,t=0)=>{const f=fusion();f.hands({landmarks:[points],handedness:[named(name)]},W,H,t);return f.frame(t)}

// Sides. A mirror image of a right palm is a left palm, and a back is the other hand's mirror.
{
 let f=one(put(palm()),'Right')
 assert.deepEqual(Object.keys(f.spots),RIGHT);assert.equal(f.spots.wristR.side,'inner')
 near(f.spots.wristR.angle,Math.PI/2,.1,'the arm hangs down from a raised hand')
 near(f.spots.wristR.size,60,6)
 assert(f.spots.wristR.y>700,'below the crease of the wrist')
 f=one(put(palm(),{mirror:true}),'Left');assert.equal(f.spots.wristL.side,'inner');assert(!f.spots.wristR)
 f=one(put(palm(),{mirror:true}),'Right');assert.equal(f.spots.wristR.side,'back');assert.equal(f.spots.handR.side,'back')
 f=one(put(palm()),'Left');assert.equal(f.spots.wristL.side,'back');assert(f.spots.handL)
 assert(!one(put(palm(),{y:1275}),'Right').spots.wristR,'a wrist outside the picture is not there')
}
// A mark stays on the same skin through moves, turns and distance, on either hand.
for(const mirror of [false,true]){
 const name=mirror?'Left':'Right',spot='wrist'+name[0]
 for(const at of [[0,20],[18,30],[-20,15],[10,32]]){
  const mark=place(skin(at,{mirror}),one(put(palm(),{mirror}),name))
  assert.equal(mark.spot,spot);assert.equal(mark.side,'inner')
  assert(at[0]?Math.sign(mark.v)===Math.sign(at[0]):true,'positive is toward the thumb')
  for(const pose of [{x:200,y:500},{turn:1.2},{turn:-2.6,scale:.6},{x:450,y:800,turn:2,scale:1.8}]){
   const f=one(put(palm(),{mirror,...pose}),name),got=project(mark,f),want=skin(at,{mirror,...pose})
   near(Math.hypot(got.x-want.x,got.y-want.y)/got.size,0,.02,'drift');near(got.size,f.spots[spot].size,.001)
  }
  // Placed when only the body model saw the arm, or seen only by it now, it stays under the finger.
  if(at[0]){
   const {side,...bare}=mark,want=skin(at,{mirror}),now=one(put(palm(),{mirror}),name),{[spot]:{side:_,...plain}}=now.spots
   for(const got of [project(bare,now),project(mark,{spots:{[spot]:plain}})])near(Math.hypot(got.x-want.x,got.y-want.y),0,1,'jumped')
  }
  // The other side is out of sight.
  assert.equal(project(mark,one(put(palm(),{mirror:!mirror}),name)),null)
 }
}
{
 const f=one(put(palm()),'Right')
 assert.equal(place({x:20,y:20},f),null);assert.equal(place({x:1,y:1},null),null)
 assert.equal(project({spot:'chest',u:0,v:0},f),null);assert.equal(project({spot:'constructor',u:0,v:0},f),null);assert.equal(project(null,f),null)
 assert.deepEqual(JSON.parse(JSON.stringify(place({x:360,y:720},f))),place({x:360,y:720},f),'a mark can be saved')
}

// Anywhere on a hand or forearm: exactly under the finger, and it goes along.
for(const [at,part] of [[[0,150],'fore'],[[25,200],'fore'],[[-20,90],'fore'],[[0,-50],'hand'],[[20,-160],'hand'],[[-30,-60],'hand'],[[0,15],'wrist']])for(const mirror of [false,true])for(const name of ['Right','Left']){
 const mark=place(skin(at,{mirror}),one(put(palm(),{mirror}),name));assert.equal(mark?.spot,part+name[0],at+'')
 for(const pose of [{},{x:260,y:500,turn:.7},{x:400,y:640,turn:-.5,scale:.7}]){const got=project(mark,one(put(palm(),{mirror,...pose}),name)),want=skin(at,{mirror,...pose});near(Math.hypot(got.x-want.x,got.y-want.y),0,2,part)}
}
for(const at of [[140,40],[-150,120],[120,-150]])assert.equal(place(skin(at),one(put(palm()),'Right')),null,'beside the arm is not on it')
// A person facing the camera. Their left is on the right of the picture.
const person=({turn=0,behind=false,x=360,y=600,k=5}={})=>{
 const at={0:[0,-26],7:[7,-28],8:[-7,-28],11:[17,0],12:[-17,0],13:[22,27],14:[-22,27],15:[24,51],16:[-24,51],23:[11,48],24:[-11,48]}
 return Array.from({length:33},(_,i)=>{let [a,b]=at[i]||[0,0];if(behind)a=-a;const c=Math.cos(turn)*k,s=Math.sin(turn)*k;return {x:(x+a*c-b*s)/W,y:(y+a*s+b*c)/H,visibility:at[i]?.98:0}})
}
{
 const {spots:s}=poseSpots(person(),W,H)
 assert.deepEqual(Object.keys(s).sort(),['chest','elbowL','elbowR','foreL','foreR','head','neckL','neckR','shoulderL','shoulderR','upperL','upperR','wristL','wristR'])
 for(const part of ['shoulder','neck','elbow','wrist'])assert(s[part+'L'].x>s[part+'R'].x,part)
 assert(s.neckL.y<s.shoulderL.y&&s.chest.y>s.shoulderL.y);assert.equal(s.wristL.side,undefined)
 const from=poseSpots(person({behind:true}),W,H).spots
 assert(!from.chest&&!from.neckL&&!from.elbowL&&from.shoulderL.x<from.shoulderR.x,'no front from behind')
 const wrong=edit=>{const p=person();edit(p);return poseSpots(p,W,H)}
 assert.equal(wrong(p=>p[11].visibility=.3),null,'an arm alone is no body')
 assert.equal(wrong(p=>p[0].visibility=.1),null)
 assert.equal(poseSpots(person({turn:3}),W,H),null,'nobody is upside down')
 assert(!wrong(p=>p[0].x-=7*5/W).spots.neckR,'a turned head hides that side')
 // Marks on the body move with it, on the same side.
 const frame=o=>({spots:poseSpots(person(o),W,H).spots,w:W,h:H})
 for(const name of ['neckL','neckR','chest','elbowL','elbowR','shoulderL','shoulderR']){
  const a=frame().spots[name],mark=place({x:a.x+a.size*.2,y:a.y+a.size*.1},frame());assert.equal(mark.spot,name)
  const b=frame({x:300,y:500,k:8,turn:.4}),got=project(mark,b),c=Math.cos(.4),n=Math.sin(.4),o=b.spots[name]
  near(got.x,o.x+(.2*c-.1*n)*o.size,.5,name);near(got.y,o.y+(.2*n+.1*c)*o.size,.5,name)
 }
}
// Anywhere on a whole body, legs too, placed under the finger and kept there.
{
 const all=o=>{const p=person(o),{x=360,y=600,k=5,turn=0}=o||{},c=Math.cos(turn)*k,s=Math.sin(turn)*k;for(const [i,a,b] of [[25,10,90],[26,-10,90],[27,10,130],[28,-10,130]])p[i]={x:(x+a*c-b*s)/W,y:(y+a*s+b*c)/H,visibility:.98};return {spots:poseSpots(p,W,H).spots}}
 const on=([a,b],{x=360,y=600,k=5,turn=0}={})=>({x:x+(a*Math.cos(turn)-b*Math.sin(turn))*k,y:y+(a*Math.sin(turn)+b*Math.cos(turn))*k})
 for(const [at,part] of [[[23,39],'foreL'],[[-23,41],'foreR'],[[20,14],'upperL'],[[-19,12],'upperR'],[[6,14],'chest'],[[0,38],'chest'],[[-8,-13],'neckR'],[[1,-30],'head'],[[11,68],'thighL'],[[-10,112],'shinR'],[[23,51],'wristL']]){
  const mark=place(on(at),all());assert.equal(mark?.spot,part,at+'')
  for(const o of [{},{x:300,y:380,k:4,turn:.3},{x:380,y:420,k:4.5,turn:-.2}]){const got=project(mark,all(o)),want=on(at,o);near(Math.hypot(got.x-want.x,got.y-want.y),0,2.5,part)}
 }
 assert.equal(place(on([60,20]),all()),null);assert.equal(place(on([-60,-60]),all()),null)
}
// Both models together.
{
 const f=fusion(),body={landmarks:[person()]}
 f.pose(body,W,H,0);assert.deepEqual(f.frame(0).spots,{},'a body needs a second look');assert(f.unsure(1))
 f.pose(body,W,H,33);assert(f.frame(33).spots.chest);assert(!f.unsure(34))
 // The hand model has a doubtful name, but the hand is at the end of the left arm.
 const wrist=f.frame(33).spots.wristL,hand=put(palm(),{x:360+24*5,y:600+51*5,turn:Math.PI,scale:.5})
 f.hands({landmarks:[hand],handedness:[named('Right',.6)]},W,H,66)
 const s=f.frame(66).spots;assert(s.wristL.side,'the hand model knows which side shows');assert.equal(s.wristR.side,undefined)
 near(Math.hypot(s.wristL.x-wrist.x,s.wristL.y-wrist.y),0,30)
 // Kept for a moment when it drops out, then gone.
 f.pose({landmarks:[]},W,H,150);assert(f.frame(160).spots.chest.score<1);f.pose({landmarks:[]},W,H,300);assert(!f.frame(300).spots.chest)
 // A body read into a picture of a hand is much smaller than the hand.
 const g=fusion();g.hands({landmarks:[put(palm(),{scale:2})],handedness:[named('Right')]},W,H,0)
 for(const t of [33,66,99])g.pose({landmarks:[person({k:3})]},W,H,t)
 assert.deepEqual(Object.keys(g.frame(99).spots),RIGHT)
 // One wrong name in a moving picture changes nothing.
 const h=fusion();for(let i=0;i<10;i++)h.hands({landmarks:[put(palm())],handedness:[named(i===6?'Left':'Right')]},W,H,i*33)
 assert.deepEqual(Object.keys(h.frame(300).spots),RIGHT)
 // Two hands with one name can't both be theirs.
 const d=fusion();d.hands({landmarks:[put(palm(),{x:180}),put(palm(),{x:540,mirror:true})],handedness:[named('Right'),named('Right',.6)]},W,H,0)
 assert.deepEqual(Object.keys(d.frame(0).spots).filter(k=>/wrist/.test(k)).sort(),['wristL','wristR'])
 h.hands({landmarks:[]},H,W,400);assert.deepEqual(h.frame(400).spots,{},'turning the phone starts over')
}
// Arms the body model can't see are guesses, and guesses aren't shown.
{
 const seen=(el,wr,shown)=>{const p=person();p[13].visibility=el;p[15].visibility=wr;return Object.keys(poseSpots(p,W,H,shown).spots).filter(k=>/^(elbow|wrist)L/.test(k))}
 assert.deepEqual(seen(.95,.93),['elbowL','wristL']);assert.deepEqual(seen(.88,.7),['elbowL']);assert.deepEqual(seen(.6,.55),[])
 assert.deepEqual(seen(.72,.76,{elbowL:1,wristL:1}),['elbowL','wristL'],'no flicker at the edge')
 // Turned sideways the shoulders are close together, which isn't far away.
 const thin=person();for(const i of [11,12])thin[i].x=.5+(thin[i].x-.5)*.3
 assert(poseSpots(thin,W,H));assert.equal(poseSpots(person({k:1.2}),W,H),null,'too far')
 // Both wrists guessed onto the one hand in view.
 const f=fusion(),crossed=person();crossed[15]={...crossed[16],x:crossed[16].x+15/W}
 f.pose({landmarks:[crossed]},W,H,0);f.pose({landmarks:[crossed]},W,H,33);assert(f.frame(33).spots.wristL)
 f.hands({landmarks:[put(palm(),{x:crossed[16].x*W,y:crossed[16].y*H,turn:Math.PI,scale:.5})],handedness:[named('Right')]},W,H,66)
 const s=f.frame(66).spots;assert(s.wristR.side);assert(!s.wristL)
}
// Another person's hand comes closer to the camera. The marks stay on the hand they were on.
{
 const f=fusion(),mine=put(palm(),{x:180}),theirs=put(palm(),{x:560,scale:1.3}),r=named('Right')
 f.hands({landmarks:[mine],handedness:[r]},W,H,0)
 for(let i=1;i<20;i++){f.hands({landmarks:i%2?[theirs,mine]:[mine,theirs],handedness:[r,r]},W,H,i*33);near(f.frame(i*33).spots.wristR.x,180,5,'jumped')}
}
// A guessed wrist on the other hand doesn't rename that hand, or the two hands blink.
{
 const f=fusion(),p=person();p[16].visibility=.3;p[15]={...p[16],visibility:.7}
 const body={landmarks:[p]},right=put(palm(),{x:p[16].x*W,y:p[16].y*H,turn:Math.PI,scale:.5}),left=put(palm(),{x:600,y:1000,mirror:true,scale:.5})
 for(let i=0;i<20;i++){
  if(i%2)f.pose(body,W,H,i*33);else f.hands({landmarks:[right,left],handedness:[named('Right'),named('Left')]},W,H,i*33)
  if(i>2){const s=f.frame(i*33).spots;assert.equal(s.wristR?.side,'inner');assert.equal(s.wristL?.side,'inner')}
 }
}
// The front camera's picture is hidden by any older rule that shares its class name.
{
 const css=fs.readdirSync('public').filter(f=>f.endsWith('.css')).map(f=>fs.readFileSync('public/'+f,'utf8')).join('\n'),name=fs.readFileSync('public/scentmap.js','utf8').match(/view\.classList\.toggle\('(\w+)',front\)/)[1]
 assert.deepEqual([...css.matchAll(new RegExp('[^{}]*\\.'+name+'\\b[^{}]*\\{','g'))].map(m=>m[0].trim()),['.mapView.'+name+' video{'])
}
// An answer that can't be a body, again and again, makes the model look anew.
{
 const f=fusion(),bad=person({turn:3});for(let i=0;i<3;i++){f.pose({landmarks:[bad]},W,H,i*33);assert(!f.stuck())}
 f.pose({landmarks:[bad]},W,H,99);assert(f.stuck());assert(!f.stuck(),'once')
 for(let i=0;i<9;i++)f.pose({landmarks:[]},W,H,200+i*33);assert(!f.stuck())
}
assert.equal(gain(120),1);assert(gain(40)>2&&gain(40)*40<=110&&gain(0)===6)
// Smooth when still, close behind when moving.
{
 let run=smoother(),seed=7,worst=0
 const noise=()=>((seed=seed*16807%2147483647)/2147483647-.5)*4,s={size:60,angle:3.1,flip:1,score:1,y:0}
 for(let i=0;i<90;i++){const o=run({...s,x:100+noise(),angle:i%2?3.13:-3.13},i*33);if(i>30)worst=Math.max(worst,Math.abs(o.x-100));near(Math.abs(o.angle)%(2*Math.PI),3.14,.06,'angle across the seam')}
 assert(worst<1.1,'still '+worst)
 run=smoother();let lag=0
 for(let i=0;i<60;i++){const x=i*6,o=run({...s,x},i*33);if(i>10)lag=Math.max(lag,x-o.x)}
 assert(lag<60*.12,'lag '+lag)
}
// Between two looks a mark goes on with a moving arm, not past it, and rests on a still one.
{
 const at=(f,x,t)=>{f.hands({landmarks:[put(palm(),{x})],handedness:[named('Right')]},W,H,t);return f.frame(t).spots.wristR.x}
 const go=fusion();let x;for(let i=0;i<15;i++)x=at(go,100+i*20,i*66)
 const later=go.frame(14*66+60).spots.wristR.x,most=go.frame(14*66+200).spots.wristR.x
 assert(later>x+5&&later<x+20,'glides '+(later-x));assert(most-x<45)
 const rest=fusion();for(let i=0;i<15;i++)x=at(rest,300+(i%2),i*66)
 assert.equal(rest.frame(14*66+60).spots.wristR.x,rest.frame(14*66).spots.wristR.x)
}
// Who looks when.
{
 const count=seen=>{const pick=schedule(),n={hand:0,pose:0};for(let t=0;t<3000;t+=33)n[pick(seen,t)]++;return n}
 const close=count({hand:true,body:false});assert(close.hand>close.pose*15&&close.pose>2)
 const far=count({hand:false,body:true});assert(far.pose>far.hand&&far.hand>20)
 const both=count({hand:true,body:true});near(both.hand,both.pose,1);assert.equal(schedule()({hand:true,body:false},50,true),'pose')
}
// The worker: an answer that comes too late isn't taken for the next one, and a dead one is noticed.
{
 const code=fs.readFileSync('public/body.js','utf8'),part=code.slice(code.indexOf('function openWorker('),code.indexOf('export async function openTracker'))
 const clocks=new Map();let made,n=0
 const world={console,Math,Promise,Map,sheet:()=>null,failed:reason=>Object.assign(Error(reason),{reason}),timed:w=>w,createImageBitmap:async()=>({close(){}}),setTimeout:(f,ms)=>{clocks.set(++n,[f,ms]);return n},clearTimeout:i=>clocks.delete(i),
  Worker:class{constructor(){made=this;this.sent=[]}postMessage(m){this.sent.push(m)}terminate(){this.over=true}}}
 const open=vm.runInNewContext(part+';openWorker',world)(),tick=()=>new Promise(r=>setImmediate(r)),say=data=>made.onmessage({data}),late=()=>{const [i,[f]]=[...clocks].at(-1);clocks.delete(i);f()}
 say({hello:true});say({ready:true,delegate:'GPU'});const engine=await open
 let a=engine.run('hand',{},720,1280,1);await tick();const first=made.sent.at(-1).id;late();assert.equal(await a,null)
 let b=engine.run('pose',{},720,1280,2);await tick();say({id:first,seen:'hand',failed:false});let done=false;b.then(()=>done=true);await tick();assert(!done,'an old answer')
 say({id:made.sent.at(-1).id,seen:'pose',failed:false});assert.equal(await b,'pose')
 for(let i=0;i<3;i++){assert(!engine.failed);const c=engine.run('hand',{},720,1280,3+i);await tick();late();assert.equal(await c,null)}
 assert(engine.failed&&made.over,'gone without a word')
}
// The files: whole, licensed, outside the function, and not loaded until asked for.
{
 const read=f=>fs.readFileSync(f,'utf8'),code=read('public/body.js'),base=code.match(/const base='\/(body\/[\d.]+\/)'/)[1]
 for(const [name,size] of Object.entries(files))assert.equal(fs.statSync(base+name).size,size,name)
 for(const name of ['vision.js','vision_wasm_internal.js','LICENSE.txt','NOTICE.txt'])assert(fs.statSync(base+name).size>100)
 assert.deepEqual(fs.readdirSync('body'),[base.split('/')[1]],'one version only')
 // Releases from 1.0 report usage to Google. Nothing here may call out.
 for(const name of ['vision.js','vision_wasm_internal.js'])assert(!/odml\.pa|\/v1\/log|play\.google|sendBeacon|gstatic/.test(read(base+name)),name)
 assert(WebAssembly.validate(fs.readFileSync(base+'vision_wasm_internal.wasm')))
 // The page doesn't wait for the models: they run in a worker, which this site's policy and sw.js allow.
 assert.match(read('public/body-worker.js'),/import\('\/body\.js'\)/);assert.match(appPolicy,/worker-src 'self'/)
 const sw=read('public/sw.js');assert(!/shell=\[[^\]]*body/.test(sw));assert(!/body\.js/.test(read('public/index.html')))
 assert.deepEqual(appPolicy.match(/script-src ([^;]*)/)[1].split(' '),["'self'","'unsafe-inline'","'wasm-unsafe-eval'"]);assert.match(appPolicy,/connect-src 'self';/)
 assert.match(permissions,/camera=\(self\), microphone=\(\)/)
 // Kept through releases, replaced by a newer version.
 const held=new Map([['https://k.app/body/0.1/old.wasm','old']]);let asked=0
 const self={addEventListener(){}},cache={match:async p=>held.get('https://k.app'+p),put:async(p,v)=>held.set('https://k.app'+p,v),keys:async()=>[...held.keys()].map(url=>({url})),delete:async r=>held.delete(r.url)}
 vm.runInNewContext(sw,{self,URL,Response,location:{origin:'https://k.app'},caches:{open:async()=>cache},fetch:async()=>{asked++;return new Response('new')}})
 const get=path=>new Promise(done=>self.onfetch({request:{url:'https://k.app'+path,method:'GET'},respondWith:done}))
 assert.equal(await (await get('/body/0.2/a.wasm')).text(),'new');await new Promise(r=>setTimeout(r));await get('/body/0.2/a.wasm');assert.equal(asked,1);assert.deepEqual([...held.keys()],['https://k.app/body/0.2/a.wasm'])
 // Its code is kept after the first use, so the scent map also opens without a connection.
 assert.equal(await (await get('/body.js')).text(),'new');assert.equal(await (await get('/body-worker.js')).text(),'new')
}
console.log('Body tracker: sides, marks that stay on the skin, smoothing, both models and its files passed')
