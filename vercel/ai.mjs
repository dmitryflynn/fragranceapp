// Talks to the AI. This is the only file that knows which company runs the model.
//
// For now that is NVIDIA's free API. Its terms allow testing only, and it keeps what is
// sent to it. So this stays owner only, and nothing private goes through it: no names,
// emails, calendar events or saved memories. Before friends or members can use it,
// change `endpoint`, `lineup` and the key to a paid service. Nothing else has to change.
//
// The key lives in Vercel as NVIDIA_API_KEY. It is never sent to the browser or logged.
// If anything goes wrong the answer is null, and the app uses KOLONE's own rules.
import {planWord} from './calendar.mjs'
import {checkAnswer} from '../ai/check.mjs'
import {searchWeb} from './web.mjs'
import {schemas,systemPrompt,userMessage} from '../ai/prompt.mjs'

const endpoint='https://integrate.api.nvidia.com/v1/chat/completions'
// First choice, then the backups. NVIDIA retires models often, so either can be replaced
// from Vercel with NVIDIA_MODEL or NVIDIA_VISION_MODEL, without touching the code.
export const lineup=(job,env={})=>job==='scan'
 ?[env.NVIDIA_VISION_MODEL||'nvidia/nemotron-3.5-super-vl-120b-a12b','nvidia/nemotron-3-nano-omni-30b-a3b-reasoning','minimaxai/minimax-m3.1-flash']
 :[env.NVIDIA_MODEL||'nvidia/nemotron-3.5-lightning-30b-a3b','minimaxai/minimax-m3.1-flash']
// Milliseconds. If a model hasn't answered by `backup`, the next one starts too and the
// first good answer wins. At `stop` the app gives up and uses its own rules. The scan's
// stop has to stay under the app's own wait in askServer and Vercel's 60 seconds.
const pace={ask:{backup:3500,stop:8000},chat:{backup:4000,stop:11000},buy:{backup:3000,stop:6500},layer:{backup:3000,stop:6500},letter:{backup:12000,stop:25000},scan:{backup:7000,stop:40000,better:3000}}
const room={ask:700,chat:600,buy:300,layer:300,letter:900,scan:2600} // Forty bottles are about 2,000 tokens.

