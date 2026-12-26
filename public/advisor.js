// The Premium tools: Ask KOLONE, "Should I buy this?", layering, the bottle scan and
// the monthly letter.
//
// KOLONE's own rules always run first and always give a full answer. When the AI is on,
// it chooses from what the rules shortlisted and writes the reason. If it is slow, down
// or says something it shouldn't, people see the rules' answer and never notice.
// Nothing here may ever see store or commission data.

// ---------- Talking to the AI ----------
const aiReady=()=>!!globalThis.koloneSession?.ai&&navigator.onLine!==false
// Returns {answer} or {answer:null,reason}. It never throws.
async function askServer(job,input,signal){
 if(!aiReady())return {answer:null,reason:'off'}
 try{
  const late=AbortSignal.timeout({scan:33000,letter:28000}[job]||9500)
  const r=await fetch('/api/ai',{method:'POST',headers:apiHeaders,body:JSON.stringify({job,input}),cache:'no-store',signal:signal?AbortSignal.any?.([signal,late])??late:late})
  return r.ok?await r.json():{answer:null,reason:'down'}
 }catch{return {answer:null,reason:'down'}}
}
const agoWords=days=>days===0?'today':days===1?'yesterday':timeAgo(days)+' ago'
// What the AI is told about a bottle. Facts only, with a short id in place of the real one.
const describe=(id,extra={})=>{const r=map[id];return {name:r[0],brand:r[1],leans:r[7].slice(0,4),notes:notesOf(r).slice(0,6),...(state['rating'+id]?{stars:state['rating'+id]}:{}),...extra}}
const partOfDay=(h=new Date().getHours())=>h<5?'late night':h<12?'morning':h<17?'afternoon':h<21?'evening':'night'

// ---------- Each tool's answer ----------
// Every reason the rules give is read from the diary, ratings or listed notes.

// Some messages aren't about fragrance at all. These are caught here, before anything is
// sent anywhere, so real help never depends on the AI or a connection.
const needsCare=/\b(kill(ing)? my ?self|suicid\w*|end(ing)? (my life|it all)|(want|going|ready) to die|wanna die|better off (dead|without me)|(hurt|harm|cut)(ting|ing)? my ?self|self.?harm|don.?t (want|wanna) (to )?(be (here|alive)|live|exist|wake up)|no reason to live|my last (night|day) alive|(he|she|they|dad|father|mom|mother|boyfriend|girlfriend|husband|wife|partner|someone|somebody) (hits|hit|beats|beat|hurts|abuses|abused|raped|molested) me|(being|was|got) (abused|raped|molested))\b/i

