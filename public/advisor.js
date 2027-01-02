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
  const late=AbortSignal.timeout({scan:52000,letter:28000,chat:input.search?17000:12500}[job]||9500)
  const r=await fetch('/api/ai',{method:'POST',headers:apiHeaders,body:JSON.stringify({job,input}),cache:'no-store',signal:signal?AbortSignal.any?.([signal,late])??late:late})
  return r.ok?await r.json():{answer:null,reason:r.status===401?'out':'down'}
 }catch(e){return {answer:null,reason:e?.name==='TimeoutError'?'slow':'down'}}
}
const agoWords=days=>days===0?'today':days===1?'yesterday':timeAgo(days)+' ago'
// What the AI is told about a bottle. Facts only, with a short id in place of the real one.
// Notes from the top, heart and base in turn, so a long top can't push out the base.
const spreadNotes=r=>{const tiers=r.slice(3,6).map(v=>notesOf(['','','',v]));return [...new Set(Array.from({length:12},(_,i)=>tiers.map(t=>t[i])).flat().filter(Boolean))].slice(0,12)}
const describe=(id,extra={})=>{const r=map[id];return {name:r[0],brand:r[1],leans:r[7].slice(0,4),notes:spreadNotes(r),...(state['rating'+id]?{stars:state['rating'+id]}:{}),...extra}}
const partOfDay=(h=new Date().getHours())=>h<5?'late night':h<12?'morning':h<17?'afternoon':h<21?'evening':'night'

// ---------- Each tool's answer ----------
// Every reason the rules give is read from the diary, ratings or listed notes.

// Some messages aren't about fragrance at all. These are caught here, before anything is
// sent anywhere, so real help never depends on the AI or a connection.
const needsCare=/\b(kill(ing)? my ?self|suicid\w*|end(ing)? (my life|it all)|(want|going|ready) to die|wanna die|better off (dead|without me)|(hurt|harm|cut)(ting|ing)? my ?self|self.?harm|don.?t (want|wanna) (to )?(be (here|alive)|live|exist|wake up)|no reason to live|my last (night|day) alive|(he|she|they|dad|father|mom|mother|boyfriend|girlfriend|husband|wife|partner|someone|somebody) (hits|hit|beats|beat|hurts|abuses|abused|raped|molested) me|(being|was|got) (abused|raped|molested))\b/i

// KOLONE's own answer to a plan, best first, up to five bottles. It is what people get when
// the AI is off or slow. `lean` is 'lighter' or 'bolder' than the bottle `than`.
async function askKolone(text,{lean,than,day,skip}={}){
 if(needsCare.test(text.replace(/[‘’]/g,"'")))return {status:'care',say:'',picks:[]}
 const plan=readPlan(text)
 plannedDay=dayWith(day?.weather||plan.weather,day?.occasion||plan.occasion,day?.at)
 try{
  let list=rotationOptions().filter(x=>x.days!==0&&!skip?.(x.id))
  if(plan.forgotten)list=[...list].sort((a,b)=>(b.days??9999)-(a.days??9999))
  if(lean){const from=heft(map[than]);list=list.filter(x=>x.id!==than&&(lean==='lighter'?heft(map[x.id])<from-.2:heft(map[x.id])>from+.2))}
  return {status:'pick',say:'',picks:list.slice(0,5).map(x=>({id:x.id,why:askReason(x)}))}
 }finally{plannedDay=null} // Home must not keep this plan.
}