// ---------- What may be sent ----------
// The browser's message is never passed on as it is. Only these fields are copied, and
// each has a length limit.
// Cutting an emoji in half leaves something the model's server can refuse to read.
const words=(v,most)=>typeof v==='string'?v.replace(/\s+/g,' ').trim().slice(0,most).replace(/[\ud800-\udbff]$/,''):''
const list=(v,most,each)=>Array.isArray(v)?v.slice(0,most).map(each).filter(Boolean):[]
const tidy=o=>Object.fromEntries(Object.entries(o).filter(([,v])=>v!==undefined&&v!==''&&!(Array.isArray(v)&&!v.length)))
const count=v=>Number.isInteger(v)&&v>=0&&v<100000?v:undefined
const scent=v=>v&&typeof v==='object'&&words(v.name,140)?tidy({
 id:/^[bi]\d{1,2}$/.test(v.id)?v.id:undefined,name:words(v.name,140),brand:words(v.brand,140),
 leans:list(v.leans,5,a=>words(a,40)),notes:list(v.notes,12,a=>words(a,40)),
 stars:v.stars>=1&&v.stars<=5?count(v.stars):undefined,lastWorn:words(v.lastWorn,30),suits:list(v.suits,4,a=>words(a,40)),wears:count(v.wears),note:words(v.note,30),price:/^((under|over) )?\$\d{2,3}( to \$\d{2,3})?$/.test(v.price)?v.price:undefined,asked:v.asked===true||undefined,found:v.found===true||undefined
}):null
// From the calendar, only a word off KOLONE's own list and a time. Never an event's name.
const planOnly=v=>{const m=/^([a-z ]{3,20}) (?:today|now|at \d{1,2}(?::\d\d)? [AP]M)$/.exec(words(v,40));return m&&planWord.test(m[1])?m[0]:undefined}
const shape={
 ask(v){
  const bottles=list(v.bottles,16,scent).filter(b=>b.id)
  return bottles.length?tidy({plan:words(v.plan,160),now:tidy({day:words(v.now?.day,12),time:words(v.now?.time,12),weather:words(v.now?.weather,20)}),lean:['lighter','bolder'].includes(v.lean)?v.lean:undefined,than:words(v.than,140),bottles}):null
 },
 // The last few turns only. The customer always has the last word.
 chat(v){
  const turns=list(v.turns,12,t=>['you','kolone'].includes(t?.who)&&words(t.text,1)?{who:t.who,text:words(t.text,t.who==='you'?240:520)}:null),bottles=list(v.bottles,24,scent).filter(b=>b.id?.[0]==='b')
  return turns.at(-1)?.who==='you'&&bottles.length?tidy({turns,now:tidy({day:words(v.now?.day,12),time:words(v.now?.time,12),weather:words(v.now?.weather,20),plan:planOnly(v.now?.plan)}),taste:tidy({likes:list(v.taste?.likes,6,a=>words(a,40)),avoids:list(v.taste?.avoids,6,a=>words(a,40))}),ask:tidy({last:['off','small','unclear','no'].includes(v.ask?.last)?v.ask.last:undefined,wants:['wear','buy'].includes(v.ask?.wants)?v.ask.wants:undefined,scents:list(v.ask?.scents,4,a=>words(a,40)),without:list(v.ask?.without,6,a=>words(a,40)),spend:words(v.ask?.spend,20),occasion:words(v.ask?.occasion,20),step:count(v.ask?.step)}),bottles,ideas:list(v.ideas,8,scent).filter(b=>b.id?.[0]==='i'),search:words(v.search,120),looked:v.looked===true||undefined}):null
 },
 buy(v){
  const s=scent(v.scent),f=v.facts||{}
  return s&&['yes','sample','skip'].includes(f.verdict)?{scent:s,facts:tidy({verdict:f.verdict,closest:words(f.closest,140),shared:count(f.shared),listed:count(f.listed),wornClosest:count(f.wornClosest),fit:words(f.fit,20),stars:count(f.stars)})}:null
 },
 layer(v){const first=scent(v.first),then=scent(v.then);return first&&then?{first,then}:null},
 letter(v){
  const f=v.facts||{},most=f.most&&words(f.most.name,140)?{name:words(f.most.name,140),times:count(f.most.times)}:undefined
  return words(v.month,12)&&count(f.wears)?{month:words(v.month,12),facts:tidy({wears:count(f.wears),bottles:count(f.bottles),most,leans:list(f.leans,3,a=>words(a,40)),loved:words(f.loved,140),disliked:words(f.disliked,140),forgotten:words(f.forgotten,140),weather:words(f.weather,40)})}:null
 },
 // One photo, twice. `photo` is sharp enough for small print and `small` is for a model that
 // refuses it. The app has already redrawn both, which also removes the photo's location.
 scan(v){
  const jpeg=(p,most)=>typeof p==='string'&&p.length<=most&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(p)
  return jpeg(v.photo,photoLimit)&&(v.small===undefined||jpeg(v.small,smallLimit))?tidy({photo:v.photo,small:v.small}):null
 }
}
const photoLimit=1400000,smallLimit=240000
export const bodyLimit=photoLimit+smallLimit+2000
export const cleanInput=(job,input)=>Object.hasOwn(shape,job)&&input&&typeof input==='object'?shape[job](input):null