// A plan in their own words becomes {status, say, picks}, with up to five of their
// bottles, best first. `lean` is 'lighter' or 'bolder' than the bottle `than`.
async function askKolone(text,{lean,than,signal}={}){
 if(needsCare.test(text.replace(/[‘’]/g,"'")))return {status:'care',say:'',picks:[]}
 const plan=readPlan(text)
 plannedDay={weather:plan.weather,occasion:plan.occasion}
 let list,own,facts
 try{
  list=rotationOptions().filter(x=>x.days!==0)
  if(plan.forgotten)list=[...list].sort((a,b)=>(b.days??9999)-(a.days??9999))
  if(lean){const from=heft(map[than]);list=list.filter(x=>x.id!==than&&(lean==='lighter'?heft(map[x.id])<from-.2:heft(map[x.id])>from+.2))}
  own=list.slice(0,5).map(x=>({id:x.id,why:askReason(x)}))
  facts=list.slice(0,14).map((x,i)=>describe(x.id,{id:'b'+(i+1),...(x.days===null?{}:{lastWorn:agoWords(x.days)}),suits:dayFit(map[x.id]).reasons.map(v=>v.toLowerCase())}))
 }finally{plannedDay=null} // Home must not keep this plan.
 if(!own.length)return {status:'pick',say:'',picks:own}
 const {answer}=await askServer('ask',{plan:plan.forgotten&&!text.trim()?'something I forgot':text,now:{day:new Date().toLocaleDateString('en-US',{weekday:'long'}),time:partOfDay(),weather:{Warm:'warm',Cool:'cool',Rain:'rainy'}[plan.weather]},lean,than:than&&map[than][0],bottles:facts},signal)
 if(!answer)return {status:'pick',say:'',picks:own}
 const picks=answer.picks.map(p=>({id:list[Number(p.id.slice(1))-1].id,why:p.why}))
 // The rest of the shortlist stays behind "Something else".
 return {...answer,picks:answer.status==='pick'?[...picks,...own.filter(o=>!picks.some(p=>p.id===o.id))].slice(0,5):[]}
}
// Yes, Sample it first or Skip it, with the one reason that decided it.
// The rules decide. The AI may only write a better reason, and only when the reason
// isn't already the person's own rating or something they asked to avoid.
async function buyVerdict(id,signal){
 const own=ruleVerdict(id)
 if(own.final||!aiReady())return own
 const {closest,overlap,valid}=shelfCheck(map[id]),score=fit(map[id])?.score??null
 const {answer}=await askServer('buy',{scent:describe(id),facts:{verdict:own.verdict,...(closest?{closest:map[closest][0],shared:overlap.length,listed:valid||0,wornClosest:state.wears.filter(w=>w.id===closest).length}:{}),fit:score===null?'unknown':score>=68?'strong':score>=42?'fair':'weak'}},signal)
 // When the point is a bottle they own, it has to be named.
 return answer&&(!own.near||answer.why.includes(map[own.near][0]))?{...own,why:answer.why}:own
}
function ruleVerdict(id){
 const r=map[id],{closest,overlap,valid}=shelfCheck(r),same=overlapPercent(r)||0,score=fit(r)?.score??null
 const worn=closest?state.wears.filter(w=>w.id===closest).length:0,near=closest?map[closest]:null
 // They have already smelled it, so their own rating beats any score.
 const stars=state['rating'+id]
 if(stars&&stars<=2)return {final:true,verdict:'skip',why:`You gave it ${stars===1?'one star':'two stars'}.`}
 if(excludedByTaste(r,state))return {final:true,verdict:'skip',why:'It has something you asked to avoid.'}
 if(near&&same>=50)return {verdict:'skip',near:closest,why:`You own ${near[0]}, which shares ${overlap.length} of its ${valid} listed notes.${worn?` You’ve worn it ${worn===1?'once':worn+' times'}.`:' You haven’t worn it yet.'}`}
 if(stars>=4)return {final:true,verdict:'yes',why:`You gave it ${stars===5?'five':'four'} stars.`}
 if(learning())return {final:true,verdict:'sample',why:`KOLONE is still learning your taste. Rate ${ratingsLeft()} more ${ratingsLeft()===1?'scent':'scents'} for a clearer answer.`}
 if(score!==null&&score<42)return {verdict:'skip',why:'It leans away from the scents you rate highest.'}
 if(score!==null&&score>=68&&same<35)return {verdict:'yes',why:near?'It suits your taste, and nothing on your shelf is close to it.':'It suits your taste.'}
 if(near&&same>=35)return {verdict:'sample',near:closest,why:`It suits you, but it sits close to ${near[0]}. Try it on skin before you decide.`}
 return {verdict:'sample',why:'It’s near your taste, but not a sure thing. Try it on skin first.'}
}
// The best partner on the shelf. The heavier scent goes on first, so it doesn't bury
// the lighter one.
const heavyAccords=/amber|vanilla|woody|leather|\boud\b|tobacco|warm spicy|balsamic|smoky|sweet|patchouli|musky/
const heft=r=>r[7].reduce((n,a,i)=>n+(heavyAccords.test(a)?1/(1+i*.4):0),0)
async function layerPair(id,signal){
 const r=map[id],weight=heft
 const mine=weight(r),best=state.Shelf.filter(other=>other!==id&&map[other]&&photoOf(other)!==photoOf(id)&&state.inventory[other]?.left!==0&&!excludedByTaste(map[other],state)).map(other=>{
  const o=map[other],shared=o[7].filter(a=>r[7].includes(a)).length
  // One or two accords in common ties a pair together. More than that is just more of the same.
  const tie=shared===0?-1.5:shared<=2?1.5:shared===3?.4:-1
  return {id:other,points:tie+Math.min(1.6,Math.abs(weight(o)-mine))+((state['rating'+other]||3)-3)*.4}
 }).sort((a,b)=>b.points-a.points)[0]
 if(!best||best.points<.5)return null
 const other=map[best.id],[first,then]=weight(other)>mine?[best.id,id]:[id,best.id]
 const lead=[...new Set([map[first][7][0],map[then][7].find(a=>a!==map[first][7][0])])].filter(Boolean)
 const own=lead.length>1?`Together they lean ${lead[0]} with a ${lead[1]} edge.`:`Together they stay ${lead[0]||'close to skin'}.`
 const {answer}=await askServer('layer',{first:describe(first),then:describe(then)},signal)
 return {first,then,why:answer?.why||own}
}
// A photo becomes {found:[{id, sure}], missing:[names]}. The photo is made small first,
// which also drops its location, and KOLONE never keeps it.
async function readBottles(photo,signal){
 if(!aiReady()){
  await new Promise(done=>setTimeout(done,900))
  return {example:true,missing:[],found:featured.slice(0,3).map((id,i)=>({id,sure:i<2}))}
 }
 const {answer}=await askServer('scan',{photo:await smallPhoto(photo)},signal)
 if(!answer)throw Error('No answer')
 const found=[],missing=[]
 const matches=await Promise.all(answer.found.slice(0,24).map(x=>findLabel(x).catch(()=>null)))
 for(const [i,m] of matches.entries()){
  if(!m)missing.push([answer.found[i].brand,answer.found[i].name].filter(Boolean).join(' '))
  else if(!found.some(f=>f.id===m.id))found.push(m)
 }
 return {found,missing}
}
async function smallPhoto(photo){
 const image=await createImageBitmap(photo,{imageOrientation:'from-image'}).catch(()=>createImageBitmap(photo))
 try{
  for(const [side,quality] of [[1400,.72],[1200,.66],[1000,.6],[800,.5],[640,.4]]){
   const k=Math.min(1,side/Math.max(image.width,image.height)),c=document.createElement('canvas')
   c.width=Math.max(1,Math.round(image.width*k));c.height=Math.max(1,Math.round(image.height*k))
   c.getContext('2d').drawImage(image,0,0,c.width,c.height)
   const url=c.toDataURL('image/jpeg',quality)
   if(url.length<=230000)return url
  }
 }finally{image.close?.()}
 throw Error('Photo too large')
}
// Finds a printed label in the catalog. Only an exact name from the same house counts
// as sure. Anything looser is shown unticked, for them to decide.
const labelKey=v=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
async function findLabel({brand,name,sure}){
 const short=name.replace(/\b(eau de (parfum|toilette|cologne)|extrait( de parfum)?|parfum spray|natural spray|vaporisateur|edp|edt)\b/gi,' ').replace(/\s+/g,' ').trim()||name
 for(const q of new Set([brand+' '+short,short])){
  if(labelKey(q).length<3)continue
  const {out=[]}=await requestCatalog({mode:'search',q,start:0,seq:0,custom:state.custom})
  const house=labelKey(brand),near=r=>!house||labelKey(r[1]).includes(house)||house.includes(labelKey(r[1]))
  const rows=out.filter(near),exact=rows.find(r=>labelKey(r[0])===labelKey(short)),row=exact||rows[0]
  if(row){await loadRow(row[8]);return {id:row[8],sure:sure&&!!exact}}
 }
 return null
}
// Last month in a few sentences. Needs five wears, because a thin letter feels fake.
function monthLetter(now=new Date()){
 const date=new Date(now.getFullYear(),now.getMonth()-1,1),key=localDay(date).slice(0,7),month=date.toLocaleString('en',{month:'long'})
 const wears=state.wears.filter(w=>w.day.startsWith(key)&&map[w.id])
 if(wears.length<5)return null
 const top=ranking(wears.map(w=>w.id)),[lead,times]=top[0],name=id=>map[id][0],lines=[]
 const accords=ranking(wears.flatMap(w=>map[w.id][7].slice(0,2))).map(x=>x[0])
 lines.push(top[1]&&top[1][1]===times?`${month} had no single favorite. You moved between ${top.length} scents and gave none of them the last word.`:`${month} belonged to ${name(lead)}. You reached for it ${countWord(times)} times, more than anything else on your shelf.`)
 if(accords.length>1)lines.push(`Most of what you wore leaned ${accords[0]} and ${accords[1]}.${top.length>=5?` You still made room for ${top.length} different scents.`:''}`)
 const loved=ranking(wears.filter(w=>w.feel===1).map(w=>w.id))[0],passed=ranking(wears.filter(w=>w.feel===-1).map(w=>w.id))[0]
 if(loved&&loved[0]!==lead)lines.push(`The one that surprised you may be ${name(loved[0])}. You wore it less, and said you loved it.`)
 else if(passed)lines.push(`${name(passed[0])} didn’t land. It may suit another season better.`)
 // Only bottles worn before that month count as waiting. A new one may have just arrived.
 const last=new Map();for(const w of state.wears)if(!last.has(w.id)||last.get(w.id)<w.day)last.set(w.id,w.day)
 const forgotten=state.Shelf.filter(id=>map[id]&&last.get(id)<key&&(state['rating'+id]||3)>=3&&state.inventory[id]?.left!==0).sort((a,b)=>last.get(a).localeCompare(last.get(b)))[0]
 if(forgotten)lines.push(`${name(forgotten)} waited all month. Give it an evening soon.`)
 const kept=keptLetter(key,forgotten)
 const sky=ranking(wears.map(w=>w.weather).filter(Boolean))[0]
 // Saved memories are left out on purpose. They are private, and the letter reads fine
 // without them.
 const facts={wears:wears.length,bottles:top.length,most:{name:name(lead),times},leans:accords.slice(0,2),...(loved?{loved:name(loved[0])}:{}),...(passed?{disliked:name(passed[0])}:{}),...(forgotten?{forgotten:name(forgotten)}:{}),...(sky?{weather:'mostly '+{Warm:'warm',Cool:'cool',Rain:'rainy'}[sky[0]]}:{})}
 return {key,month,lines:kept||lines,lead,forgotten,facts,written:!!kept}
}
// The letter is written once, while they look at their profile, and kept on this device.
// Until it arrives the card shows KOLONE's own version, so there is never a wait.
const keptLetter=(key,forgotten='')=>{try{const l=JSON.parse(local.get('letter'));return l?.key===key&&l.forgotten===forgotten&&Array.isArray(l.lines)&&l.lines.every(x=>typeof x==='string')?l.lines:null}catch{return null}}
let letterTried=''
async function writeLetter(l){
 if(l.written||letterTried===l.key||!isPremium()||!aiReady())return
 letterTried=l.key
 const {answer}=await askServer('letter',{month:l.month,facts:l.facts})
 if(!answer)return
 local.put('letter',JSON.stringify({key:l.key,forgotten:l.forgotten||'',lines:answer.lines}))
 // Swap the card only if they aren't already reading the other one.
 const card=document.querySelector('.letterCard')
 if(card&&!document.querySelector('dialog[open]'))card.outerHTML=letterCard()
}

