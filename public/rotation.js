
let storeSort='Recent',storeQuery='',rotationIndex=0
// Whole amounts drop the cents.
const dollarForms=[0,2].map(n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:n}))
const dollars=n=>dollarForms[Math.round(n*100)%100?1:0].format(n)
// Reminders ask "what if it is cool tomorrow?" by setting this for one call.
let plannedDay=null
// Sum of nightly answers per scent, newest first in weight. An answer given in the
// same kind of weather, or for the same kind of plan, says more about a day like this one.
// "Not today" in the heat says little about a cold day.
const otherWeather={Warm:'Cool',Cool:'Warm'}
function wearMoods(weather='',occasion=''){
 const out=new Map(),today=Date.parse(localDay())
 for(const w of state.wears||[]){
  if(!w.feel)continue
  const age=Math.max(0,(today-Date.parse(w.day))/86400000)
  out.set(w.id,(out.get(w.id)||0)+w.feel*Math.pow(.5,age/120)*(weather&&w.weather===weather?1.6:weather&&w.weather===otherWeather[weather]?.5:1)*(occasion&&w.occasion===occasion?1.4:1))
 }
 return out
}
// Which bottle led What to Wear on each of the last days, on this phone only. Without it a
// favorite that nobody logs would lead every single day.
const wearLeads=()=>{try{return JSON.parse(local.get('wearLeads'))||{}}catch{return {}}}
function keepLead(id){
 const all=wearLeads(),day=localDay()
 if(all[day]===id)return
 all[day]=id
 local.put('wearLeads',JSON.stringify(Object.fromEntries(Object.entries(all).sort().slice(-14))))
}
// What a bottle without stars is likely worth, from the ones that have them: -1 to 1 star.
// It says nothing until there are a few ratings to go by. Reading the whole collection is
// slow, so the answers are kept until a rating or a preference changes.
let starsKept={key:''}
function likelyStars(){
 if(typeof tasteProfile!=='function'||!state.Shelf.some(id=>map[id]&&!state['rating'+id]))return ()=>0
 const key=JSON.stringify([ratedIds().filter(id=>map[id]).map(id=>id+':'+state['rating'+id]),state.prefs,state.avoid,state.lovedNotes,state.avoidedNotes,currentSeason()])
 if(starsKept.key!==key){
  const taste=tasteProfile()
  starsKept={key,profile:taste.direct<3?null:makeProfile(taste),known:new Map()}
 }
 const {profile,known}=starsKept
 return id=>{
  if(!profile)return 0
  if(!known.has(id))known.set(id,Math.max(-1,Math.min(1,((evaluateFit(shelfVector(id),profile,false,stageNotes(map[id]))?.value??50)-50)/25)))
  return known.get(id)
 }
}
const shelfVectors=new WeakMap()
function shelfVector(id){
 const r=map[id]
 if(!shelfVectors.has(r))shelfVectors.set(r,scentVector(r[7],notesOf(r)))
 return shelfVectors.get(r)
}
// Points off for being close to what they wore in the last few days, so a shelf with four
// vanillas doesn't mean vanilla four days running. The bottle itself is handled by its own date.
function sameAgain(last,today){
 const worn=[...last].map(([id,day])=>[id,Math.max(1,Math.round((Date.parse(today)-Date.parse(day))/86400000))]).filter(([id,days])=>map[id]&&days<=3&&last.get(id)<today)
 return id=>worn.reduce((most,[other,days])=>other===id?most:Math.max(most,20*Math.max(0,scentSimilarity(shelfVector(id),shelfVector(other))-.3)*Math.pow(.6,days-1)),0)
}
// The morning reminder rotates its own list, so it asks for the plain order (`fresh` off).
function rotationOptions(today=localDay(),fresh=true){
 const intensity=typeof projectionTaste==='function'?projectionTaste():new Map()
 const vote=id=>state.feedback?.[id]?.seasons?.[currentSeason()]
 const last=new Map()
 for(const x of state.wears)if(!last.has(x.id)||last.get(x.id)<x.day)last.set(x.id,x.day)
 const now=plannedDay||todayContext(),moods=wearMoods(now.weather,now.occasion),guess=likelyStars(),again=sameAgain(last,today)
 const leads=fresh?Object.entries(wearLeads()).filter(([day])=>day<today).sort():[]
 const led=id=>leads.reduce((n,[day,x])=>x===id?n+26*Math.pow(.6,(Date.parse(today)-Date.parse(day))/86400000-1):n,0)
 const list=state.Shelf.filter(id=>map[id]&&!excludedByTaste(map[id],state)&&state.inventory[id]?.left!==0&&vote(id)!==-1&&(vote(id)===1||(state['rating'+id]||3)>=3))
 .map(id=>{
 const date=last.get(id),apart=date?Math.round((Date.parse(today)-Date.parse(date))/86400000):null
 // Flying west can make the last wear tomorrow's. It was less than a day ago.
 const days=apart<0?1:apart
 const match=map[id][7].filter(v=>state.prefs.includes(v))
 const ctx=typeof contextBonus==="function"?contextBonus(map[id],intensity):{boost:0,explanation:""}
 const reason=days===0?'Worn today':days===null?'Not worn yet':days===1?'Worn yesterday':`Last worn ${days} days ago`
 return {id,reason:[...new Set([...(ctx.explanation?ctx.explanation.split(' · '):[]),reason,...match])].slice(0,2).join(' · '),days,points:ctx.boost+Math.max(-12,Math.min(8,4*(moods.get(id)||0)))+(days===null?10:10*(1-Math.exp(-days/10)))+Math.min(2,match.length)*2+4*(state['rating'+id]?state['rating'+id]-3:guess(id))-again(id)-led(id)}
 }).sort((a,b)=>Number(a.days===0)-Number(b.days===0)||b.points-a.points)
 // Never the same one twice in a row, unless nothing else comes close to suiting the day.
 const [one,two]=list
 if(two&&two.days!==0&&one.id===leads.at(-1)?.[1]&&one.points-two.points<30)list.splice(0,2,two,one)
 return list
}
function rotationCard(){
 const wearing=wearingCard()
 if(wearing)return wearing
 // The first time, whatever would have led has been leading for days already.
 if(!Object.keys(wearLeads()).length){const was=rotationOptions()[0];if(was&&state.wears.length)local.put('wearLeads',JSON.stringify({[dayBefore(localDay())]:was.id}))}
 const items=rotationOptions()
 if(!items.length)return ''
 if(!rotationIndex&&items[0].days!==0)keepLead(items[0].id)
 const done=items.filter(x=>x.days===0)
 const {id,days,reason}=items[rotationIndex%items.length],r=map[id]
 return `<section id=rotation>${wearPhoto(id)}<div class=wearTop><h2>What to wear<small>From your shelf</small></h2><span>${reminderBell()}${items.length>1?`<button type=button class=bell aria-label="Another pick" onclick="rotationIndex++;updateRotation();$('#rotation [aria-label=&quot;Another pick&quot;]')?.focus({preventScroll:true})">${icon('again',19)}</button>`:''}</span></div>
 <div class=wearBody><button class=wearName onclick="openItem('${id}')">${brandRef(r[1])}${scentTitle(r[0],r[1])}<p>${esc(reason)}</p></button>
 ${dayLine()}<button class="pill wide" onclick="logWear('${id}')">${days===0?'Worn today · Undo':'Wear today'}</button>
 ${done.length&&days!==0?`<button class=logged onclick="go('Profile')">Worn today · ${done.map(x=>inlineScent(map[x.id])).join(', ')} ${icon('right',18)}</button>`:''}${askLine()}</div></section>`
}
// The bottle of the day fills the top of the card. The name under it says the same thing
// to a screen reader, so the photo is skipped there.
const wearPhoto=id=>`<button class=wearPhoto tabindex=-1 aria-hidden=true onclick="openItem('${id}')">${bottleImage(id,map[id]).replace("/384?","/768?")}</button>`
// The card is missing until the first bottle is on the shelf, so there may be nothing to replace.
function updateRotation(){
 const card=$('#rotation');if(!card)return
 const photo=card.querySelector('.wearPhoto'),src=x=>x?.querySelector('img')?.getAttribute('src')
 card.outerHTML=rotationCard()
 // The same bottle stays where it stands. Only the picture behind it may change.
 const next=$('#rotation .wearPhoto');if(next&&src(next)&&src(next)===src(photo))next.replaceWith(photo)
 refreshSea();wakeSea(true)
 if(photo&&!photo.isConnected&&next)passOver(photo,next)
}
// A different bottle, often with a different sky. The old picture stays on top until the new
// one is ready, then fades, so the card never blinks or shows an empty sea.
function passOver(old,next){
 if(calmMotion()||!old.animate||!old.querySelector('.art'))return
 const art=next.querySelector('.art'),since=performance.now()
 old.classList.add('passing');old.inert=true;next.after(old)
 const ready=()=>{
  if(!old.isConnected)return
  if(!seaLive.get(art)?.cut&&performance.now()-since<700)return requestAnimationFrame(ready)
  const gone=()=>old.remove()
  old.animate([{opacity:1},{opacity:0}],{duration:450,easing:'ease-in-out',fill:'forwards'}).finished.then(gone,gone);setTimeout(gone,700)
 }
 ready()
}
// ---------- How much is left ----------
// `left` is what someone last typed, and `asOf` is the day they typed it. Wears after
// that lower the level. Nothing is written when a wear is logged, removed or backdated,
// so undo and two devices can never leave the level wrong. A spray is about 0.1 ml.
const usualSprays=()=>state.sprays||4
function bottleLevel(id){
 const b=state.inventory[id]
 if(b?.left==null)return null
 if(!b.size||!b.asOf||!b.left)return b.left
 // One wear per bottle per day. `wore` means that day's wear was already counted.
 const wears=state.wears.filter(w=>w.id===id&&(w.day>b.asOf||w.day===b.asOf&&!b.wore)).length
 // This is an estimate, so only a person can call a bottle empty.
 return Math.max(Math.min(1,b.left),b.left-wears*(b.sprays||usualSprays())*10/b.size)
}
function wearsLeft(id){
 const b=state.inventory[id],level=bottleLevel(id)
 if(!b?.size||level==null)return null
 const n=level*b.size/10/(b.sprays||usualSprays())
 return n>=30?Math.round(n/5)*5:Math.round(n)
}
// A bottle from before levels moved starts counting at its next wear.
function startLevel(id){
 const b=state.inventory[id]
 if(b?.left!=null&&!b.asOf)Object.assign(b,{asOf:localDay(),wore:wornOn(id,localDay())})
}
const wornOn=(id,day)=>state.wears.some(w=>w.id===id&&w.day===day)
function levelView(id){
 const level=bottleLevel(id),n=wearsLeft(id)
 if(n==null)return ''
 const shown=Math.round(level)
 return `<p class=bigNumber>${n?`<small>About</small>${n}<small>${n===1?'wear':'wears'} left</small>`:shown?'<span>Almost empty</span>':'<span>Empty</span>'}</p>
 <div class=levelBar role=img aria-label="${shown}% left"><i style="width:${shown}%"></i></div>`
}
function inventoryControls(){
 const owned=state.Shelf.includes(detail),sample=state.Samples.includes(detail),b=state.inventory[detail]||{}
 const count=state.wears.filter(x=>x.id===detail).length
 if(!owned)return `<div id=inventory>${sample?`<p class=muted>${count} ${count===1?'wear':'wears'} logged</p>`:''}</div>`
 const level=bottleLevel(detail),shown=level==null?'':Math.round(level),each=bottleStats(detail).perWear
 const facts=[level!=null?shown+'% '+(b.size?'of '+b.size+' ml':'left'):b.size?b.size+' ml':'',count?count+(count===1?' wear':' wears'):'',each!=null?dollars(each)+' a wear':b.cost!=null?dollars(b.cost):''].filter(Boolean)
 const filled=b.size||b.left!=null||b.cost!=null,fill=shown===''?100:shown
 return `<section id=inventory><button class=houseLink onclick="present($('#bottleForm'),'page')">My bottle · ${filled?'Edit':'Add details'} ${icon('right',16)}</button>${levelView(detail)}${facts.length?`<p class=muted>${esc(facts.join(' · '))}</p>`:''}
 <dialog id=bottleForm><form onsubmit="saveBottle(event)"><div class=row><h2>My bottle</h2><button type=button class=circle aria-label="Cancel" onclick="$('#bottleForm').close()">${icon('close',18)}</button></div>
 <div class=dialogScent>${scentRef(map[detail])}</div>
 <fieldset class=bottleSize><legend>Size</legend><div class=sizePicks>${[30,50,75,100].map(n=>`<button type=button class=chip aria-pressed="${b.size===n}" onclick="pickSize(this)">${n}</button>`).join('')}<label class=otherSize><input name=sizeMl type=number min=.01 max=100000 step=.01 inputmode=decimal aria-label="Size in ml" placeholder="Other" value="${b.size??''}" oninput="markSize(this.form)"><span aria-hidden=true>ml</span></label></div></fieldset>
 <label class=howFull><span>How full is it?<output>${fill}%</output></span><input name=left type=range min=0 max=100 step=1 value="${fill}" style="--fill:${fill}%" oninput="this.style.setProperty('--fill',this.value+'%');this.form.querySelector('.howFull output').textContent=this.value+'%'"></label>
 <div class=sprayRow><span id=sprayName>Sprays each wear</span><span class=stepper role=group aria-labelledby=sprayName><button type=button aria-label="Fewer sprays" onclick="stepSprays(this,-1)">−</button><input name=sprays type=number min=1 max=30 step=1 inputmode=numeric required aria-labelledby=sprayName value="${b.sprays||usualSprays()}"><button type=button aria-label="More sprays" onclick="stepSprays(this,1)">+</button></span></div>
 <label>Amount paid (USD)<input name=cost type=number min=0 max=10000000 step=.01 inputmode=decimal placeholder="Optional" value="${b.cost??''}"></label>
 <button class="pill wide">Save bottle</button><button class=removeBottle type=button onclick="toggle('Shelf',detail)">Remove from shelf</button></form></dialog></section>`
}
// Common sizes are one tap. Anything else is typed beside them.
function markSize(form){for(const b of form.querySelectorAll('.sizePicks button'))b.setAttribute('aria-pressed',String(Number(form.sizeMl.value)===Number(b.textContent)))}
function pickSize(b){b.form.sizeMl.value=b.getAttribute('aria-pressed')==='true'?'':b.textContent;markSize(b.form)}
function stepSprays(b,by){const box=b.form.sprays;box.value=Math.max(1,Math.min(30,(Number(box.value)||0)+by))}
// The form lives in My log, so open that first.
function editBottle(){
 const tab=[...document.querySelectorAll('.fragranceTabs button')].find(b=>b.textContent==='My log')
 if(tab)switchDetail(tab)
 present($('#bottleForm'),'page')
}
function saveBottle(e){
 e.preventDefault()
 const data=new FormData(e.target)
 const value=k=>data.get(k)===''||data.get(k)==null?null:Number(data.get(k))
 const level=bottleLevel(detail),typed=value('left'),sprays=value('sprays')
 // Saving only a price must not round away part of the level.
 const left=level!=null&&typed===Math.round(level)?Math.round(level*100)/100:typed
 state.inventory[detail]={...state.inventory[detail],asOf:undefined,wore:undefined,size:value('sizeMl'),left,cost:value('cost'),...(sprays?{sprays}:{}),...(left!=null?{asOf:localDay(),wore:wornOn(detail,localDay())}:{})}
 // The next bottle starts with the same number.
 if(sprays)state.sprays=sprays
 save('Bottle saved');$('#bottleForm').close();$('#inventory').outerHTML=inventoryControls()
}
function storeGrid(){
 const ids=state[page],priced=ids.map(i=>state.inventory[i]?.cost).filter(n=>n!=null)
 const summary=page==='Shelf'&&priced.length?`<p class=ledger>${dollars(priced.reduce((a,b)=>a+b,0))} paid · ${priced.length} of ${ids.length} priced</p>`:''
 // A search bar over six bottles only gets in the way.
 return `${ids.length>6?`<div class=sortbar><input type=search aria-label="Search collection" placeholder="Search ${page.toLowerCase()}" value="${esc(storeQuery)}" oninput="storeQuery=this.value;refreshGrid()"><select aria-label="Sort collection" onchange="storeSort=this.value;refreshGrid()">${['Recent','Most worn','Least worn','Top rated','A–Z'].map(v=>`<option ${storeSort===v?'selected':''}>${v}</option>`).join('')}</select></div>`:''}<div class="grid bottles" id=storeItems>${storeItems()}</div>${summary}`
}
function refreshGrid(){$('#storeItems').innerHTML=storeItems();placeCuts()}
function storeItems(){
 const counts=new Map(ranking(state.wears.map(x=>x.id)))
 const ids=state[page].filter(id=>map[id]&&storeQuery.trim().split(/\s+/).every(key=>norm([...map[id].slice(0,6),...map[id][7]].join(' ')).includes(norm(key))))
 const wears=id=>counts.get(id)||0
 if(storeSort==='Most worn'||storeSort==='Least worn')ids.sort((a,b)=>(wears(a)-wears(b))*(storeSort==='Most worn'?-1:1))
 if(storeSort==='Top rated')ids.sort((a,b)=>(state['rating'+b]||0)-(state['rating'+a]||0))
 if(storeSort==='A–Z')ids.sort((a,b)=>map[a][0].localeCompare(map[b][0]))
 return ids.map(id=>{
  // One line under the name, two facts at most. How full the bottle is matters more than
  // how often it was worn, unless the shelf is sorted by wears.
  const level=page==='Shelf'?bottleLevel(id):null,stars=state['rating'+id],worn=wears(id)
  const first=page==='Samples'&&(state.trials?.[id]?.stage||'').replace('Sampled','')
   ||(level!=null&&!/worn/.test(storeSort)?Math.round(level)+'% left':'')
   ||(worn?worn+' wear'+(worn===1?'':'s'):page==='Shelf'?'Not worn yet':'')
  return `<div class=ownedItem>${card(id,false,[first,stars?'★ '+stars:''].filter(Boolean).join(' · '))}</div>`
 }).join('')||'<p class=muted>No matching fragrances.</p>'
}

function editorialPenalty(id){
 const stars=state['rating'+id]
 return (stars&&stars<3?8:0)+(state.wears.some(x=>x.id===id&&x.day===localDay())?4:0)+(state.Shelf.includes(id)?2:state.Samples.includes(id)?1:0)
}