// ---------- The conversation ----------
// `turns` is [{who:'you'|'kolone', text, ids}], ending with what they just said. Returns
// {status, say, ids, next, options, sites}. Ids may be bottles they own or scents they
// don't. `next` is one question that would narrow it down, and `options` are answers to tap.
async function answerTalk(turns,signal){
 const text=turns.at(-1).text
 if(needsCare.test(text.replace(/[‘’]/g,"'")))return {status:'care',say:'',ids:[]}
 const found=await useTools(turns)
 if(aiReady()){
  // Two tries at most. The AI may ask for one more look before it answers.
  for(let looked=false;;looked=true){
   const {input,real}=talkFacts(turns,found,looked),{answer,sites=[]}=await askServer('chat',input,signal)
   if(!answer)break
   if(answer.status==='look'&&!looked){
    if(answer.web)found.search=answer.web
    if(answer.find.length){
     found.ask={...found.ask,kind:'buy',want:answer.find,like:false}
     found.buy=await findToBuy(found.ask,[],found.skip).catch(()=>found.buy)
    }
    continue
   }
   return {status:answer.status,say:answer.say,ids:answer.picks.map(id=>real.get(id)).filter(Boolean),next:answer.next,options:answer.options,sites}
  }
 }
 return ownTalk(turns,found)
}
const wantsAnother=/\b(something else|another|different|other one|others|not that|don.?t like (it|that)|what else)\b/i
const ownNamed=text=>state.Shelf.filter(id=>map[id]&&labelKey(map[id][0]).length>3&&(' '+text.toLowerCase()+' ').includes(' '+map[id][0].toLowerCase()))
// Everything they turned down in this conversation. A scent or a note stays out until they
// bring it up again themselves. Nothing is saved, so a new chat starts fresh.
function turnedDown(turns){
 const ids=new Set(),notes=new Set();let last=[],asked='',now=false
 for(const t of turns){
  if(t.who!=='you'){if(t.ids?.length)last=t.ids;asked=t.next||'';continue}
  const m=readMessage(t.text),said=unmarked(t.text),hates=dislikes.test(said)
  // "I hate Taurus Gold" names part of what was shown. That beats guessing the last one.
  const part=last.filter(id=>map[id]&&(map[id][0]+' '+tidyName(map[id][1])).toLowerCase().split(/[^\p{L}\d]+/u).some(w=>w.length>4&&!plainWords.has(w)&&said.split(/[^\p{L}\d]+/u).includes(w)))
  const named=[...new Set([...ownNamed(t.text),...part])]
  now=hates&&named.length>0||refuses(t.text,asked)
  if(now)for(const id of hates&&named.length?named:last)ids.add(id)
  else for(const id of named)ids.delete(id)
  if(!m.gift)for(const w of m.avoid)notes.add(w)
  for(const w of m.want)notes.delete(w)
 }
 return {ids,notes:[...notes],now,asked:new Set(now?[]:ownNamed(turns.at(-1).text))}
}
// Reads the question and runs the tools it needs, before anyone writes an answer.
async function useTools(turns){
 const texts=turns.filter(t=>t.who==='you').map(t=>t.text),text=texts.at(-1),ask=readAsk(texts),no=turnedDown(turns),shown=turns.flatMap(t=>t.ids||[]).filter(id=>map[id]&&!state.Shelf.includes(id))
 ask.avoid=[...new Set([...ask.avoid,...no.notes])].slice(0,6);ask.want=ask.want.filter(w=>!ask.avoid.includes(w))
 // Their calendar fills in what they didn't say. Their own words always win.
 const plan=ask.kind==='buy'?null:planFor(text,ask.occasion)
 if(plan&&!ask.occasion)ask.occasion=plan.kind
 // A plan's own hour decides how warm it will be. "Tonight" alone means about eight.
 if(plan?.at!=null)ask.at=plan.at
 else if(/\b(tonight|tn|this evening)\b/i.test(text))ask.at=1200
 // "Something like that" and "is it worth it" point at a scent from earlier.
 let named=await namedScents(text)
 for(let i=texts.length-2;!named.length&&ask.like&&ask.step&&i>=0;i--)named=await namedScents(texts[i])
 const own=ownNamed(text),close=[...named,...own]
 const skip=[...new Set([...(wantsAnother.test(text)?shown:[]),...no.ids])]
 // Out of the running, unless this message asks for it by name.
 const barred=id=>!no.asked.has(id)&&(no.ids.has(id)||!!map[id]&&ask.avoid.some(w=>hasScent(map[id],w)))
 const tone=readTone(text,{refused:no.now,named:close.length>0})
 // A smell the rules have no word for, like a campsite. The AI can turn it into scents to
 // look for. Without the AI, it's better to say so than to guess.
 const vague=ask.like&&!close.length&&!ask.want.length
 let buy=[]
 if(ask.kind==='buy'&&!ask.one&&!vague&&!['off','small'].includes(tone))buy=await findToBuy(ask,close,skip).catch(()=>{issue('Ask KOLONE search');return []})
 const about=named.length?named:/\b(it|that|this one)\b/i.test(text)?shown.slice(-1):[]
 return {ask,plan,named,own,vague,buy,shown,skip,no,barred,tone,search:ask.web?webWords(text,about.length?about:own):''}
}
// Everything the AI may know. The whole shelf, what they lean toward, what the tools found,
// and the last few turns. Memories, notes, names and what they paid are left out.
function talkFacts(turns,{ask,plan,named,buy,shown,search,barred,tone},looked){
 const real=new Map(),today=localDay(),weather=ask.weather||todayContext().weather,money=/\$|price|cost|cheap|expensive|worth|spend|budget/i.test(turns.at(-1).text)
 const give=(id,letter,extra)=>{const short=letter+([...real.keys()].filter(k=>k[0]===letter).length+1);real.set(short,id);return describe(id,{id:short,...((letter==='i'||money)&&priceOf(id)?{price:priceOf(id)}:{}),...extra})}
 plannedDay=dayWith(weather,ask.occasion,ask.at)
 let bottles
 try{
  const ready=rotationOptions().filter(x=>x.days!==0&&!barred(x.id)),fits=new Set(ready.map(x=>x.id))
  const last=new Map();for(const w of state.wears)if(!last.has(w.id)||last.get(w.id)<w.day)last.set(w.id,w.day)
  const rest=state.Shelf.filter(id=>map[id]&&!fits.has(id))
  bottles=[...ready.map(x=>[x.id,'']),...rest.map(id=>[id,barred(id)?'they said no':last.get(id)===today?'worn today':state.inventory[id]?.left===0?'empty':state['rating'+id]<3?'rated low':excludedByTaste(map[id],state)?'has something they avoid':'not for this season'])].slice(0,24).map(([id,note])=>{
   const days=last.has(id)?daysApart(today,last.get(id)):null,wears=state.wears.filter(w=>w.id===id).length
   return give(id,'b',{...(days===null?{}:{lastWorn:agoWords(days)}),...(wears?{wears}:{}),suits:dayFit(map[id]).reasons.map(v=>v.toLowerCase()),...(note?{note}:{})})
  })
 }finally{plannedDay=null}
 const ideas=[...new Set([...named,...buy,...shown.slice(-3),...(ask.kind==='buy'?[]:[...availablePicks(dailySet),...state.Wishlist])])].filter(id=>map[id]&&!state.Shelf.includes(id)&&!barred(id)).slice(0,8).map(id=>give(id,'i',{...(named.includes(id)?{asked:true}:{}),...(buy.includes(id)?{found:true}:{})}))
 const likes=[...new Set([...state.prefs,...ranking(state.Shelf.filter(id=>map[id]&&(state['rating'+id]||0)>=4).flatMap(id=>map[id][7].slice(0,3))).map(x=>x[0])])].slice(0,6)
 return {real,input:{turns:turns.slice(-9).map(({who,text,next})=>({who,text:next?text+' '+next:text})),now:{day:new Date().toLocaleDateString('en-US',{weekday:'long'}),time:partOfDay(),weather:{Warm:'warm',Cool:'cool',Rain:'rainy'}[weather],plan:planPhrase(plan)},ask:{last:tone,wants:['off','small','unclear'].includes(tone)?'':ask.kind,scents:ask.want,without:ask.avoid,spend:ask.max?'up to '+[,'$60','$130','$230','any amount'][ask.max]:ask.max===0?'any amount':'',occasion:ask.occasion.toLowerCase(),step:ask.step},taste:{likes,avoids:(state.avoid||[]).slice(0,6)},bottles,ideas,...(search?{search}:{}),...(looked?{looked:true}:{})}}
}
// Fragrances they named that aren't on the shelf. A name has to match exactly, and a single
// word also has to be well known, because "Summer" and "Dinner" are perfumes too.
const plainWords=new Set('about after again always another anything because before better between black bottle brand cologne could different dinner dressing evening every father favorite formal fragrance fresh going green lighter maybe morning mother never night office party people perfume really scent school should smell something spring stronger summer sweet there thing think today tonight tomorrow water wear wedding weekend where which white winter woman women would citrus floral woody amber spicy leather vanilla'.split(' '))
async function namedScents(text){
 const found=[]
 let out
 try{({out=[]}=await requestCatalog({mode:'named',q:text,known:[...plainWords],custom:[]}))}catch{return found}
 for(const x of out){
  if(!x?.r||found.length>1)continue
  const id=x.r[8],word=x.r[0].toLowerCase()
  // Coffee and Oud are scents to look for before they are the names of perfumes.
  if(x.size===1&&!x.house&&knownScentWord(word)||state.Shelf.some(own=>map[own]&&labelKey(map[own][0])===labelKey(x.r[0])))continue
  try{const r=await loadRow(id);if(x.size===1&&!x.house&&Number(r[11]||0)<(word.length<5?5000:1500))continue;found.push(id)}catch{} // It just won't know that one.
 }
 return found
}
// Whether its reason already says why it suits the day. If not, the scent itself is the reason.
const dayReason=(id,ask)=>{plannedDay=dayWith(ask.weather,ask.occasion,ask.at);try{return dayFit(map[id]).reasons.length>0}finally{plannedDay=null}}
// The same conversation without the AI. It can choose from the shelf, find something new,
// go lighter or bolder, move on, and ask what would narrow it down.
async function ownTalk(turns,found){
 const {ask,named,own,vague,buy}=found,text=turns.at(-1).text,shown=turns.flatMap(t=>t.ids||[]).filter(id=>state.Shelf.includes(id)),than=shown.at(-1),{barred,tone,no}=found,question=found.plan&&!ask.step?null:nextQuestion(ask)
 const reply=(say,ids=[],next=null)=>({status:'answer',say,ids,next:next?.say||'',options:next?.options||[]})
 // Not everything is a request for a bottle.
 const unsaid=lines=>lines.find(l=>!turns.some(t=>t.who==='kolone'&&t.text===l))||lines[0]
 if(tone==='off')return reply(unsaid(['That’s outside my world. Fragrance is what I know. Ask me what to wear, or for something new to try.','Not something I can help with, I’m afraid. I’m good with bottles.','I’ll leave that one to someone else. Tell me where you’re headed and I’ll choose a scent.']))
 if(tone==='small')return reply(/thank|thx|\bty\b/i.test(text)?'Any time.':'I’m here. Ask me what to wear, or for something new to try.')
 if(tone==='unclear'&&!/\?\s*$|^(why|how|who|what|is|are|does|do|can|could|tell|explain|compare)\b/i.test(text))return reply(unsaid(['I’m not sure what you mean by that.','I didn’t follow that one either. A place or a mood helps.','Still not with you. Try one of these.']),[],{say:'Where are you headed?',options:['Work','A date','Seeing friends','Staying in']})
 // Say what was heard before moving on.
 const fresh=readMessage(text).avoid,neither=listed(fresh).replace(/ and (?=[^,]*$)/,' or '),heard=fresh.length?`No ${neither}, then. `:no.now?'Understood, not that one. ':''
 if(ask.web){
  const id=named[0]||own[0],price=id&&priceOf(id)
  return reply(price?`I can’t check stores right now. A full bottle from ${tidyName(map[id][1])} is usually ${price}.`:'I can’t look that up right now. Try again in a moment.',id?[id]:[])
 }
 if(ask.kind==='buy'){
  // One scent, by name. The question is whether to get it.
  if(named.length&&!ask.like&&!ask.want.length)return reply(ruleVerdict(named[0]).why,[named[0]])
  if(ask.one)return reply('I don’t have that one in my library, so I can’t judge it. Tell me what it smells like and I’ll find something close.')
  if(vague)return reply('I’m not sure which scents that means. Give me a word to go on and I’ll find some.',[],{say:'Which is closest?',options:['Smoky','Woody','Fresh']})
  if(!buy.length)return reply('Nothing I know fits all of that. Try another scent or a higher price.',[],ask.max?{say:'Want to spend a little more?',options:['Any price']}:null)
  const near=!ask.gift&&ask.want.length&&state.Shelf.find(id=>map[id]&&ask.want.every(w=>map[id][7].slice(0,3).includes(w)))
  return reply(`${heard}I’d start with ${map[buy[0]][0]}. ${findReason(buy[0],ask)}${near?` You own ${map[near][0]}, which leans the same way.`:''}`,buy.slice(0,3),question)
 }
 const lean=than&&(/\b(lighter|fresher|softer|quieter|subtle)\b/i.test(text)?'lighter':/\b(bolder|stronger|heavier|louder|warmer)\b/i.test(text)?'bolder':''),next=than&&wantsAnother.test(text)
 if(!lean&&!next&&!ask.kind&&/^(why|how|who|what('s| is| are| does| do| makes)|is|are|does|do|can|could|tell|explain|compare)\b/i.test(text)||/^why\b/i.test(text))return reply(than&&/^why/i.test(text)?askReason({id:than,days:null}):'I can’t get to that one right now. I can still choose something from your shelf, or find you something new.')
 const {status,picks}=await askKolone(text,{lean,than,day:ask,skip:barred}),fits=picks.filter(p=>!(next?shown:[]).includes(p.id))
 // They asked for a scent they own, like "something smoky I have".
 const pick=ask.want.length&&fits.find(p=>ask.want.some(w=>map[p.id][7].slice(0,4).includes(w)||notesOf(map[p.id]).includes(w)))||fits[0]
 if(status==='care')return {status,say:'',ids:[]}
 if(pick)return reply(`${heard}I’d wear ${map[pick.id][0]}${!lean&&!next&&planPhrase(found.plan)?` for ${planPhrase(found.plan).replace(/ (now|today)$/,'')}`:''}. ${dayReason(pick.id,ask)?'':`It’s mostly ${listed(map[pick.id][7].slice(0,2))}. `}${pick.why}`,[pick.id],lean||next?null:question)
 return reply(lean?`Nothing ${lean} on your shelf suits this. I’d stay with ${map[than][0]}.`:next||no.now?'That’s everything on your shelf that suits today.':fresh.length?`Everything on your shelf that suits today has ${neither} in it.`:nothingFits())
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
 const r=map[id],{closest,alike,overlap,valid}=shelfCheck(r),score=fit(r)?.score??null
 const worn=closest?state.wears.filter(w=>w.id===closest).length:0,near=closest?map[closest]:null
 // They have already smelled it, so their own rating beats any score.
 const stars=state['rating'+id]
 if(stars&&stars<=2)return {final:true,verdict:'skip',why:`You gave it ${stars===1?'one star':'two stars'}.`}
 if(excludedByTaste(r,state))return {final:true,verdict:'skip',why:'It has something you asked to avoid.'}
 if(near&&alike>=.65)return {verdict:'skip',near:closest,why:`You own ${near[0]}, which shares ${overlap.length} of its ${valid} listed notes.${worn?` You’ve worn it ${worn===1?'once':worn+' times'}.`:' You haven’t worn it yet.'}`}
 if(stars>=4)return {final:true,verdict:'yes',why:`You gave it ${stars===5?'five':'four'} stars.`}
 if(learning())return {final:true,verdict:'sample',why:`KOLONE is still learning your taste. Rate ${ratingsLeft()} more ${ratingsLeft()===1?'scent':'scents'} for a clearer answer.`}
 if(score!==null&&score<42)return {verdict:'skip',why:'It leans away from the scents you rate highest.'}
 if(score!==null&&score>=68&&alike<.5)return {verdict:'yes',why:near?'It suits your taste, and nothing on your shelf is close to it.':'It suits your taste.'}
 if(near&&alike>=.5)return {verdict:'sample',near:closest,why:`It suits you, but it sits close to ${near[0]}. Try it on skin before you decide.`}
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
 const own=lead.length>1?`Together they lean ${lead[0]} with ${/^[aeiou]/.test(lead[1])?'an':'a'} ${lead[1]} edge.`:`Together they stay ${lead[0]||'close to skin'}.`
 const {answer}=await askServer('layer',{first:describe(first),then:describe(then)},signal)
 return {first,then,why:answer?.why||own}
}
// The photo is redrawn first, which also drops its location, and KOLONE never keeps it.
// Reads one photo. Throws {reason} when it can't, so the screen can say what went wrong.
// Each bottle keeps what the label said, because a wrong match has to be easy to fix.
const labelKey=v=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
// Labels shout. A name added by hand is written like the rest of the shelf.
// Short houses like YSL and numerals like XIII stay as they are.
const calmName=s=>/\p{Ll}/u.test(s)?s:s.toLowerCase().replace(/(^|[\s-])([ldj]['’])?\p{L}/gu,c=>c.toUpperCase()).replace(/[\p{L}]+/gu,w=>/^([^aeiouy]{2,4}|[ivx]{2,4}|ysl|nyc|dkny)$/i.test(w)&&!/^(mr|mrs|st|dr)$/i.test(w)?w.toUpperCase():w)
const scanTrouble=reason=>Object.assign(Error('Scan: '+reason),{reason})
// What a photo said is remembered, so trying again after the catalog failed reads it only once.
const labelsRead=new WeakMap()
async function readBottles(photo,signal,ready=scanViews(photo)){
 const {dark,parts}=await ready
 if(!labelsRead.has(photo)){
  if(navigator.onLine===false)throw scanTrouble('offline')
  if(signal?.aborted)throw scanTrouble('stopped')
  const answers=await Promise.all(parts.map(part=>askServer('scan',part,signal))),missed=answers.find(a=>!a.answer)
  if(missed)throw scanTrouble(navigator.onLine===false?'offline':missed.reason||'down')
  const found=answers.flatMap(a=>a.answer.found)
  if(!found.length)throw scanTrouble(dark?'dark':'empty')
  labelsRead.set(photo,found)
 }
 return matchLabels(labelsRead.get(photo))
}
// Two readings of one bottle: the same words, one cut short, or a letter or two read wrong.
// "Sauvage" and "Sauvage Elixir" are two bottles, unless the shorter one wasn't clear.
function sameLabel(unsure,clear){
 const a=labelKey(unsure.name),b=labelKey(clear.name);if(!a||!b)return true
 if(b.includes(a))return true
 if(Math.abs(a.length-b.length)>2)return false
 let row=Array.from({length:b.length+1},(_,j)=>j)
 for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(row[j]+1,next[j-1]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));row=next}
 return row[b.length]<=Math.max(1,Math.floor(b.length/5))
}
// The catalog's closest bottles for each label, best first. `id` is empty when nothing is
// close. Only a readable label with one clear match counts as sure.
async function matchLabels(labels){
 const {out,error}=await requestCatalog({mode:'labels',seq:0,labels:labels.map(({brand,name})=>({brand,name})),custom:state.custom}).catch(()=>({error:true}))
 if(error||!Array.isArray(out))throw scanTrouble('catalog')
 const seen=new Map(),found=[]
 for(const [i,{same,rows,house}] of out.entries()){
  // With only a house to go on, nothing says which scent it is. Two of those are two bottles.
  const {sure,sample}=labels[i],unnamed=house===true||!labels[i].name&&!same,whole=!unnamed&&!labels[i].name,brand=whole?'':labels[i].brand||(unnamed?labels[i].name:''),name=unnamed?'':labels[i].name||labels[i].brand
  const id=unnamed?'':rows[0]?.[8]||'',key=unnamed?i:id&&same?id:'label '+[brand,name].join(' ').toLowerCase()
  // A sample beside its own full bottle. The bottle is the one to keep.
  if(seen.has(key)){const first=seen.get(key);if(sample!==true)first.sample=false;first.sure||=same&&sure;continue}
  const options=(await Promise.all(rows.map(r=>loadRow(r[8]).then(()=>r[8],()=>null)))).filter(Boolean)
  const x={brand,name,id:unnamed?'':options.includes(id)?id:options[0]||'',sure:same&&sure&&options[0]===id,sample:sample===true,options}
  seen.set(key,x);found.push(x)
 }
 // The same bottle read twice, once clearly and once not, is one bottle.
 return found.filter((x,i)=>!x.id||x.sure||!found.some((y,j)=>j!==i&&y.id===x.id&&(y.sure||j<i)&&sameLabel(x,y)))
}
// Draws the photo twice, large for small print and small for models with a limit. An <img>
// opens everything the phone can show, and turns the photo the right way up.
async function scanViews(photo){
 const url=URL.createObjectURL(photo),image=new Image()
 let source=image
 try{
  image.src=url
  try{await image.decode()}catch{source=await createImageBitmap(photo).catch(()=>{throw scanTrouble('photo')})}
  const w=source.naturalWidth||source.width,h=source.naturalHeight||source.height
  if(!w||!h)throw scanTrouble('photo')
  let lift=0
  const draw=(side,[x,y,sw,sh]=[0,0,w,h])=>{
   const k=Math.min(1,side/Math.max(sw,sh)),c=document.createElement('canvas'),g=c.getContext('2d')
   c.width=Math.max(1,Math.round(sw*k));c.height=Math.max(1,Math.round(sh*k))
   g.imageSmoothingQuality='high';g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(source,x,y,sw,sh,0,0,c.width,c.height)
   if(lift){g.globalCompositeOperation='color-dodge';g.fillStyle=`rgb(${lift},${lift},${lift})`;g.fillRect(0,0,c.width,c.height)}
   return c
  }
  // How light the photo is comes first. A dim one is brightened before it's sent, but only
  // until its lightest parts are nearly white, so no label is washed out.
  const tiny=draw(48),px=tiny.getContext('2d').getImageData(0,0,tiny.width,tiny.height).data,levels=[]
  for(let i=0;i<px.length;i+=4)levels.push(px[i]*.3+px[i+1]*.59+px[i+2]*.11)
  levels.sort((a,b)=>a-b)
  const light=levels.reduce((n,v)=>n+v,0)/levels.length,gain=Math.min(2.5,110/Math.max(1,light),245/Math.max(1,levels[Math.floor(levels.length*.98)]))
  if(gain>1.15)lift=Math.round(255*(1-1/gain))
  const fit=(steps,most,area)=>{for(const [side,quality] of steps){const c=draw(side,area),text=c.toDataURL('image/jpeg',quality);c.width=0;if(text.length<=most)return text}}
  // A panorama of a whole shelf would shrink to a thin strip. It is read in pieces that
  // overlap, so a bottle on the seam is whole in one of them.
  const wide=w>=h,long=Math.max(w,h),short=Math.min(w,h),n=long>1600&&long/short>2.3?Math.min(4,Math.ceil(long/short/1.7)):1,size=n>1?Math.round(long/(n-(n-1)*.2)):long
  const parts=Array.from({length:n},(_,i)=>{
   const at=n>1?Math.round((long-size)*i/(n-1)):0,area=wide?[at,0,size,h]:[0,at,w,size]
   return {photo:fit([[2048,.82],[2048,.7],[1600,.7],[1200,.66]],1350000,area),small:fit([[1400,.72],[1200,.66],[1000,.6],[800,.5],[640,.4],[480,.3]],230000,area)}
  })
  if(parts.some(p=>!p.photo||!p.small))throw scanTrouble('photo')
  return {parts,dark:light<38}
 }finally{URL.revokeObjectURL(url);source.close?.()}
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
 // Whole words, so an update isn't a date, a workout isn't work and the theater isn't heat.
 occasion:[['Formal',/\b(wedding|formal|gala|prom\b|homecoming|church|ceremony|graduation|funeral|interview|(a|my|in|the) suit\b)/],['Evening',/\b(date|dinner|tonight|party|club(?! de nuit)|night|dance|concert|theat(er|re))/],['Work',/\b(work(ing)?\b(?! ?out)|office|school|class(es|room)?\b|meeting|exams?\b|study)/],['Casual',/\b(casual|relax|weekend|brunch|lunch|breakfast|errand|walk|gym|work(ing)? ?out|training|beach|travel|trip|home|coffee|friends|stay(ing)? in|movie)/]],
 weather:[['Rain',/\b(rain|storm|thunder|drizzl)/],['Warm',/\b(hot\b|warm|heat|summer|beach|humid)/],['Cool',/\b(cold|cool|snow|winter|freez|chilly)/]]
}
function readPlan(text){
 const said=String(text).toLowerCase(),find=k=>planWords[k].find(([,rx])=>rx.test(said))?.[0]
 return {occasion:find('occasion'),weather:find('weather')||todayContext().weather,forgotten:/forg[oe]t|haven.?t worn|lately|neglect|in a while|dust/.test(said)}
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
// Ideas for someone who doesn't know what to type. They sit above the text box until the
// first message, and nobody has to use them.
const askIdeas=['What should I wear tonight?','Find me something new','What do I seem to like?','Pick something I forgot about']
// Before the first message their own bottles stand in the middle, with the ideas under them.
const askHello=(hour=new Date().getHours())=>{
 const ids=likelyWears().filter(id=>state.Shelf.includes(id)).slice(0,3),trio=ids.length===3?[ids[1],ids[0],ids[2]]:ids,name=(state.name||'').trim().split(/\s+/)[0].slice(0,20)
 return `<div class="askTrio of${trio.length}" aria-hidden=true>${trio.map(id=>`<div class="tileImage scanShot">${bottleImage(id,map[id]).replace(/\/(768|128)\?/,'/384?')}</div>`).join('')}</div>
 <h3>${hour<5||hour>=18?'Good evening':hour<12?'Good morning':'Good afternoon'}${name?', '+esc(name):''}</h3><p>Ask me anything about scent.</p>
 <div class=askTiles role=group aria-label="Ideas">${askIdeas.map(say=>`<button type=button data-say="${esc(say)}">${esc(say)}</button>`).join('')}</div>`
}
// One conversation counts as one question, with room to talk it over. It stays open for two
// hours if they close it, on this screen only. It is never saved.
const talkLimit=12,talkLife=2*3600000
let talk=null
// A plain chat on the app's own page. Type anything, read the answer, keep going. There is
// no film here on purpose, because asking should be as quick as texting someone.
function openAsk(){
 if(!state.Shelf.length)return go('Add')
 if(talk&&Date.now()-talk.at>talkLife)talk=null
 if(!talk&&!mayUse('ask'))return
 for(const open of document.querySelectorAll('dialog[open]'))open.close()
 const d=document.createElement('dialog'),gone=new AbortController()
 d.className='chat';d.setAttribute('aria-label','Ask KOLONE')
 d.innerHTML=`<div class=row><h2>Ask KOLONE</h2><button type=button data-close>Back</button></div><button type=button class="circle chatNew" data-new hidden aria-label="New chat">${icon('compose',22)}</button>
 <div class=chatThread role=log aria-live=polite></div><div class=chatHello></div>
 <div class=chatIdeas role=group aria-label="Quick replies"></div>
 <form class=chatBar><textarea rows=1 maxlength=240 enterkeyhint=send autocomplete=off aria-label="Message KOLONE" placeholder="Ask anything"></textarea><button aria-label=Send disabled>${icon('up',20)}</button></form>`
 const thread=d.querySelector('.chatThread'),field=d.querySelector('textarea'),sendButton=d.querySelector('.chatBar button'),ideas=d.querySelector('.chatIdeas')
 let busy=false
 const fresh=()=>{sendButton.disabled=busy||!field.value.trim();field.style.height='auto';field.style.height=Math.min(132,field.scrollHeight)+'px'}
 // A scent it means gets a row under the words. Their own can be worn right there.
 const scentLine=id=>{
  const r=map[id],owned=state.Shelf.includes(id),worn=state.wears.some(w=>w.id===id&&w.day===localDay())
  return `<div class=chatScent><button type=button data-see="${id}">${bottleImage(id,r)}<span><strong>${esc(r[0])}</strong><small>${esc(tidyName(r[1]))}</small>${owned||!priceLine(id)?'':`<small>${priceLine(id)}</small>`}</span></button>${owned&&!worn?`<button type=button class=chip data-wear="${id}" aria-label="Wear ${esc(r[0])} today">Wear</button>`:icon('right',18)}</div>`
 }
 const bubble=t=>t.who==='you'?`<p class=chatYou>${esc(t.text)}</p>`:`<div class=chatReply><p>${esc(t.text)}</p>${(t.ids||[]).filter(id=>map[id]).slice(0,3).map(scentLine).join('')}${t.next?`<p class=chatNext>${esc(t.next)}</p>`:''}${(t.sites||[]).length?`<div class=chatFrom>From ${t.sites.map(s=>`<a href="${esc(s.url)}" target=_blank rel="noopener noreferrer">${esc(s.site)}</a>`).join(' and ')}</div>`:''}</div>`
 // Show the newest message. If the answer is taller than the screen, start at its
 // question, so it's read from the top.
 const settle=()=>{const last=[...thread.querySelectorAll('.chatYou')].at(-1);thread.scrollTop=last?Math.min(thread.scrollHeight,last.getBoundingClientRect().top-thread.getBoundingClientRect().top+thread.scrollTop-14):0}
 const show=(waiting='')=>{
  const turns=talk?.turns||[],full=turns.length>=talkLimit*2&&!waiting
  thread.innerHTML=turns.map(bubble).join('')+(waiting?`${bubble({who:'you',text:waiting})}<p class=chatWait role=status aria-label="Thinking">${premiumMark(20)}</p>`:'')+(full?'<button type=button class="chip wide" data-new>Start a new chat</button>':'')
  const started=!!(turns.length||waiting)
  // Quick replies to its question. Typing works either way.
  const quick=started?waiting||full?[]:turns.at(-1)?.options||[]:[]
  ideas.innerHTML=quick.map(say=>`<button type=button class=chip data-say="${esc(say)}">${esc(say)}</button>`).join('');ideas.hidden=!quick.length;ideas.scrollLeft=0
  const hello=d.querySelector('.chatHello');if(!started&&!hello.firstChild){hello.innerHTML=askHello();placeCuts()}
  hello.hidden=started;thread.hidden=!started;d.querySelector('.chatNew').hidden=!turns.length||busy;d.querySelector('.chatBar').hidden=full
  settle();fresh()
 }
 const send=async text=>{
  text=text.replace(/\s+/g,' ').trim()
  if(!text||busy)return
  if(!talk&&!usesLeft('ask'))return openPremium('ask')
  busy=true;field.value='';show(text)
  const turns=[...(talk?.turns||[]),{who:'you',text}]
  let missed=''
  try{
   // Long enough to see it was heard, and no longer.
   const [reply]=await Promise.all([answerTalk(turns,gone.signal),new Promise(r=>setTimeout(r,350))])
   if(!d.isConnected)return
   if(reply.status==='care')return careWords(d,text)
   // The first answer is what counts. Talking it over is part of the same question.
   if(!talk){countUse('ask');talk={turns:[]}}
   talk={turns:[...turns,{who:'kolone',text:reply.say,ids:reply.ids,next:reply.next||'',options:reply.options||[],sites:(reply.sites||[]).filter(s=>/^https:\/\//.test(s.url))}],at:Date.now()}
  }catch{issue('Ask KOLONE');missed=text}
  finally{busy=false}
  if(!d.isConnected)return
  // Their words go back in the box, so nothing has to be typed twice.
  if(missed){if(!field.value)field.value=missed;show();thread.hidden=false;(thread.firstChild?thread:d.querySelector('.chatHello')).insertAdjacentHTML('beforeend','<p class=chatMissed role=status>That didn’t go through. Try again.</p>');thread.scrollTop=thread.scrollHeight}
  else show()
 }
 d.addEventListener('submit',e=>{e.preventDefault();send(field.value)})
 // Pressing Send must not close the keyboard first. The box would move down and the tap
 // would land on nothing.
 d.addEventListener('mousedown',e=>{if(e.target.closest('.chatBar button'))e.preventDefault()})
 field.addEventListener('input',fresh)
 field.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send(field.value)}})
 // On iPhone the keyboard covers the page instead of shrinking it, so lift the box by hand.
 const view=globalThis.visualViewport,lift=()=>{
  const keys=Math.max(0,Math.round(innerHeight-view.height-view.offsetTop))
  d.style.setProperty('--keys',(keys>80?keys:0)+'px');d.style.setProperty('--slid',Math.max(0,Math.round(view.offsetTop))+'px')
  settle()
 }
 if(view){view.addEventListener('resize',lift);view.addEventListener('scroll',lift)}
 d.onclose=()=>{gone.abort();view?.removeEventListener('resize',lift);view?.removeEventListener('scroll',lift);d.remove()}
 d.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if('say' in b.dataset)send(b.dataset.say)
  if('new' in b.dataset&&!busy){
   talk=null
   if(!usesLeft('ask')){d.close();return mayUse('ask')}
   show();field.focus()
  }
  // The advice turns into a wear, with the same moment as any other.
  if('wear' in b.dataset){d.close();logWear(b.dataset.wear)}
  if('see' in b.dataset){d.close();openItem(b.dataset.see)}
 })
 document.body.append(d);present(d,'page');show()
}

const nothingFits=()=>state.Shelf.length&&state.Shelf.every(id=>state.wears.some(w=>w.id===id&&w.day===localDay()))?`You’ve already worn ${state.Shelf.length===1?'your only bottle':'everything you own'} today.`:'Nothing left on your shelf suits today. The ones you rated low or marked empty stay out of the way.'
// Fixed words, never the AI's. Nothing here is counted, saved or sent.
function careWords(d,said){
 d.querySelector('.chatThread').innerHTML=`<p class=chatYou>${esc(said)}</p><div class="chatReply chatCare"><h3>I’m glad you said something.</h3><p>You deserve a real person for this, not an app. In the US you can call or text 988 at any hour, free. If you’re in danger right now, call 911. If there’s someone you trust nearby, tell them too.</p>
 <a class="pill wide" href="tel:988">Call 988</a><a class="chip wide" href="sms:988">Text 988</a><a class="chip wide" href="https://findahelpline.com" target=_blank rel=noreferrer>Outside the US</a></div>`
 // Nothing else on the page. This isn't the moment for perfume.
 for(const el of d.querySelectorAll('.chatHello,.chatIdeas,.chatBar,.chatNew'))el.hidden=true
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
const scanRow=()=>premiumVisible()?`<button type=button class=addWay onclick="openScan()">${quickIcon('scan')}<span><strong>Scan</strong><small>Bottle or sample</small></span></button>`:''
// What went wrong, and what to do. `again` means the photo was fine, so it is kept and one
// tap tries it once more.
const scanWords={
 offline:['You’re offline','Your photo is kept. Try again when you’re connected.',true],
 slow:['That took too long','Your photo is kept. Try it again.',true],
 busy:['Too many scans at once','Your photo is kept. Try again in a minute.',true],
 catalog:['Couldn’t open the catalog','Your photo is kept. Try it again.',true],
 down:['The scan isn’t answering','It’s not your photo. Try again in a moment.',true],
 out:['You’re signed out','Close KOLONE, open it again and sign in.'],
 blocked:['The labels didn’t come through','Your photo is kept. Try it again.',true],
 photo:['That photo won’t open','Take a new one, or choose another.'],
 dark:['Too dark to read','Turn on a light and face the names to you.'],
 empty:['No names found','Move closer, and turn the names to face you.']
}
// Scanning goes straight to the camera. There is no screen of ours before it, and only a
// plain tray after it.
function openScan(){
 if(!mayUse('scan'))return
 if(!globalThis.koloneSession?.ai){
  const d=sheet('The scan isn’t on yet','<p class=muted>You can still add scents by name.</p><button type=button class="pill wide" data-search>Search the catalog</button>')
  d.querySelector('[data-search]').onclick=()=>{d.close();addTo='Shelf';go('Add')}
  return
 }
 // `list` is every bottle read so far, from all their photos.
 let d=null,list=[],waiting=[],job=null,url='',slow,total=0,missed=0,why='',note='',counted=false // More photos of the same shelf are one scan.
 const stop=()=>{job?.abort();job=null;clearTimeout(slow)}
 const drop=()=>{if(url)URL.revokeObjectURL(url);url=''}
 const show=(title,html,kind='')=>{
  if(!d){
   d=sheet(title,'<div class=scanBody></div>');d.addEventListener('close',()=>{stop();drop()})
  }
  d.className=d.className.replace(/ ?scan\w*/g,'')+' scan'+(kind?' scan'+kind:'')
  d.setAttribute('aria-label',title);d.querySelector('.row h2').textContent=title;d.querySelector('.scanBody').innerHTML=html;d.scrollTop=0;placeCuts()
 }
 // The phone's own camera or photo picker. Tapping away from it is fine.
 const pick=camera=>{
  const input=document.createElement('input')
  input.type='file';input.accept='image/*';input.className='scanInput'
  camera?input.setAttribute('capture','environment'):input.multiple=true
  input.onchange=()=>{const files=[...input.files];input.remove();if(!files.length)return;stop();waiting=files.slice(0,12);total=waiting.length;missed=0;why='';note=files.length>12?'Twelve photos at a time. The rest weren’t read.':'';read()}
  // Leaving the camera without a photo is how someone asks for the ones they already have.
  input.oncancel=()=>{input.remove();if(!d)start()}
  document.querySelector('.scanInput')?.remove();(d||document.body).append(input);input.click()
 }
 const start=(title='Scan your bottles',line='',again=false)=>{
  show(title,`${line?`<p class=muted role=status>${line}</p>`:''}<button type=button class="pill wide" data-main>${again?'Try again':'Take a photo'}</button>
  <div class=scanFoot><button type=button class=link data-photos>${again?'New photo':'Choose photos'}</button>${list.length?'<button type=button class=link data-back>Back to your bottles</button>':''}</div>`)
  d.querySelector('[data-main]').onclick=()=>again?read():pick(true)
  d.querySelector('[data-photos]').onclick=()=>pick(false)
  const back=d.querySelector('[data-back]')
  if(back)back.onclick=()=>{waiting=[];review()}
 }
 // Reads each photo in turn, with the next one already on its way. What was read before a
 // photo fails is kept.
 const read=async()=>{
  const mine=job=new AbortController(),all=total,before=list.filter(x=>!x.name&&!x.id),asked=new Map()
  // Photos are opened one at a time, because a few large ones at once can be too much for a phone.
  let opened=Promise.resolve()
  const ask=photo=>{
   if(!asked.has(photo)){
    const views=opened.then(()=>scanViews(photo));opened=views.catch(()=>{})
    asked.set(photo,readBottles(photo,mine.signal,views).then(result=>({result}),e=>{if(!e.reason)issue('Bottle scan');return {trouble:e.reason||'photo'}}))
   }
   return asked.get(photo)
  }
  // The catalog gets ready while the photo is read.
  requestCatalog({mode:'labels',seq:0,labels:[],custom:[]}).catch(()=>{})
  while(waiting.length){
   const n=all-waiting.length+1
   drop();url=URL.createObjectURL(waiting[0])
   show(all>1?`Reading photo ${n} of ${all}`:'Reading labels','<div class=scanPhoto><img alt=""></div><p class="muted scanSlow" role=status hidden>Small print takes a little longer.</p><button type=button class="link wide" data-stop>Cancel</button>','Reading')
   const seen=d.querySelector('.scanPhoto img');seen.onerror=()=>seen.parentElement.remove();seen.src=url
   d.querySelector('[data-stop]').onclick=()=>{stop();waiting=[];drop();list.length?review():d.close()}
   clearTimeout(slow);slow=setTimeout(()=>{const p=d.querySelector('.scanSlow');if(p)p.hidden=false},9000)
   const now=ask(waiting[0]);if(waiting[1])ask(waiting[1])
   const {result,trouble}=await now
   // They closed it, cancelled or picked another photo in the meantime.
   if(job!==mine||!d.isConnected)return
   if(trouble){
    const [title,line,again]=scanWords[trouble]||scanWords.down
    // One bad photo among several doesn't stop the others.
    if(!again&&all>1){waiting.shift();missed++;why=trouble;continue}
    stop();drop();if(!again)waiting.shift()
    return start(title,line,again)
   }
   if(!counted)countUse('scan');counted=true;waiting.shift();join(result,before)
  }
  stop();drop()
  if(!list.length&&why)return start(...scanWords[why])
  review([missed?`Nothing could be read in ${missed} of ${all} photos.`:'',note].filter(Boolean).join(' '))
 }
 const has=id=>!!id&&state.Shelf.includes(id),label=x=>[x.brand,x.name].filter(Boolean).join(' ')||'this bottle'
 // Bottles from a second photo join the ones already found. A clear reading replaces an
 // unsure one. `before` holds the bottles that had only a house before this round of photos,
 // because turning one to face the camera and taking another photo is how it gets its name.
 const join=(found,before=[])=>{
  const unnamed=x=>!x.id&&!x.name,known=x=>{const n=before.findIndex(y=>labelKey(y.brand)===labelKey(x.brand));return n<0?null:before.splice(n,1)[0]}
  for(const x of found){
   if(unnamed(x)){if(!known(x))list.push({...x});continue}
   // An unsure label whose best guess is already here may still be another bottle.
   const twin=list.find(y=>x.id?y.id===x.id&&(x.sure?y.sure||sameLabel(y,x):sameLabel(x,y)):!unnamed(y)&&!y.id&&label(y).toLowerCase()===label(x).toLowerCase())
   if(twin){if(x.sure&&!twin.sure)Object.assign(twin,x);else if(x.sure&&!x.sample)twin.sample=false;continue}
   const turned=x.sure?known(x):null
   if(turned&&list.includes(turned))list[list.indexOf(turned)]={...x}
   else list.push({...x})
  }
 }
 // A bottle they have as a sample can still come home. A sample of something they have can't.
 const have=x=>has(x.id)||x.sample&&!!x.id&&state.Samples.includes(x.id)
 // Certain and not owned yet. The button adds exactly these.
 const wanted=()=>list.filter(x=>x.sure&&!have(x))
 const tally=set=>{const s=set.filter(x=>x.sample).length,b=set.length-s,say=(n,w)=>n?`${n} ${w}${n===1?'':'s'}`:'';return [say(b,'bottle'),say(s,'sample')].filter(Boolean).join(' and ')}
 const plus='<svg width=20 height=20 viewBox="0 0 24 24" fill=none stroke=currentColor stroke-width=1.7 stroke-linecap=round><path d="M12 5v14M5 12h14"/></svg>'
 // The bottle on its own, cut out of its photo. 384 because a 128 photo is too small to cut well.
 const small=id=>`<div class="tileImage scanShot">${bottleImage(id,map[id]).replace(/\/(768|128)\?/,'/384?')}</div>`
 const chevron=icon('right',18),cross='<svg width=18 height=18 viewBox="0 0 24 24" fill=none stroke=currentColor stroke-width=1.7 stroke-linecap=round aria-hidden=true><path d="M6 6l12 12M18 6 6 18"/></svg>'
 const row=(x,i)=>{
  const r=map[x.id],name=r&&x.sure?r[0]:calmName(x.name||x.brand),house=r&&x.sure?tidyName(r[1]):calmName(x.name?x.brand:'')
  return `<div class=scanRow><button type=button class=scanPick data-fix=${i}>${r?small(x.id):`<span class=scanBlank aria-hidden=true>${plus}</span>`}<span><strong>${esc(name)}</strong><small>${x.sure?esc(house)||'Added by name':r?'Tap to check':'Tap to find it'}</small></span>${x.sure?'':chevron}</button>${x.sure?`<button type=button class=scanKind data-kind=${i} aria-label="${esc(name)} is a ${x.sample?'sample':'full bottle'}. Change">${x.sample?'Sample':'Bottle'}</button><button type=button class=scanDrop data-drop=${i} aria-label="Remove ${esc(name)}">${cross}</button>`:''}</div>`
 }
 // One list of what will be added. Labels that need an answer wait below it, and bottles
 // they already own are only named.
 const review=(said='')=>{
  if(!list.length)return start()
  const all=list.map((x,i)=>[x,i]),ready=all.filter(([x])=>x.sure&&!have(x)),ask=all.filter(([x])=>!x.sure),owned=all.filter(([x])=>x.sure&&have(x)),n=ready.length
  const rows=set=>`<div class=scanList>${set.map(x=>row(...x)).join('')}</div>`
  show(!n&&!ask.length?'You have all of these':`Found ${tally(list)}`,`${said?`<p class=muted role=status>${esc(said)}</p>`:''}${n?rows(ready):''}
  ${ask.length?`<h3 class=scanAsk>${ask.length===1?'Not sure about this one':`Not sure about these ${ask.length}`}</h3>${rows(ask)}`:''}
  ${owned.length?`<p class="muted scanOwned">You already have ${owned.map(([x])=>esc(map[x.id][0])).join(', ')}</p>`:''}
  <div class=scanBar>${n?`<button type=button class="pill wide" data-add>Add ${tally(ready.map(([x])=>x))}</button>`:''}<div class=scanFoot>${n||owned.length?`<button type=button class=link data-try>${n?'Just trying them':'Put them on the map'}</button>`:''}<button type=button class=link data-more>Add another photo</button></div></div>`,'Has')
  for(const b of d.querySelectorAll('[data-fix]'))b.onclick=()=>choose(Number(b.dataset.fix))
  // The photo can fool it, so one tap turns a bottle into a sample and back.
  for(const b of d.querySelectorAll('[data-kind]'))b.onclick=()=>{const at=d.scrollTop,i=Number(b.dataset.kind);list[i].sample=!list[i].sample;review();d.scrollTop=at;d.querySelector(`[data-kind="${i}"]`)?.focus({preventScroll:true})}
  for(const b of d.querySelectorAll('[data-drop]'))b.onclick=()=>{const at=d.scrollTop;list.splice(Number(b.dataset.drop),1);review();d.scrollTop=at}
  d.querySelector('[data-more]').onclick=()=>pick(false)
  const add=d.querySelector('[data-add]');if(add)add.onclick=()=>finish()
  const trying=d.querySelector('[data-try]');if(trying)trying.onclick=()=>finish(true)
 }
 // The right bottle for one label. The closest ones are there at once, and typing searches
 // the whole catalog without leaving the scan.
 const choose=i=>{
  const x=list[i],at=d.scrollTop
  show('Which one is it?',`<p class=muted>${x.name?`The label says ${esc(label(x))}.`:`Only the brand could be read, ${esc(label(x))}.`}</p><input type=search class=logSearch placeholder="Search the catalog" aria-label="Search the catalog" autocomplete=off enterkeyhint=search>
  <div class="scanList scanOptions" role=group aria-label="Matching bottles" aria-live=polite></div>
  <div class="scanBar scanFoot"><button type=button class=link data-back>Back</button><button type=button class=link data-none>Leave it out</button></div>`,'Has')
  const box=d.querySelector('.scanOptions'),field=d.querySelector('.scanBody input')
  const done=()=>{review();d.scrollTop=at}
  const offer=(ids,typed='')=>{
   const name=typed||calmName(x.name)
   box.innerHTML=ids.map(id=>`<button type=button class=scanRow data-id="${id}" ${id===x.id?'aria-current=true':''}>${small(id)}<span><strong>${esc(map[id][0])}</strong><small>${esc(tidyName(map[id][1]))}${[{men:'for men',women:'for women'}[map[id][9]],map[id][2]].filter(Boolean).map(v=>' · '+esc(v)).join('')}</small></span></button>`).join('')
    +(name?`<button type=button class=scanRow data-own><span class=scanBlank aria-hidden=true>${plus}</span><span><strong>${esc(name)}</strong><small>None of these. Add by name</small></span></button>`:'')
   placeCuts()
   for(const b of box.querySelectorAll('[data-id]'))b.onclick=()=>{
    const id=b.dataset.id,twin=list.some((y,j)=>j!==i&&y.id===id&&y.sure)
    if(twin)list.splice(i,1)
    else Object.assign(x,{id,sure:true})
    done()
   }
   const own=box.querySelector('[data-own]')
   if(own)own.onclick=()=>{Object.assign(x,{id:'',name,sure:true});done()}
  }
  // What the same photo already found isn't the one still missing.
  const close=x.name?x.options:x.options.filter(id=>!list.some(y=>y.id===id))
  offer(close)
  let turn=0,timer
  field.oninput=()=>{
   clearTimeout(timer);const mine=++turn,q=field.value.trim()
   if(q.length<2)return offer(close)
   timer=setTimeout(async()=>{
    const [hit,like]=await Promise.all([requestCatalog({mode:'search',q,start:0,seq:0,custom:state.custom}),requestCatalog({mode:'labels',seq:0,labels:[{brand:'',name:q},{brand:x.brand,name:q}],custom:state.custom})]).catch(()=>[])
    // Exact words first. Then what sounds like it, so a typo still finds the bottle.
    const ids=[...new Set([...(hit?.out||[]),...(like?.out||[]).flatMap(l=>l.rows)].map(r=>r[8]))].slice(0,12)
    const ready=(await Promise.all(ids.map(id=>loadRow(id).then(()=>id,()=>null)))).filter(Boolean)
    if(mine===turn&&field.isConnected)offer(ready,q)
   },180)
  }
  field.onkeydown=e=>{if(e.key==='Enter')field.blur()}
  d.querySelector('[data-back]').onclick=done
  d.querySelector('[data-none]').onclick=()=>{list.splice(i,1);list.length?done():d.close()}
 }
 // `trying` keeps them as samples and goes on to where each one is sprayed.
 let added=false // A second tap while the tray closes must not add them again.
 const finish=trying=>{
  if(added)return
  const mapped=trying===true?list.filter(x=>x.sure&&has(x.id)).map(x=>x.id):[]
  const chosen=wanted();if(!chosen.length&&!mapped.length)return
  added=true
  const ids=chosen.map((x,n)=>{
   if(x.id)return x.id
   // Not in the catalog. It gets a name and a house now, and notes whenever they like.
   const r=[calmName(x.name||x.brand).slice(0,140),calmName(x.name?x.brand:'').slice(0,140)||'Unknown house','','','','','',[],String(Date.now()+n),'']
   register(r);state.custom.unshift(r);return r[8]
  })
  d.close()
  if(trying===true){trySample(ids);save('');return openScentMap([...ids,...mapped])}
  const samples=ids.filter((id,n)=>chosen[n].sample),bottles=ids.filter(id=>!samples.includes(id))
  state.Shelf.unshift(...bottles);for(const k of ['Samples','Wishlist'])state[k]=state[k].filter(id=>!bottles.includes(id))
  trySample(samples)
  for(const id of bottles)if(state.trials?.[id])state.trials[id].stage='Purchased'
  invalidatePicks();save('Added '+tally(chosen));go(bottles.length?'Shelf':'Samples')
 }
 pick(true)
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