const countWord=n=>['','one','two','three','four','five','six','seven','eight','nine','ten'][n]||String(n)

// ---------- Reading a plan ----------
const planWords={
 occasion:[['Formal',/wedding|formal|gala|prom\b|church|ceremony|graduation|funeral|interview|suit\b/],['Evening',/date|dinner|tonight|party|club|night|concert|theater/],['Work',/work|office|school|class|meeting|exam|study/],['Casual',/casual|relax|weekend|brunch|errand|walk|gym|beach|travel|trip|home|coffee|friends/]],
 weather:[['Rain',/rain|storm|drizzl/],['Warm',/\bhot\b|warm|heat|summer|beach|humid/],['Cool',/cold|cool|snow|winter|freez|chilly/]]
}
function readPlan(text){
 const said=String(text).toLowerCase(),find=k=>planWords[k].find(([,rx])=>rx.test(said))?.[0]
 return {occasion:find('occasion'),weather:find('weather')||(state.context?.date===localDay()?state.context.weather:undefined),forgotten:/forg[oe]t|haven.?t worn|lately|neglect|in a while|dust/.test(said)}
}
const timeAgo=days=>days<14?days+' days':days<60?Math.floor(days/7)+' weeks':Math.floor(days/30)+' months'
function askReason({id,days}){
 const stars=state['rating'+id],suits=dayFit(map[id]).reasons.map(x=>x.toLowerCase())
 const first=suits.length?listed(suits):'',rated=stars>=4?`You gave it ${stars===5?'five':'four'} stars`:''
 const since=days===null?'you haven’t worn it yet':days>=5?`it’s been ${timeAgo(days)}`:''
 const second=rated&&since?rated+(days===null?', but ':', and ')+since:rated||since
 const say=s=>s?s[0].toUpperCase()+s.slice(1)+'.':''
 return [say(first),say(second)].filter(Boolean).join(' ')||'A good match for your taste.'
}