// ---------- One question to one model ----------
class Trouble extends Error{constructor(reason){super(reason);this.reason=reason}}
const reasons={401:'key',403:'key',402:'credit',404:'model',410:'model',429:'busy'}
// Models sometimes think out loud or wrap the answer, even when told not to.
export function readJson(text){
 const s=String(text??'').replace(/<think>[\s\S]*?<\/think>/g,'').replace(/^[\s\S]*<\/think>/,'')
 const from=s.indexOf('{'),to=s.lastIndexOf('}')
 try{return from<0?null:JSON.parse(s.slice(from,to+1))}catch{return null}
}
// A long list can be cut off when a model runs out of room. The bottles before the cut are
// still good, so each whole one is kept. A bare list, without "found", is read the same way.
function readBottles(text){
 const whole=readJson(text);if(Array.isArray(whole?.found))return whole
 const found=[]
 for(const [part] of String(text??'').replace(/<think>[\s\S]*?(<\/think>|$)/g,'').matchAll(/\{[^{}]*\}/g))try{const x=JSON.parse(part);if('brand' in x||'name' in x)found.push(x)}catch{}
 return found.length?{found}:null
}
const curl=s=>s.replace(/(\p{L})'(\p{L})/gu,'$1’$2')
const dress=v=>typeof v==='string'?curl(v):Array.isArray(v)?v.map(dress):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,k==='id'?x:dress(x)])):v
// Some models refuse a fixed answer shape. NVIDIA's pages say so for these two, and any
// other is remembered after one try.
const simple=new Set(['nvidia/nemotron-3-nano-omni-30b-a3b-reasoning','minimaxai/minimax-m3.1-flash'])
// The same for models that refuse a large photo.
const nearsighted=new Set()
async function one(model,job,input,key,signal,send,light=false){
 const system=systemPrompt(job)+'\nThe schema: '+JSON.stringify(schemas[job])
 const see=url=>[{type:'text',text:'Read the bottles in this photo.'},{type:'image_url',image_url:{url}}]
 let small=!!input.small&&(light||nearsighted.has(model)),plain=simple.has(model)
 const post=()=>send(endpoint,{method:'POST',signal,headers:{'Content-Type':'application/json',Accept:'application/json',Authorization:'Bearer '+key},body:JSON.stringify({
  model,messages:[{role:'system',content:system},{role:'user',content:job==='scan'?see(small?input.small:input.photo):userMessage(input)}],
  max_tokens:room[job]+(plain?1200:0),temperature:job==='letter'?.6:job==='chat'?.5:.3,stream:false,
  ...(plain?{}:{response_format:{type:'json_schema',json_schema:{name:job,strict:true,schema:schemas[job]}}}),
  // Thinking first can take longer than anyone waits, so it stays off on every try.
  ...(model.startsWith('nvidia/')?{chat_template_kwargs:{enable_thinking:false}}:{})
 })})
 let r=await post()
 // It may not take a fixed answer shape. That is asked first, because it keeps the sharp photo.
 if([400,422].includes(r.status)&&!plain){plain=true;r=await post();if(r.ok)simple.add(model)}
 // Perhaps the photo was too large for it.
 if(job==='scan'&&input.small&&!small&&([400,413,422].includes(r.status)||r.status>=500)){
  // A model that was only down for a moment still gets the sharp photo next time.
  const refused=r.status<500
  small=true;r=await post()
  if(r.ok&&refused)nearsighted.add(model)
 }
 if(!r.ok)throw new Trouble(reasons[r.status]||'down')
 const answer=checkAnswer(job,(job==='scan'?readBottles:readJson)((await r.json()).choices?.[0]?.message?.content),input)
 if(!answer)throw new Trouble('blocked')
 // Seeing no bottles at all is worth a second look by the other model.
 if(job==='scan'&&!answer.found.length)throw new Trouble('empty')
 return {answer:dress(answer),model}
}

