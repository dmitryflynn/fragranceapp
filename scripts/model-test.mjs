// Two phones, one account, and a lot of random days. Every step uses the app's own
// functions and the real server code. Connections fail, answers get lost and both phones
// change things at once. Nothing someone wrote or logged may disappear unless they removed
// it, and both phones have to end up the same.
//
// Run after the build. `SEED=7 STEPS=2000 node scripts/model-test.mjs` repeats one long run.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import backend from '../dist/server/index.js'
import {memoryBucket} from './memory-bucket.mjs'
const src=p=>fs.readFileSync(p,'utf8')
const files=[...src('public/index.html').matchAll(/<script[^>]* src=([^ >]+)/g)].map(m=>m[1]).filter(f=>!['client-session.js','dock.js','gsap.min.js'].includes(f))
const scripts=files.map(f=>new vm.Script(src('public/'+f).replace('\nstart()',''),{filename:f}))
const catalog=['472','6458','3865','33519','9828','27352','430','1825'].map(id=>JSON.parse(src('.compiled/data/'+Number(id)%128+'.json'))[id])
const only=process.env.SEED,seeds=only?[Number(only)]:Array.from({length:Number(process.env.RUNS)||8},(_,i)=>i+1),steps=Number(process.env.STEPS)||160
let clock=Date.UTC(2027,11,28,18)
Date.now=()=>clock
function random(seed){return ()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}

function phone(name,env,luck){
 const disk=new Map(),me={name,disk,reloads:0}
 const quiet={close(){},animate(){},classList:{toggle(){},add(){},remove(){}},setAttribute(){}}
 const answer=async(url,o={})=>{
  if(luck.offline())throw Error('offline')
  const r=await backend.fetch(new Request('https://k.app'+url,{method:o.method||'GET',body:o.body,headers:{origin:'https://k.app','x-kolone':'1','oai-authenticated-user-id':'ann'}}),env,{})
  if(o.method==='POST'&&luck.lostReply())throw Error('lost')
  return r
 }
 me.open=()=>{
  const c=me.ctx=vm.createContext({koloneSession:{id:'ann'},console,Response,AbortSignal,fetch:answer,confirm:()=>true,setTimeout(){},clearTimeout(){},setInterval(){},addEventListener(){},scrollTo(){},scrollY:0,matchMedia:()=>({matches:true,addEventListener(){}}),navigator:{},
   FormData:class{constructor(x){this.x=x}get(k){return this.x[k]??''}},
   localStorage:{getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,String(v)),removeItem:k=>disk.delete(k)},location:{reload(){me.stale=true}},
   document:{querySelector:s=>/bottleForm|inventory/.test(s)?{...quiet}:null,querySelectorAll:()=>[],getElementById:()=>null,documentElement:{dataset:{}},addEventListener(){}},now:()=>clock})
  vm.runInContext('Date=class extends Date{constructor(...a){a.length?super(...a):super(now())}static now(){return now()}}',c)
  for(const s of scripts)s.runInContext(c)
  c.rows=catalog
  me.run=code=>vm.runInContext(code,c)
  me.run("rows.concat(state.custom,Object.values(state.saved||{}).filter(Boolean)).forEach(register);render=()=>{};go=()=>{};wearMoment=()=>{};message=()=>{};updateRotation=()=>{};planDaily=async()=>{};habitsChanged=()=>{};askVersion=()=>{};page='Shelf'")
  me.stale=false;me.reloads++
 }
 me.state=()=>JSON.parse(me.run('JSON.stringify(state)'))
 me.sync=async()=>{
  await me.run('syncVault()')
  if(me.run('!!cloudCopy'))me.run('combineVersions()')
  if(me.stale)me.open()
 }
 me.open();return me
}