// ---------- Ask KOLONE ----------
// On Home this is a window into the room, with their own bottles standing in it.
const askLine=(hour=new Date().getHours())=>hour<17?'What’s the occasion?':'Where are you going tonight?'
function askScene(){
 if(!premiumVisible()||!state.Shelf.length)return ''
 setTimeout(paintScene)
 return `<button type=button class=askScene onclick="openAsk(this)"><span class=sceneWords><span>${premiumMark(15)}Ask KOLONE</span><strong>${askLine()}</strong></span></button>`
}
// Lit once and kept as a still, so Home never runs the light. Drawn again only when the
// row of bottles or the width changes.
const sceneStill={key:'',canvas:null}
async function paintScene(){
 const host=document.querySelector('.askScene')
 if(!host)return
 const ids=shelfRow(),w=host.clientWidth,h=host.clientHeight,key=[ids,w,h].join('|')
 try{
  if(sceneStill.key!==key){
   const image=await roomPhoto(ids),room=document.createElement('canvas')
   film(room,image,{w,h,ground:.60,most:ids.length>1?.45:.5,across:.9,spread:ids.length>1?1.9:1.3})(30)
   const still=document.createElement('canvas');still.width=room.width;still.height=room.height;still.getContext('2d').drawImage(room,0,0)
   room.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext()
   if(ids.length<3)image?.close?.()
   Object.assign(sceneStill,{key,canvas:still})
  }
  const now=document.querySelector('.askScene')
  if(now&&!now.querySelector('canvas'))now.prepend(sceneStill.canvas)
 }catch{issue('Ask scene')} // The words still read on black.
}
// Tapping an idea asks it. Typing works for anything else.
const askIdeas=[['Dinner','dinner tonight'],['Work','work'],['A date','a date'],['A wedding','a wedding'],['The weekend','a slow weekend'],['Surprise me','']]
const askGhosts=['dinner by the water','a long day','a quiet wedding','a cold walk','a first date']
function openAsk(from=null){
 if(!state.Shelf.length)return go('Add')
 if(!mayUse('ask'))return
 const row=shelfRow()
 // One sentence they finish. No box, no form.
 const question=(text='',note='')=>`<form class=askForm><label for=askPlan>${note||'I’m dressing for'}</label><div class=askField><textarea id=askPlan name=plan rows=1 maxlength=160 enterkeyhint=go autocomplete=off autocapitalize=off>${esc(text)}</textarea><span class=askGhost aria-hidden=true></span></div>
 <button class=roomMain>Ask</button></form><div class=askIdeas>${askIdeas.map(([label,say])=>`<button type=button data-say="${say}">${label}</button>`).join('')}</div>`
 const d=premiumRoom('Ask KOLONE',question(),row,from),still=matchMedia('(prefers-reduced-motion: reduce)').matches
 d.classList.add('asking')
 d.insertAdjacentHTML('beforeend',roomClose())
 const gone=new AbortController();d.addEventListener('close',()=>gone.abort())
 let picks=[],at=0,busy=false,plan='',ghost=0
 // The examples change slowly behind the caret, and stop once there are words.
 const haunt=()=>{const g=d.querySelector('.askGhost');if(!g)return;g.classList.remove('seen');setTimeout(()=>{g.textContent=askGhosts[ghost++%askGhosts.length];g.classList.add('seen')},still?0:420)}
 haunt();const timer=still?0:setInterval(haunt,3800);d.addEventListener('close',()=>clearInterval(timer))
 const show=(note='')=>{
  const {id,why}=picks[at],r=map[id]
  d.words(`<p class=roomBrand>${plan?'For '+esc(plan):'You forgot about this one'}</p><h2 class="${r[0].length>18?'long':''}" aria-label="${esc(r[0]+' by '+r[1])}">${esc(r[0])}</h2><p class=roomLine data-why>${esc(why)}</p>
  <button type=button class=roomMain data-wear>Wear it</button><div class=askTurn><button type=button data-lean=lighter>Lighter</button><button type=button data-lean=bolder>Bolder</button>${picks.length>1?'<button type=button data-next>Something else</button>':'<button type=button data-again>Ask again</button>'}</div>`)
  d.classList.remove('asking');d.light([id])
 }
 // A sentence with no bottle, and a way to ask again.
 const aside=(say,more=true)=>{d.words(`<p class=roomSay>${esc(say)}</p>${more?'<button type=button class=roomMain data-again>Ask something else</button>':''}<div class="roomFoot one"><button type=button data-close>Close</button></div>`);d.classList.remove('asking');d.light(row,1.4)}
 const ask=async(text,surprise=false)=>{
  text=text.replace(/\s+/g,' ').trim()
  if(!text&&!surprise||busy)return
  if(!usesLeft('ask'))return openPremium('ask')
  // The lights go down while it thinks. The pause is short, and there on purpose.
  busy=true;document.activeElement?.blur?.();d.words(`<p class=askEcho role=status>${surprise?'Surprise me':esc(text)}</p>`);d.classList.add('thinking')
  try{
   const [found]=await Promise.all([askKolone(surprise?'something I forgot':text,{signal:gone.signal}),new Promise(r=>setTimeout(r,still?0:1300))])
   if(!d.isConnected)return
   // Only a real pick counts toward the month.
   if(found.status==='care')careWords(d)
   else if(found.status!=='pick')aside(found.say)
   else if(!found.picks.length)aside(nothingFits(),false)
   else{picks=found.picks;at=0;plan=surprise?'':text.replace(/^for /i,'').replace(/[.?!]+$/,'');countUse('ask');show()} // Counted only when it worked.
  }catch{if(d.isConnected){d.words(question(text,'That didn’t work. Try once more for'));d.classList.add('typed')}issue('Ask KOLONE')}
  finally{busy=false;d.classList.remove('thinking')}
 }
 // A change of mind is part of the same question, so it isn't counted.
 const lean=async way=>{
  if(busy)return
  busy=true
  try{
   d.classList.add('thinking')
   const {status,picks:found}=await askKolone(plan||'something I forgot',{lean:way,than:picks[at].id,signal:gone.signal})
   if(!d.isConnected)return
   if(status==='pick'&&found.length){picks=found;at=0;show()}
   else{const line=d.querySelector('[data-why]');line.textContent=`Nothing ${way} on your shelf suits this. I’d stay with ${map[picks[at].id][0]}.`;d.querySelector(`[data-lean=${way}]`)?.remove()}
  }catch{issue('Ask KOLONE')}
  finally{busy=false;d.classList.remove('thinking')}
 }
 d.addEventListener('submit',e=>{e.preventDefault();ask(e.target.plan.value)})
 // Pressing Ask must not close the keyboard first. The words would move down and the tap
 // would land on nothing.
 d.addEventListener('mousedown',e=>{if(e.target.closest('.askForm .roomMain'))e.preventDefault()})
 d.addEventListener('input',e=>{const t=e.target;t.style.height='auto';t.style.height=t.scrollHeight+'px';d.classList.toggle('typed',!!t.value.trim())})
 d.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.name==='plan'){e.preventDefault();ask(e.target.value)}})
 d.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if('say' in b.dataset)ask(b.dataset.say,!b.dataset.say)
  if('lean' in b.dataset)lean(b.dataset.lean)
  if('next' in b.dataset){at=(at+1)%picks.length;show()}
  if('again' in b.dataset){d.classList.remove('typed');plan='';d.classList.add('asking');d.words(question());haunt();d.light(row,1.4)}
  // The advice turns into a wear, with the same moment as any other.
  if('wear' in b.dataset){d.close();logWear(picks[at].id)}
 })
}

