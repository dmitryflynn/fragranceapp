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
async function askKolone(text){
 const plan=readPlan(text)
 plannedDay={weather:plan.weather,occasion:plan.occasion}
 try{
  let list=rotationOptions().filter(x=>x.days!==0)
  if(plan.forgotten)list=[...list].sort((a,b)=>(b.days??9999)-(a.days??9999))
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
async function layerPair(id){
 const r=map[id],weight=x=>x[7].reduce((n,a,i)=>n+(heavyAccords.test(a)?1/(1+i*.4):0),0)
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
const askStarters=(now=new Date())=>[[0,6].includes(now.getDay())?'A relaxed day out':'A long day at work','Dinner tonight','Something I forgot I own']
// One quiet row under What to wear.
const askRow=()=>premiumVisible()&&state.Shelf.length?`<button type=button class="toolRow premiumDoor" onclick="openAsk()">${icon('Ask',23)}<span>Ask KOLONE</span>${icon('right',18)}</button>`:''
function openAsk(){
 if(!state.Shelf.length)return go('Add')
 if(!mayUse('ask'))return
 // It opens on the empty surface. The bottle arrives with the answer.
 const question=(text='',note='')=>`<h2>What’s the plan?</h2>${note?`<p class=roomLine>${note}</p>`:''}<form class=askForm><input name=plan maxlength=160 enterkeyhint=go autocomplete=off aria-label="Your plan" placeholder="A wedding on Saturday" value="${esc(text)}"><button aria-label=Ask>${icon('right',20)}</button></form>
 <div class=askStarters>${askStarters().map(s=>`<button type=button data-say>${esc(s)}</button>`).join('')}</div><div class="roomFoot one"><button type=button data-close>Close</button></div>`
 const d=premiumRoom('Ask KOLONE',question())
 let picks=[],at=0,busy=false
 const show=()=>{
  const {id,why}=picks[at],r=map[id]
  d.words(`<h2 class="${r[0].length>18?'long':''}">${esc(r[0])}</h2><p class=roomBrand>${esc(r[1])}</p><p class=roomLine>${esc(why)}</p>
  <button type=button class=roomMain data-wear>Wear it</button><div class=roomFoot>${picks.length>1?'<button type=button data-next>Something else</button>':'<button type=button data-again>Ask again</button>'}<button type=button data-close>Close</button></div>`)
  d.light([id])
 }
 const ask=async text=>{
  text=text.trim()
  if(!text||busy)return
  if(!usesLeft('ask'))return openPremium('ask')
  busy=true;d.classList.add('thinking');document.activeElement?.blur?.()
  try{
   picks=await askKolone(text);at=0
   if(!d.isConnected)return
   if(!picks.length)d.words(question('','You’ve worn everything that fits today.'))
   else{countUse('ask');show()} // Counted only when it worked.
  }catch{d.words(question(text,'That didn’t work. Your question wasn’t used.'));issue('Ask KOLONE')}
  finally{busy=false;d.classList.remove('thinking')}
 }
 d.addEventListener('submit',e=>{e.preventDefault();ask(e.target.plan.value)})
 d.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if('say' in b.dataset)ask(b.textContent)
  if('next' in b.dataset){at=(at+1)%picks.length;show()}
  if('again' in b.dataset){d.words(question());d.light([])}
  // The advice turns into a wear, with the same moment as any other.
  if('wear' in b.dataset){d.close();logWear(picks[at].id)}
 })
}

// ---------- On a scent page ----------
// One row. A scent they own can be layered. One they don't can be judged.
function advisorRow(r){
 if(!premiumVisible())return ''
 if(!state.Shelf.includes(r[8]))return `<button type=button class="toolRow premiumDoor" onclick="openVerdict()">${icon('Verdict',23)}<span>Should I buy this?</span>${icon('right',18)}</button>`
 return state.Shelf.length>1?`<button type=button class="toolRow premiumDoor" onclick="openLayer()">${icon('Layer',23)}<span>Layer it with</span>${icon('right',18)}</button>`:''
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
const scanRow=()=>premiumVisible()?`<button type=button class="toolRow premiumDoor" onclick="openScan()">${icon('Scan',23)}<span>Scan your bottles</span>${icon('right',18)}</button>`:''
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
