// The Premium tools: Ask KOLONE, "Should I buy this?", layering, the bottle scan and
// the monthly letter.
//
// They work today on KOLONE's own rules, with no AI. When the AI is added, it replaces
// the inside of the five functions under "The AI goes here" and nothing else. The rules
// stay as the shortlist it must choose from, and as the backup when it is down.
// None of these functions may ever see store or commission data.

// ---------- The AI goes here ----------
// Every reason below is read from the diary, ratings or listed notes. Nothing is guessed.

// A plan in their own words becomes up to five bottles from their shelf, best first.
// `lean` is 'lighter' or 'bolder' than the bottle `than`, when they ask for a change.
async function askKolone(text,{lean,than}={}){
 const plan=readPlan(text)
 plannedDay={weather:plan.weather,occasion:plan.occasion}
 try{
  let list=rotationOptions().filter(x=>x.days!==0)
  if(plan.forgotten)list=[...list].sort((a,b)=>(b.days??9999)-(a.days??9999))
  if(lean){const from=heft(map[than]);list=list.filter(x=>x.id!==than&&(lean==='lighter'?heft(map[x.id])<from-.2:heft(map[x.id])>from+.2))}
  return list.slice(0,5).map(x=>({id:x.id,why:askReason(x)}))
 }finally{plannedDay=null} // Home must not keep this plan.
}
// Yes, Sample it first or Skip it, with the one reason that decided it.
async function buyVerdict(id){
 const r=map[id],{closest,overlap,valid}=shelfCheck(r),same=overlapPercent(r)||0,score=fit(r)?.score??null
 const worn=closest?state.wears.filter(w=>w.id===closest).length:0,near=closest?map[closest]:null
 // They have already smelled it, so their own rating beats any score.
 const stars=state['rating'+id]
 if(stars&&stars<=2)return {verdict:'skip',why:`You gave it ${stars===1?'one star':'two stars'}.`}
 if(excludedByTaste(r,state))return {verdict:'skip',why:'It has something you asked to avoid.'}
 if(near&&same>=50)return {verdict:'skip',near:closest,why:`You own ${near[0]}, which shares ${overlap.length} of its ${valid} listed notes.${worn?` You’ve worn it ${worn===1?'once':worn+' times'}.`:' You haven’t worn it yet.'}`}
 if(stars>=4)return {verdict:'yes',why:`You gave it ${stars===5?'five':'four'} stars.`}
 if(learning())return {verdict:'sample',why:`KOLONE is still learning your taste. Rate ${ratingsLeft()} more ${ratingsLeft()===1?'scent':'scents'} for a clearer answer.`}
 if(score!==null&&score<42)return {verdict:'skip',why:'It leans away from the scents you rate highest.'}
 if(score!==null&&score>=68&&same<35)return {verdict:'yes',why:near?'It suits your taste, and nothing on your shelf is close to it.':'It suits your taste.'}
 if(near&&same>=35)return {verdict:'sample',near:closest,why:`It suits you, but it sits close to ${near[0]}. Try it on skin before you decide.`}
 return {verdict:'sample',why:'It’s near your taste, but not a sure thing. Try it on skin first.'}
}
// The best partner on the shelf. The heavier scent goes on first, so it doesn't bury
// the lighter one.
const heavyAccords=/amber|vanilla|woody|leather|\boud\b|tobacco|warm spicy|balsamic|smoky|sweet|patchouli|musky/
const heft=r=>r[7].reduce((n,a,i)=>n+(heavyAccords.test(a)?1/(1+i*.4):0),0)
async function layerPair(id){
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
 return {first,then,leans:lead}
}
// A photo becomes a list of {id, sure}. Reading a photo needs the AI, so for now this
// returns examples, and the screen says so and adds nothing.
async function readBottles(photo){
 await new Promise(done=>setTimeout(done,900))
 return {example:true,found:featured.slice(0,3).map((id,i)=>({id,sure:i<2}))}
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
 const last=new Map();for(const w of state.wears)if(!last.has(w.id)||last.get(w.id)<w.day)last.set(w.id,w.day)
 const forgotten=state.Shelf.filter(id=>map[id]&&!wears.some(w=>w.id===id)&&(state['rating'+id]||3)>=3&&state.inventory[id]?.left!==0).sort((a,b)=>(last.get(a)||'').localeCompare(last.get(b)||''))[0]
 if(forgotten)lines.push(`${name(forgotten)} waited all month. Give it an evening soon.`)
 return {key,month,lines,lead,forgotten}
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
 d.insertAdjacentHTML('beforeend',`<button type=button class=roomClose data-close aria-label=Close><svg width=22 height=22 viewBox="0 0 24 24" fill=none stroke=currentColor stroke-width=1.4 stroke-linecap=round aria-hidden=true><path d="M5 5L19 19M19 5L5 19"/></svg></button>`)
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
 const ask=async(text,surprise=false)=>{
  text=text.replace(/\s+/g,' ').trim()
  if(!text&&!surprise||busy)return
  if(!usesLeft('ask'))return openPremium('ask')
  // The lights go down while it thinks. The pause is short, and there on purpose.
  busy=true;document.activeElement?.blur?.();d.words(`<p class=askEcho role=status>${surprise?'Surprise me':esc(text)}</p>`);d.classList.add('thinking')
  try{
   const [found]=await Promise.all([askKolone(surprise?'something I forgot':text),new Promise(r=>setTimeout(r,still?0:1300))])
   if(!d.isConnected)return
   if(!found.length)d.words(question('','You’ve worn everything that fits today. What else?'))
   else{picks=found;at=0;plan=surprise?'':text.replace(/^for /i,'').replace(/[.?!]+$/,'');countUse('ask');show()} // Counted only when it worked.
  }catch{d.words(question(text,'That didn’t work. Try once more for'));issue('Ask KOLONE')}
  finally{busy=false;d.classList.remove('thinking')}
 }
 // A change of mind is part of the same question, so it isn't counted.
 const lean=async way=>{
  if(busy)return
  busy=true
  try{
   const found=await askKolone(plan||'something I forgot',{lean:way,than:picks[at].id})
   if(!d.isConnected)return
   if(found.length){picks=found;at=0;show()}
   else{const line=d.querySelector('[data-why]');line.textContent=`Nothing ${way} on your shelf suits this. I’d stay with ${map[picks[at].id][0]}.`;d.querySelector(`[data-lean=${way}]`)?.remove()}
  }catch{issue('Ask KOLONE')}
  finally{busy=false}
 }
 d.addEventListener('submit',e=>{e.preventDefault();ask(e.target.plan.value)})
 d.addEventListener('input',e=>{const t=e.target;t.style.height='auto';t.style.height=t.scrollHeight+'px';d.classList.toggle('typed',!!t.value.trim())})
 d.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.name==='plan'){e.preventDefault();ask(e.target.value)}})
 d.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if('say' in b.dataset)ask(b.dataset.say,!b.dataset.say)
  if('lean' in b.dataset)lean(b.dataset.lean)
  if('next' in b.dataset){at=(at+1)%picks.length;show()}
  if('again' in b.dataset){d.classList.remove('typed');d.classList.add('asking');d.words(question());haunt();d.light(row,1.4)}
  // The advice turns into a wear, with the same moment as any other.
  if('wear' in b.dataset){d.close();logWear(picks[at].id)}
 })
}