const nothingFits=()=>state.Shelf.length&&state.Shelf.every(id=>state.wears.some(w=>w.id===id&&w.day===localDay()))?`You’ve already worn ${state.Shelf.length===1?'your only bottle':'everything you own'} today.`:'Nothing left on your shelf suits today. The ones you rated low or marked empty stay out of the way.'
// Fixed words, never the AI's. Nothing here is counted, saved or sent.
function careWords(d){
 d.words(`<h2 class=long>I’m glad you said something.</h2><p class=roomLine>You deserve a real person for this, not an app. In the US you can call or text 988 at any hour, free. If you’re in danger right now, call 911. If there’s someone you trust nearby, tell them too.</p>
 <a class=roomMain href="tel:988">Call 988</a><div class=roomFoot><a href="sms:988">Text 988</a><a href="https://findahelpline.com" target=_blank rel=noreferrer>Outside the US</a><button type=button data-close>Close</button></div>`)
 // The bottles step back. This isn't the moment for them.
 d.classList.remove('asking');d.classList.add('care')
}

// ---------- On a scent page ----------
// One row. A scent they own can be layered. One they don't can be judged.
function advisorRow(r){
 if(!premiumVisible())return ''
 if(!state.Shelf.includes(r[8]))return `<button type=button class=premiumDoor onclick="openVerdict()"><span>Should I buy this?</span>${premiumMark(17)}</button>`
 return state.Shelf.length>1?`<button type=button class=premiumDoor onclick="openLayer()"><span>Layer it with</span>${premiumMark(17)}</button>`:''
}
const verdictWords={yes:['Yes.','Add to wishlist'],sample:['Sample it first.','Where to find one'],skip:['Skip it.','See the one you own']}
// Opens the room at once with the bottle in low light, then brings the answer up. A
// quick answer still gets a short beat, so it feels considered.
async function considered(label,id,echo,work){
 const d=premiumRoom(label,`<p class=askEcho role=status>${echo}</p>`,[id]),gone=new AbortController()
 d.classList.add('thinking');d.insertAdjacentHTML('beforeend',roomClose());d.addEventListener('close',()=>gone.abort())
 const still=matchMedia('(prefers-reduced-motion: reduce)').matches
 try{const [result]=await Promise.all([work(gone.signal),new Promise(r=>setTimeout(r,still?0:1100))]);return {d,result}}
 catch{issue(label);return {d,failed:true}}
 finally{d.classList.remove('thinking')}
}
const roomDone='<div class="roomFoot one"><button type=button data-close>Close</button></div>'
function tryAgain(d,again){
 d.words(`<h2 class=long>That didn’t go through.</h2><p class=roomLine>It wasn’t counted. Try again in a moment.</p><button type=button class=roomMain data-retry>Try again</button>${roomDone}`)
 d.querySelector('[data-retry]').onclick=()=>{d.close();again()}
}
async function openVerdict(id=detail){
 if(!mayUse('buy',id))return
 const {d,result:v,failed}=await considered('Should I buy this?',id,'Checking your shelf',signal=>buyVerdict(id,signal))
 if(!d.isConnected)return
 if(failed)return tryAgain(d,()=>openVerdict(id))
 countUse('buy',id)
 const r=map[id],[title,action]=verdictWords[v.verdict],wished=state.Wishlist.includes(id)
 const show=v.verdict==='skip'?!!v.near:v.verdict==='yes'?!wished:true
 d.words(`<p class=roomBrand>${esc(r[0])}</p><h2>${title}</h2><p class=roomLine>${esc(v.why)}</p>${show?`<button type=button class=roomMain data-act>${action}</button>`:''}${roomDone}`)
 // Next to the one they own, when that is the reason.
 d.light(v.near?[id,v.near]:[id])
 const act=d.querySelector('[data-act]')
 if(act)act.onclick=()=>{
  d.close()
  if(v.verdict==='skip')return openItem(v.near)
  if(v.verdict==='yes')return toggle('Wishlist',id)
  const explore=[...document.querySelectorAll('.fragranceTabs button')].find(b=>b.textContent==='Explore')
  if(explore){switchDetail(explore);document.querySelector('.sourcing')?.scrollIntoView({block:'start'})}
 }
}
async function openLayer(id=detail){
 if(!mayUse('layer',id))return
 const {d,result:pair,failed}=await considered('Layer it',id,'Finding its partner',signal=>layerPair(id,signal))
 if(!d.isConnected)return
 if(failed)return tryAgain(d,()=>openLayer(id))
 // Not counted, because there was no pairing to give.
 if(!pair){d.words(`<h2>This one stands alone.</h2><p class=roomLine>Nothing on your shelf pairs well with it yet.</p>${roomDone}`);return d.light([id])}
 countUse('layer',id)
 const both=map[pair.first][0]+map[pair.then][0]
 d.words(`<h2 class="long ${both.length>44?'longer':''}">${esc(map[pair.first][0])}, then ${esc(map[pair.then][0])}.</h2><p class=roomLine>${esc(pair.why)} Start with one spray of each.</p><button type=button class=roomMain data-wear>Wear both today</button>${roomDone}`)
 d.light([pair.first,pair.then])
 d.querySelector('[data-wear]').onclick=()=>{
  d.close()
  // The first goes in quietly, so only one moment plays.
  const worn=x=>state.wears.some(w=>w.id===x&&w.day===localDay())
  if(!worn(pair.first)){state.wears.unshift({id:pair.first,day:localDay(),at:Date.now(),name:map[pair.first][0],brand:map[pair.first][1],...wearConditions()});save('')}
  if(!worn(pair.then))logWear(pair.then)
  else{message('Logged for today');render()}
 }
}