// ---------- Two models, one answer ----------
export async function askModels(job,input,{key,env={},send=fetch,timing=pace[job]}){
 const stop=new AbortController(),models=[...new Set(lineup(job,env))],started=Date.now(),trail=models.map(()=>'')
 return new Promise(done=>{
  let next=0,open=0,reason='slow',timer,empty=false,held=null,wait
  // How much of a photo was read: first the clear bottles, then all of them.
  const read=r=>r.answer.found.filter(x=>x.sure).length*100+r.answer.found.length
  const finish=result=>{clearTimeout(timer);clearTimeout(end);clearTimeout(wait);if(held&&!result.answer)result=held;stop.abort();done({...(empty&&!result.answer?{answer:{found:[]}}:result),ms:Date.now()-started,trail:trail.filter(Boolean).join(', ')})}
  // A model that starts because the last one is slow gets the small photo, so a photo that
  // is slow to take in can't hold up all of them.
  const start=(late=false)=>{
   clearTimeout(timer)
   if(next>=models.length)return
   const at=next++,model=models[at],began=Date.now(),went=how=>{trail[at]=model.split('/').at(-1)+' '+how+' '+(Date.now()-began)+'ms'};open++
   trail[at]=model.split('/').at(-1)+' no reply'
   if(next<models.length)timer=setTimeout(start,timing.backup,true)
   one(model,job,input,key,stop.signal,send,late).then(result=>{if(stop.signal.aborted)return;went('ok');open--
    // The fastest answer often comes from the small photo. If it left a bottle unsure and another
    // model is still reading, that one gets a moment to do better.
    if(job!=='scan')return finish(result)
    if(!held||read(result)>read(held))held=result
    if(!open||held.answer.found.every(x=>x.sure))return finish(held)
    clearTimeout(timer);wait??=setTimeout(()=>finish(held),timing.better??0)
   },e=>{
    if(stop.signal.aborted)return
    open--;reason=e.reason||'down';went(reason);empty||=reason==='empty'
    if(held){if(!open)finish(held);return}
    // A bad key is bad for every model.
    if(reason!=='key'&&next<models.length)start()
    else if(!open||reason==='key')finish({answer:null,reason})
   })
  }
  const end=setTimeout(()=>finish({answer:null,reason:'slow'}),timing.stop)
  start()
 })
}

// ---------- The route ----------
// Counted in memory, which is enough for one owner. Before members can use this, count
// each person's month in storage, because the browser's own count can be edited.
export function advisor({key='',env={},send=fetch,limit={minute:20,day:400}}={}){
 const seen={minute:{at:0,n:0},day:{at:0,n:0}}
 const full=()=>Object.entries({minute:60000,day:86400000}).some(([k,span])=>{
  const slot=seen[k],at=Math.floor(Date.now()/span)
  if(slot.at!==at)Object.assign(slot,{at,n:0})
  return ++slot.n>limit[k]
 })
 const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
 return {
  on:!!key,
  async answer(text){
   let body
   try{body=JSON.parse(text)}catch{return reply({answer:null,reason:'input'},400)}
   const input=cleanInput(body?.job,body?.input)
   if(!input)return reply({answer:null,reason:'input'},400)
   if(!key)return reply({answer:null,reason:'off'})
   if(full())return reply({answer:null,reason:'busy'})
   // A search runs first, on the server, so the page never talks to another company. The
   // browser can ask for one but can't supply its own results.
   let sites
   if(input.search){
    const web=await searchWeb(input.search,{key:env.TAVILY_API_KEY?.trim(),send})
    delete input.search
    input.web=web?web.map(({site,title,text})=>({site,title,text})):'unavailable'
    sites=web?.map(({site,url})=>({site,url})).filter((s,i,all)=>all.findIndex(o=>o.site===s.site)===i).slice(0,2)
    console.log('Web',web?'ok':'none')
   }
   const {trail,...result}=await askModels(body.job,input,{key,env,send})
   if(sites&&result.answer?.status==='answer')result.sites=sites
   // What was asked and answered is never written down. Only how it went, for each model.
   console.log('AI',body.job,result.answer?'ok':result.reason,result.model||'',result.ms+'ms',body.job==='scan'||!result.answer?`(${trail})`:'')
   return reply(result)
  }
 }
}
