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
  const late=AbortSignal.timeout({scan:33000,letter:28000,chat:12500}[job]||9500)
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

// KOLONE's own answer to a plan, best first, up to five bottles. It is what people get when
// the AI is off or slow. `lean` is 'lighter' or 'bolder' than the bottle `than`.
async function askKolone(text,{lean,than}={}){
 if(needsCare.test(text.replace(/[‘’]/g,"'")))return {status:'care',say:'',picks:[]}
 const plan=readPlan(text)
 plannedDay={weather:plan.weather,occasion:plan.occasion}
 try{
  let list=rotationOptions().filter(x=>x.days!==0)
  if(plan.forgotten)list=[...list].sort((a,b)=>(b.days??9999)-(a.days??9999))
  if(lean){const from=heft(map[than]);list=list.filter(x=>x.id!==than&&(lean==='lighter'?heft(map[x.id])<from-.2:heft(map[x.id])>from+.2))}
  return {status:'pick',say:'',picks:list.slice(0,5).map(x=>({id:x.id,why:askReason(x)}))}
 }finally{plannedDay=null} // Home must not keep this plan.
}

// ---------- The conversation ----------
// `turns` is [{who:'you'|'kolone', text, ids}], ending with what they just said. Returns
// {status, say, ids}. Ids may be bottles they own or scents they don't.
async function answerTalk(turns,signal){
 const text=turns.at(-1).text
 if(needsCare.test(text.replace(/[‘’]/g,"'")))return {status:'care',say:'',ids:[]}
 if(aiReady()){
  const {input,real}=await talkFacts(turns)
  const {answer}=await askServer('chat',input,signal)
  if(answer)return {status:answer.status,say:answer.say,ids:answer.picks.map(id=>real.get(id)).filter(Boolean)}
 }
 return ownTalk(turns)
}
// Everything it may know. The whole shelf, what they lean toward, a few scents they don't
// own, and the last few turns. Memories, notes and names are left out.
async function talkFacts(turns){
 const text=turns.at(-1).text,plan=readPlan(text),real=new Map(),today=localDay()
 const give=(id,letter,extra)=>{const short=letter+([...real.keys()].filter(k=>k[0]===letter).length+1);real.set(short,id);return describe(id,{id:short,...extra})}
 plannedDay={weather:plan.weather,occasion:plan.occasion}
 let bottles
 try{
  const ready=rotationOptions().filter(x=>x.days!==0),fits=new Set(ready.map(x=>x.id))
  const last=new Map();for(const w of state.wears)if(!last.has(w.id)||last.get(w.id)<w.day)last.set(w.id,w.day)
  const rest=state.Shelf.filter(id=>map[id]&&!fits.has(id))
  bottles=[...ready.map(x=>[x.id,'']),...rest.map(id=>[id,last.get(id)===today?'worn today':state.inventory[id]?.left===0?'empty':state['rating'+id]<3?'rated low':'not for this season'])].slice(0,24).map(([id,note])=>{
   const days=last.has(id)?daysApart(today,last.get(id)):null,wears=state.wears.filter(w=>w.id===id).length
   return give(id,'b',{...(days===null?{}:{lastWorn:agoWords(days)}),...(wears?{wears}:{}),suits:dayFit(map[id]).reasons.map(v=>v.toLowerCase()),...(note?{note}:{})})
  })
 }finally{plannedDay=null}
 const asked=await namedScents(text),kept=turns.slice(0,-1).flatMap(t=>t.ids||[]).filter(id=>map[id]&&!state.Shelf.includes(id))
 const ideas=[...new Set([...asked,...kept,...availablePicks(dailySet),...state.Wishlist])].filter(id=>map[id]&&!state.Shelf.includes(id)).slice(0,8).map(id=>give(id,'i',asked.includes(id)?{asked:true}:{}))
 const likes=[...new Set([...state.prefs,...ranking(state.Shelf.filter(id=>map[id]&&(state['rating'+id]||0)>=4).flatMap(id=>map[id][7].slice(0,3))).map(x=>x[0])])].slice(0,6)
 return {real,input:{turns:turns.slice(-9).map(({who,text})=>({who,text})),now:{day:new Date().toLocaleDateString('en-US',{weekday:'long'}),time:partOfDay(),weather:{Warm:'warm',Cool:'cool',Rain:'rainy'}[plan.weather||(state.context?.date===today?state.context.weather:'')]},taste:{likes,avoids:(state.avoid||[]).slice(0,6)},bottles,ideas}}
}
// Fragrances they named that aren't on the shelf. A name has to match exactly, and a single
// word also has to be well known, because "Summer" and "Dinner" are perfumes too.
const plainWords=new Set('about after again always another anything because before better between black bottle brand cologne could different dinner dressing evening every father favorite formal fragrance fresh going green lighter maybe morning mother never night office party people perfume really scent school should smell something spring stronger summer sweet there thing think today tonight tomorrow water wear wedding weekend where which white winter woman women would citrus floral woody amber spicy leather vanilla'.split(' '))
async function namedScents(text){
 const tokens=text.replace(/[^\p{L}\p{N}'’&. ]/gu,' ').split(/\s+/).filter(Boolean).slice(0,30),found=[],used=new Set()
 for(let size=Math.min(4,tokens.length);size&&found.length<2;size--)for(let i=0;i+size<=tokens.length&&found.length<2;i++){
  const span=[...Array(size)].map((_,n)=>i+n),name=tokens.slice(i,i+size).join(' ').replace(/[.]+$/,'')
  if(span.some(n=>used.has(n))||labelKey(name).length<(size>1?6:5)||size===1&&plainWords.has(name.toLowerCase()))continue
  if(state.Shelf.some(id=>map[id]&&labelKey(map[id][0])===labelKey(name))){span.forEach(n=>used.add(n));continue}
  try{
   const {out=[]}=await requestCatalog({mode:'search',q:name,start:0,seq:0,custom:state.custom}),row=out.find(r=>labelKey(r[0])===labelKey(name))
   if(!row)continue
   const r=await loadRow(row[8])
   if(size===1&&Number(r[11]||0)<1500)continue
   found.push(row[8]);span.forEach(n=>used.add(n))
  }catch{} // It just won't know that one.
 }
 return found
}
// The same conversation without the AI. It can pick, go lighter or bolder, and move on.
async function ownTalk(turns){
 const text=turns.at(-1).text,asked=turns.filter(t=>t.who==='you').map(t=>t.text),shown=turns.flatMap(t=>t.ids||[]).filter(id=>state.Shelf.includes(id)),than=shown.at(-1)
 const lean=than&&(/\b(lighter|fresher|softer|quieter|subtle)\b/i.test(text)?'lighter':/\b(bolder|stronger|heavier|louder|warmer)\b/i.test(text)?'bolder':'')
 const next=than&&/\b(something else|another|different|other one|not that|don.?t like)\b/i.test(text)
 if(!lean&&!next&&/^(why|how|who|what('s| is| are| does| do| makes)|is|are|does|do|can|could|tell|explain|compare)\b/i.test(text)&&!/\bwear\b/i.test(text))return {status:'answer',say:than&&/^why/i.test(text)?(await askKolone(asked[0]||'')).picks.find(p=>p.id===than)?.why||askReason({id:than,days:null}):'I can’t get to that one right now. I can still choose something from your shelf.',ids:[]}
 const plan=lean||next?[...asked].reverse().find(t=>readPlan(t).occasion||readPlan(t).weather)||asked[0]:text
 const {status,picks}=await askKolone(plan,{lean,than}),pick=picks.find(p=>!(next?shown:[]).includes(p.id))
 if(status==='care')return {status,say:'',ids:[]}
 if(pick)return {status:'answer',say:pick.why,ids:[pick.id]}
 return {status:'answer',say:lean?`Nothing ${lean} on your shelf suits this. I’d stay with ${map[than][0]}.`:next?'That’s everything on your shelf that suits today.':nothingFits(),ids:[]}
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
// One quiet line inside the wear card on Home. It never gets a card of its own.
const askLine=()=>premiumVisible()&&state.Shelf.length?`<button type=button class=premiumDoor onclick="openAsk()">${premiumMark(14)}<span>Ask KOLONE</span></button>`:''
// Tapping an idea asks it. Typing works for anything else.
const askIdeas=[['Tonight','What should I wear tonight?'],['Work','What should I wear to work?'],['A date','What should I wear on a date?'],['Surprise me','Something I forgot about'],['What to buy next','What should I buy next?'],['My taste','What do I seem to like?']]
const askGhosts=['what to wear tonight','what I’m missing','what to buy next','why I like amber','what to layer']
// One conversation counts as one question, with room to talk it over. It stays open for two
// hours if they close it, on this screen only. It is never saved.
const talkLimit=12,talkLife=2*3600000
let talk=null
function openAsk(from=null){
 if(!state.Shelf.length)return go('Add')
 if(talk&&Date.now()-talk.at>talkLife)talk=null
 if(!talk&&!mayUse('ask'))return
 const row=shelfRow(),still=matchMedia('(prefers-reduced-motion: reduce)').matches
 const question=()=>`<form class=askForm><label for=askPlan>Ask me</label><div class=askField><textarea id=askPlan name=plan rows=1 maxlength=240 enterkeyhint=send autocomplete=off autocapitalize=off></textarea><span class=askGhost aria-hidden=true></span></div>
 <button class=roomMain>Ask</button></form><div class=askIdeas>${askIdeas.map(([label,say])=>`<button type=button data-say="${say}">${label}</button>`).join('')}</div>`
 const d=premiumRoom('Ask KOLONE','',row,from),gone=new AbortController(),body=d.querySelector('.roomBody')
 d.insertAdjacentHTML('beforeend',roomClose()+'<button type=button class=roomNew data-new>New</button>')
 d.addEventListener('close',()=>gone.abort())
 let busy=false,ghost=0,lit=row
 // The examples change slowly behind the caret, and stop once there are words.
 const haunt=()=>{const g=d.querySelector('.askGhost');if(!g)return;g.classList.remove('seen');setTimeout(()=>{g.textContent=askGhosts[ghost++%askGhosts.length];g.classList.add('seen')},still?0:420)}
 const timer=still?0:setInterval(haunt,3800);d.addEventListener('close',()=>clearInterval(timer))
 const start=()=>{d.classList.remove('talking','typed','reading');d.classList.add('asking');d.words(question());haunt()}

 // Their words small, the reply large, and the bottle it means in the light above.
 const turnHtml=(said,reply,last)=>{
  const ids=(reply?.ids||[]).filter(id=>map[id]),one=ids.length===1?map[ids[0]]:null,owned=one&&state.Shelf.includes(ids[0]),worn=owned&&state.wears.some(w=>w.id===ids[0]&&w.day===localDay())
  if(!reply)return `<p class=askEcho role=status>${esc(said)}</p>`
  const long=reply.text.split(/\s+/).length>20
  return `<p class=said>${esc(said)}</p>${one?`<h2 class="${one[0].length>18?'long':''}" aria-label="${esc(one[0]+' by '+one[1])}">${esc(one[0])}</h2><p class=roomLine>${esc(reply.text)}</p>`:`<p class="roomSay ${long?'more':''}">${esc(reply.text)}</p>`}
  ${last&&one&&!worn?`<button type=button class=roomMain ${owned?'data-wear':'data-see'}="${ids[0]}">${owned?'Wear it':'See it'}</button>`:''}
  ${last&&owned?'<div class=askTurn><button type=button data-say="Something lighter">Lighter</button><button type=button data-say="Something bolder">Bolder</button><button type=button data-say="Something else">Something else</button></div>':''}`
 }
 const show=(waiting='')=>{
  const pairs=[]
  for(const t of talk?.turns||[])t.who==='you'?pairs.push([t.text]):pairs.at(-1)?.push(t)
  if(waiting)pairs.push([waiting])
  const full=pairs.length>=talkLimit&&!waiting
  d.classList.remove('asking','typed');d.classList.add('talking')
  const draft=d.querySelector('.talkBar textarea')?.value||''
  body.innerHTML=pairs.map(([said,reply],i)=>`<div class=turn>${turnHtml(said,reply,i===pairs.length-1)}</div>`).join('')+(full?'<footer class="roomFoot one talkEnd"><button type=button data-new>Start a new question</button></footer>':`<form class=talkBar><textarea name=reply rows=1 maxlength=240 enterkeyhint=send autocomplete=off aria-label="Reply to KOLONE" placeholder="Reply or ask anything">${esc(draft)}</textarea><button aria-label=Send ${waiting?'disabled':''}>${icon('up',19)}</button></form>`)
  d.scrollTop=d.scrollHeight
 }
 const send=async text=>{
  text=text.replace(/\s+/g,' ').trim()
  if(!text||busy)return
  if(!talk&&!usesLeft('ask'))return openPremium('ask')
  busy=true
  // The lights go down while it thinks. The pause is short, and there on purpose.
  const field=d.querySelector('.talkBar textarea');if(field)field.value=''
  document.activeElement?.blur?.();show(text);d.classList.add('thinking')
  const turns=[...(talk?.turns||[]),{who:'you',text}]
  try{
   const [reply]=await Promise.all([answerTalk(turns,gone.signal),new Promise(r=>setTimeout(r,still?0:1100))])
   if(!d.isConnected)return
   if(reply.status==='care'){d.querySelector('.roomNew')?.remove();return careWords(d)}
   // The first answer is what counts. Talking it over is part of the same question.
   if(!talk){countUse('ask');talk={turns:[]}}
   talk={turns:[...turns,{who:'kolone',text:reply.say,ids:reply.ids}],at:Date.now()}
   if(reply.ids.length)lit=reply.ids
   show();d.light(lit,reply.ids.length?0:1.4)
  }catch{
   issue('Ask KOLONE')
   if(!d.isConnected)return
   // Their words go back in the box, so nothing has to be typed twice.
   if(talk){show();d.querySelector('.talkBar textarea').value=text}
   else{start();d.querySelector('#askPlan').value=text;d.classList.add('typed')}
  }finally{busy=false;d.classList.remove('thinking')}
 }
 d.addEventListener('submit',e=>{e.preventDefault();send(e.target.querySelector('textarea').value)})
 // Pressing Send must not close the keyboard first. The words would move down and the tap
 // would land on nothing.
 d.addEventListener('mousedown',e=>{if(e.target.closest('form button'))e.preventDefault()})
 d.addEventListener('input',e=>{const t=e.target;t.style.height='auto';t.style.height=t.scrollHeight+'px';d.classList.toggle('typed',!!t.value.trim())})
 d.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.target.tagName==='TEXTAREA'){e.preventDefault();send(e.target.value)}})
 // Earlier turns read over a dimmer room.
 d.addEventListener('scroll',()=>d.classList.toggle('reading',d.classList.contains('talking')&&d.scrollHeight-d.clientHeight-d.scrollTop>90),{passive:true})
 // On iPhone the keyboard covers the page instead of shrinking it, so lift the line by hand.
 const view=globalThis.visualViewport,lift=()=>{
  const keys=Math.max(0,Math.round(innerHeight-view.height-view.offsetTop))
  d.style.setProperty('--keys',(keys>80?keys:0)+'px')
  if(keys>80&&d.classList.contains('talking'))d.scrollTop=d.scrollHeight
 }
 if(view){view.addEventListener('resize',lift);view.addEventListener('scroll',lift);d.addEventListener('close',()=>{view.removeEventListener('resize',lift);view.removeEventListener('scroll',lift)})}
 d.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if('say' in b.dataset)send(b.dataset.say)
  if('new' in b.dataset&&!busy){
   talk=null
   if(!usesLeft('ask')){d.close();return mayUse('ask')}
   lit=row;start();d.light(row,1.4)
  }
  // The advice turns into a wear, with the same moment as any other.
  if('wear' in b.dataset){d.close();logWear(b.dataset.wear)}
  if('see' in b.dataset){d.close();openItem(b.dataset.see)}
 })
 if(talk){show();lit=[...talk.turns].reverse().find(t=>t.ids?.length)?.ids||row;d.light(lit,1.4)}
 else{start();d.light(row,from?2.2:0)}
}

const nothingFits=()=>state.Shelf.length&&state.Shelf.every(id=>state.wears.some(w=>w.id===id&&w.day===localDay()))?`You’ve already worn ${state.Shelf.length===1?'your only bottle':'everything you own'} today.`:'Nothing left on your shelf suits today. The ones you rated low or marked empty stay out of the way.'
// Fixed words, never the AI's. Nothing here is counted, saved or sent.
function careWords(d){
 d.words(`<h2 class=long>I’m glad you said something.</h2><p class=roomLine>You deserve a real person for this, not an app. In the US you can call or text 988 at any hour, free. If you’re in danger right now, call 911. If there’s someone you trust nearby, tell them too.</p>
 <a class=roomMain href="tel:988">Call 988</a><div class=roomFoot><a href="sms:988">Text 988</a><a href="https://findahelpline.com" target=_blank rel=noreferrer>Outside the US</a><button type=button data-close>Close</button></div>`)
 // The bottles step back. This isn't the moment for them.
 d.classList.remove('asking','talking');d.classList.add('care')
}

// ---------- On a scent page ----------
// One row. A scent they own can be layered. One they don't can be judged.
function advisorRow(r){
 if(!premiumVisible())return ''
 if(!state.Shelf.includes(r[8]))return `<button type=button class=premiumDoor onclick="openVerdict()">${premiumMark(14)}<span>Should I buy this?</span></button>`
 return state.Shelf.length>1?`<button type=button class=premiumDoor onclick="openLayer()">${premiumMark(14)}<span>Layer it with another</span></button>`:''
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
  if(!worn(pair.first)){startLevel(pair.first);state.wears.unshift({id:pair.first,day:localDay(),at:Date.now(),name:map[pair.first][0],brand:map[pair.first][1],...wearConditions()});save('')}
  if(!worn(pair.then))logWear(pair.then)
  else{message('Logged for today');render()}
 }
}

// ---------- Bottle scan ----------
const scanRow=()=>premiumVisible()?`<button type=button class=premiumDoor onclick="openScan()">${premiumMark(14)}<span>Scan your bottles</span></button>`:''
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