// ---------- Bottle scan ----------
const scanRow=()=>premiumVisible()?`<button type=button class=premiumDoor onclick="openScan()"><span>Scan your bottles</span>${premiumMark(17)}</button>`:''
function openScan(){
 if(!mayUse('scan'))return
 const d=premiumRoom('Scan your bottles','',[]),gone=new AbortController();let url=''
 d.classList.add('scan');d.insertAdjacentHTML('beforeend',roomClose())
 d.addEventListener('close',()=>{gone.abort();if(url)URL.revokeObjectURL(url)})
 const start=(title='Stand them together.',line='One photo, good light, names facing you.')=>{
  d.classList.remove('reviewing')
  d.words(`<h2>${title}</h2><p class=roomLine>${line}</p><label class=roomMain>Take a photo<input type=file accept="image/*" capture=environment></label><div class="roomFoot one"><label class=roomQuiet>Choose from your photos<input type=file accept="image/*"></label></div>`)
 }
 start()
 d.addEventListener('change',async e=>{
  const photo=e.target.type==='file'&&e.target.files?.[0]
  if(!photo)return
  if(url)URL.revokeObjectURL(url)
  url=URL.createObjectURL(photo)
  // Their own photo fills the room while it is read.
  d.querySelector('.scanPhoto')?.remove()
  d.insertAdjacentHTML('afterbegin','<img class=scanPhoto alt="">');d.querySelector('.scanPhoto').src=url
  d.words('<p class=askEcho role=status>Reading the labels</p>');d.classList.add('thinking')
  let result
  try{result=await readBottles(photo,gone.signal)}catch{result=null;issue('Bottle scan')}
  d.classList.remove('thinking');d.querySelector('.scanPhoto')?.remove()
  if(!d.isConnected)return
  if(!result)return start('That photo didn’t go through.','It wasn’t counted. Try again in a moment.')
  if(!result.found.length&&!result.missing.length)return start('I couldn’t read those.','Move closer, or turn the names to face you.')
  countUse('scan');review(result)
 })
 const review=({found,missing,example})=>{
  // Unsure matches start unticked, so nothing wrong lands on the shelf by itself.
  const has=id=>state.Shelf.includes(id),fresh=found.filter(x=>!has(x.id)).length
  d.classList.add('reviewing')
  d.words(`<h2 class=long>${!found.length?'Not in the catalog yet.':!fresh?'You have all of these.':fresh===1?'One new bottle.':`${countWord(fresh)[0].toUpperCase()+countWord(fresh).slice(1)} new bottles.`}</h2>${example?'<p class=roomLine>These are examples. Your photo isn’t read until the AI is connected.</p>':''}
  <div class=scanList>${found.map(x=>`<label>${bottleImage(x.id,map[x.id])}<span><strong>${esc(map[x.id][0])}</strong><small>${has(x.id)?'On your shelf':x.sure?esc(map[x.id][1]):'Is this right?'}</small></span>${has(x.id)?'':`<input type=checkbox value="${x.id}" ${x.sure?'checked':''}><i aria-hidden=true></i>`}</label>`).join('')}
  ${missing.slice(0,6).map(n=>`<button type=button data-missing="${esc(n)}"><span><strong>${esc(n)}</strong><small>Add it by hand</small></span>${icon('right',18)}</button>`).join('')}</div>
  ${fresh?'<button type=button class=roomMain data-add></button>':''}<div class="roomFoot one"><button type=button data-over>Take another photo</button></div>`)
  d.scrollTop=0
  const add=d.querySelector('[data-add]'),chosen=()=>[...d.querySelectorAll('.scanList input:checked')].map(i=>i.value)
  const count=()=>{if(!add)return;const n=chosen().length;add.disabled=!n;add.textContent=n?`Add ${n===1?'it':n} to your shelf`:'Choose your bottles'}
  d.querySelector('.scanList').onchange=count;count()
  d.querySelector('[data-over]').onclick=()=>{if(mayUse('scan'))start()}
  for(const b of d.querySelectorAll('[data-missing]'))b.onclick=()=>{d.close();addCustom(b.dataset.missing)}
  if(add)add.onclick=()=>{
   const ids=chosen().filter(id=>!has(id))
   if(example)return start('That was a preview.','Nothing was added to your shelf.')
   d.close()
   state.Shelf.unshift(...ids);for(const k of ['Samples','Wishlist'])state[k]=state[k].filter(id=>!ids.includes(id))
   invalidatePicks();save(ids.length===1?'Added to your shelf':`${ids.length} added to your shelf`);go('Shelf')
  }
 }
}

// ---------- The monthly letter ----------
// Everyone sees how their own letter starts. Members can open it.
function letterCard(){
 const l=premiumVisible()&&monthLetter()
 if(!l)return ''
 writeLetter(l)
 return `<button type=button class="letterCard ${isPremium()?'':'sealed'}" onclick="openLetter()"><small>Your ${l.month} letter</small><p>${esc(l.lines.slice(0,l.written?1:2).join(' '))}</p><span>${isPremium()?'Read':'Read the rest'} ${icon('right',17)}</span></button>`
}
function openLetter(){
 if(!isPremium())return openPremium('letter')
 const l=monthLetter()
 if(!l)return
 const d=premiumRoom(l.month,`<h2>${l.month}</h2>${l.lines.map(x=>`<p class=letterLine>${esc(x)}</p>`).join('')}${l.forgotten?`<button type=button class=roomMain data-open>See ${esc(map[l.forgotten][0])}</button>`:''}<div class="roomFoot one"><button type=button data-close>Close</button></div>`,[l.lead])
 d.classList.add('letter');d.scrollTop=0;d.light([l.lead])
 const open=d.querySelector('[data-open]')
 if(open)open.onclick=()=>{d.close();openItem(l.forgotten)}
}