// ---------- On a scent page ----------
// One row. A scent they own can be layered. One they don't can be judged.
function advisorRow(r){
 if(!premiumVisible())return ''
 if(!state.Shelf.includes(r[8]))return `<button type=button class=premiumDoor onclick="openVerdict()"><span>Should I buy this?</span>${premiumMark(17)}</button>`
 return state.Shelf.length>1?`<button type=button class=premiumDoor onclick="openLayer()"><span>Layer it with</span>${premiumMark(17)}</button>`:''
}
const verdictWords={yes:['Yes.','Add to wishlist'],sample:['Sample it first.','Where to find one'],skip:['Skip it.','See the one you own']}
async function openVerdict(id=detail){
 if(!mayUse('buy',id))return
 let v
 try{v=await buyVerdict(id)}catch{return issue('Buying advice'),message('That didn’t work. Try again.')}
 countUse('buy',id)
 const r=map[id],[title,action]=verdictWords[v.verdict],wished=state.Wishlist.includes(id)
 const show=v.verdict==='skip'?!!v.near:v.verdict==='yes'?!wished:true
 // Next to the one they own, when that is the reason.
 const d=premiumRoom('Should I buy this?',`<h2>${title}</h2><p class=roomLine>${esc(v.why)}</p>${show?`<button type=button class=roomMain data-act>${action}</button>`:''}<div class="roomFoot one"><button type=button data-close>Close</button></div>`,v.near?[id,v.near]:[id])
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
 let pair
 try{pair=await layerPair(id)}catch{return issue('Layering'),message('That didn’t work. Try again.')}
 if(!pair)return message('Nothing on your shelf pairs well with this one yet.')
 countUse('layer',id)
 const lean=pair.leans.length>1?`Together they lean ${pair.leans[0]} with a ${pair.leans[1]} edge.`:`Together they stay ${pair.leans[0]||'close to skin'}.`
 const d=premiumRoom('Layer it',`<h2 class=long>${esc(map[pair.first][0])}, then ${esc(map[pair.then][0])}.</h2><p class=roomLine>${esc(lean)} Start with one spray of each.</p><button type=button class=roomMain data-wear>Wear both today</button><div class="roomFoot one"><button type=button data-close>Close</button></div>`,[pair.first,pair.then])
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
 const d=sheet('Scan your bottles',`<div class=scanBody><div class=scanFrame aria-hidden=true>${icon('Shelf',64)}</div><p>Fit your bottles in one photo, with the names facing you.</p><label class="pill wide">Take a photo<input type=file accept="image/*" capture=environment></label><label class="chip wide">Choose a photo<input type=file accept="image/*"></label></div>`)
 d.classList.add('premiumSheet','lounge','scan')
 const body=d.querySelector('.scanBody');let url=''
 d.addEventListener('close',()=>{if(url)URL.revokeObjectURL(url)})
 body.onchange=async e=>{
  const photo=e.target.files?.[0]
  if(!photo)return
  url=URL.createObjectURL(photo)
  body.innerHTML='<div class="scanFrame reading"><img alt=""><i></i></div><p role=status>Reading the labels</p>'
  body.querySelector('img').src=url
  let result
  try{result=await readBottles(photo)}catch{result=null;issue('Bottle scan')}
  if(!d.isConnected)return
  if(!result?.found.length){body.innerHTML='<p>No labels were clear enough to read. Try again in better light.</p>';return}
  countUse('scan');review(result)
 }
 const review=({found,example})=>{
  // Unsure matches start unticked, so nothing wrong lands on the shelf by itself.
  body.innerHTML=`${example?'<p>These are examples. Reading your photo comes with the AI.</p>':''}<div class=scanList>${found.map(x=>`<label>${bottleImage(x.id,map[x.id])}<span><strong>${esc(map[x.id][0])}</strong><small>${x.sure?esc(map[x.id][1]):'Not sure about this one'}</small></span><input type=checkbox value="${x.id}" ${x.sure?'checked':''}></label>`).join('')}</div><button type=button class="pill wide" data-add></button>`
  const add=body.querySelector('[data-add]'),chosen=()=>[...body.querySelectorAll('input:checked')].map(i=>i.value)
  const count=()=>{const n=chosen().length;add.disabled=!n;add.textContent=n?`Add ${n} to shelf`:'Choose your bottles'}
  body.onchange=count;count()
  add.onclick=()=>{
   const fresh=chosen().filter(id=>!state.Shelf.includes(id))
   d.close()
   if(example)return message('Preview only. Nothing was added.')
   state.Shelf.unshift(...fresh);for(const k of ['Samples','Wishlist'])state[k]=state[k].filter(id=>!fresh.includes(id))
   invalidatePicks();save(fresh.length?`${fresh.length} added to your shelf`:'Already on your shelf');go('Shelf')
  }
 }
}

// ---------- The monthly letter ----------
// Everyone sees how their own letter starts. Members can open it.
function letterCard(){
 const l=premiumVisible()&&monthLetter()
 if(!l)return ''
 return `<button type=button class="letterCard ${isPremium()?'':'sealed'}" onclick="openLetter()"><small>Your ${l.month} letter</small><p>${esc(l.lines.slice(0,2).join(' '))}</p><span>${isPremium()?'Read':'Read the rest'} ${icon('right',17)}</span></button>`
}
function openLetter(){
 if(!isPremium())return openPremium('letter')
 const l=monthLetter()
 if(!l)return
 const d=premiumRoom(l.month,`<h2>${l.month}</h2>${l.lines.map(x=>`<p class=letterLine>${esc(x)}</p>`).join('')}${l.forgotten?`<button type=button class=roomMain data-open>See ${esc(map[l.forgotten][0])}</button>`:''}<div class="roomFoot one"><button type=button data-close>Close</button></div>`,[l.lead])
 d.classList.add('letter')
 const open=d.querySelector('[data-open]')
 if(open)open.onclick=()=>{d.close();openItem(l.forgotten)}
}