async function play(seed){
 const next=random(seed),pick=a=>a[Math.floor(next()*a.length)],chance=p=>next()<p
 let calm=false
 const luck={offline:()=>!calm&&chance(.15),lostReply:()=>!calm&&chance(.2)},env={BUCKET:memoryBucket()}
 const phones=[phone('A',env,luck),phone('B',env,luck)]
 // What has to survive, and the words that were written. Removing something on purpose
 // takes it off. It may still come back from the other phone, which is fine.
 const must={wears:new Set(),rated:new Set(),words:new Set(),listed:new Set(),custom:new Set(),stages:new Set(),cost:new Set()}
 let word=0,trace=[]
 const fresh=()=>'w'+seed+'x'+ ++word+'.',wordsIn=text=>String(text||'').match(/w\d+x\d+\./g)||[]
 const forget=text=>{for(const w of wordsIn(text))must.words.delete(w)}
 const has=(s,id)=>['Shelf','Samples','Wishlist'].some(k=>s[k].includes(id))
 const ids=p=>[...catalog.map(r=>r[8]),...p.state().custom.map(r=>r[8])]
 const actions={
  list(p){const id=pick(ids(p)),k=pick(['Shelf','Samples','Wishlist']);p.run(`toggle('${k}','${id}',true)`);has(p.state(),id)?must.listed.add(id):must.listed.delete(id)},
  wear(p){
   const s=p.state(),old=chance(.25)&&s.wears.length?pick(s.wears):null,id=old?.id||pick(ids(p)),day=old?.day||p.run(`dayBefore(localDay(),${pick([0,0,1,2,30,365])})`),was=s.wears.find(w=>w.id===id&&w.day===day)
   p.run(`logWear('${id}','${day}')`)
   if(was){must.wears.delete(id+day);forget(was.memo)}else must.wears.add(id+day)
  },
  feel(p){const s=p.state();if(!s.wears.length)return;const w=pick(s.wears);p.run(`answerWear('${w.id}','${w.day}',${pick([1,0,-1])})`)},
  memo(p){const s=p.state();if(!s.wears.length)return;const i=Math.floor(next()*s.wears.length),text=fresh()+'m'.repeat(pick([5,150,225]));forget(s.wears[i].memo);p.run(`state.wears[${i}].memo='${text}';save('')`);must.words.add(wordsIn(text)[0])},
  rate(p){const id=pick(ids(p)),n=chance(.5)&&p.state()['rating'+id]||pick([1,2,3,4,5]);p.run(`changeRating('${id}',${n});save('')`);p.state()['rating'+id]?must.rated.add(id):must.rated.delete(id)},
  stage(p){const id=pick(ids(p));p.run(`(()=>{const f=((state.feedback??={})['${id}']??={});(f.stages??={})[1]=1;(f.seasons??={}).Winter=-1;save('')})()`);must.stages.add(id)},
  note(p){const id=pick(ids(p)),text=chance(.15)?'':fresh();forget(p.state()['note'+id]);p.run(`keepNote({dataset:{note:'${id}'},value:'${text}'})`);if(text)must.words.add(text)},
  trial(p){
   const id=pick(ids(p)),t=p.state().trials?.[id]||{},owned=p.state().Shelf.includes(id),opening=chance(.5)?fresh():t.opening||'',stage=owned?'Purchased':pick(['Sampled','Testing','Passed','Purchased'])
   if(opening!==t.opening)forget(t.opening)
   p.run(`commitTrial('${id}',${JSON.stringify({stage,opening,dry:t.dry||'',projection:pick(['','Strong']),hours:pick([null,4])})});save('')`)
   for(const w of wordsIn(opening))must.words.add(w)
   has(p.state(),id)?must.listed.add(id):must.listed.delete(id)
  },
  bottle(p){const s=p.state();if(!s.Shelf.length)return;const id=pick(s.Shelf);p.ctx.form={preventDefault(){},target:{sizeMl:'50',left:String(pick([10,80])),sprays:'4',cost:'90'}};p.run(`detail='${id}';saveBottle(form);detail=''`);must.cost.add(id)},
  custom(p){p.ctx.form={preventDefault(){},target:{elements:Object.fromEntries(['title','house','year','top','heart','base','perfumer','accords','audience'].map(k=>[k,{value:['title','house'].includes(k)?fresh():''}]))}};p.run('create(form)');const id=p.state().custom[0][8];must.custom.add(id);must.listed.add(id)},
  trying(p){const id=pick(ids(p));p.run(`trySample(['${id}']);save('')`);must.listed.add(id)},
  spot(p){const id=pick(ids(p));p.run(`setSpot('${id}',{spot:'wristL',u:.1234567,v:0})`);must.listed.add(id)},
  houses(p){p.run("detail='house:Creed';state.houses=[...new Set(['Creed',...(state.houses||[])])];save('');detail=''")},
  reload(p){const before=p.state();p.open();assert.deepEqual(p.state(),before,'a reload changed the shelf')},
  sync:p=>p.sync()
 }
 const names=[...Object.keys(actions),'sync','sync','wear','wear']
 const check=(p,before,name)=>{
  const s=p.state(),again=`(seed ${seed}, step ${trace.length}: ${trace.slice(-6).join(', ')})`
  assert(p.run('validState(state)'),'not a valid shelf '+again)
  assert.equal(p.disk.get('kolone.ann.accord1')??JSON.stringify(s),JSON.stringify(s),'not saved '+again)
  for(const k of ['Shelf','Samples','Wishlist'])assert.equal(new Set(s[k]).size,s[k].length,k+' lists something twice '+again)
  assert(!s.Shelf.some(id=>s.Samples.includes(id)||s.Wishlist.includes(id)),'owned and wanted at once '+again)
  assert.equal(new Set(s.wears.map(w=>w.id+w.day)).size,s.wears.length,'one wear counted twice '+again)
  // Every scent they own, wore, rated or tried can still be drawn after a restart.
  const known=new Set([...catalog.map(r=>r[8]),...s.custom.map(r=>r[8]),...Object.keys(s.saved||{})])
  for(const id of [...s.Shelf,...s.Samples,...s.Wishlist,...s.wears.map(w=>w.id),...Object.keys(s.trials||{})])assert(known.has(id),'unknown scent '+again)
  // Only the thing that was tapped may change.
  if(['sync','reload'].includes(name))return
  const lists='Shelf Samples Wishlist trials ',may=({list:lists,trying:lists,spot:lists+'spots',trial:lists+'feedback',wear:'wears inventory',feel:'wears',memo:'wears',stage:'feedback',bottle:'inventory sprays',custom:'custom Shelf',houses:'houses'}[name]||'').split(' ')
  for(const k of new Set([...Object.keys(before),...Object.keys(s)])){
   if(k==='saved'||may.includes(k)||name===k.replace(/\d+$/,'').replace('rating','rate'))continue
   assert.deepEqual(s[k]??null,before[k]??null,name+' changed '+k+' '+again)
  }
  const gone=before.wears.filter(w=>!s.wears.some(x=>x.id===w.id&&x.day===w.day)).length
  assert(gone<=(name==='wear'?1:0),'a wear vanished '+again)
  for(const k of ['trials','inventory','feedback'])for(const id of Object.keys(before[k]||{}))assert(s[k]?.[id],'a '+k+' record vanished '+again)
 }
 for(let i=0;i<steps;i++){
  clock+=pick([30000,120000,3600000,9*3600000])
  const p=pick(phones),name=pick(names),before=p.state()
  trace.push(p.name+' '+name)
  await actions[name](p);check(p,before,name)
 }
 // Good connection again. Both phones settle on the same shelf.
 calm=true
 for(let i=0;i<6;i++)for(const p of phones){clock+=60000;await p.sync()}
 const [a,b]=phones.map(p=>p.state()),text=JSON.stringify(a)
 const tidy=v=>Array.isArray(v)?v.map(tidy):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,tidy(v[k])])):v
 assert.deepEqual(tidy(a),tidy(b),'the phones disagree, seed '+seed)
 assert.equal(phones.map(p=>p.run("local.get('dirty')")).join(),'0,0','something never reached the server, seed '+seed)
 for(const x of must.words)assert(text.includes(x),'their words '+x+' are gone, seed '+seed)
 for(const x of must.wears)assert(a.wears.some(w=>w.id+w.day===x),'wear '+x+' is gone, seed '+seed)
 for(const x of must.rated)assert(a['rating'+x],'the rating of '+x+' is gone, seed '+seed)
 for(const x of must.listed)assert(has(a,x)||a.trials?.[x]?.stage==='Passed','bottle '+x+' is gone, seed '+seed)
 for(const x of must.custom)assert(a.custom.some(r=>r[8]===x),'their own scent '+x+' is gone, seed '+seed)
 for(const x of must.stages)assert(a.feedback[x]?.stages?.[1]===1&&a.feedback[x].seasons.Winter===-1,'answers about '+x+' are gone, seed '+seed)
 for(const x of must.cost)assert(a.inventory[x]?.cost===90,'bottle details of '+x+' are gone, seed '+seed)
}
for(const seed of seeds)await play(seed)
console.log(seeds.length+' random runs of '+steps+' steps on two phones passed')
