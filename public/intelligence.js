function excludedPicks(){
 return new Set([...state.Shelf,...state.Samples,...state.Wishlist,...ratedIds(),...state.wears.map(w=>w.id),
  ...Object.keys(state.trials||{}).filter(id=>state.trials[id].stage==='Passed')])
}
function availablePicks(ids){
 const blocked=excludedPicks()
 const lines=[...blocked].filter(id=>map[id]).map(id=>lineOf(map[id]))
 return ids.filter(id=>{
  if(!map[id]||blocked.has(id)||excludedByTaste(map[id],state))return false
  const line=lineOf(map[id])
  if(lines.some(other=>sameLine(other,line)))return false
  lines.push(line)
  return true
 })
}
function calendarSeason(){return seasons[Math.floor(((new Date().getMonth()+10)%12)/3)]}
function currentSeason(){
 return state.fitSeason||calendarSeason()
}
function tasteProfile(except='',seasonName=currentSeason()){
 const plus=new Map(),minus=new Map(),examples=[],comparisons=[],pairs=new Map(),counts=new Map()
 const wears=new Map(),today=Date.parse(localDay())
 for(const w of state.wears){
  const age=Math.max(0,(today-Date.parse(w.day))/86400000)
  if(Number.isFinite(age))wears.set(w.id,(wears.get(w.id)||0)+Math.pow(.5,age/90))
 }
 const loves=[...state.prefs.map(a=>'a'+a),...(state.lovedNotes||[]).map(n=>'n'+canonicalNote(n))]
 const avoids=[...(state.avoid||[]).map(a=>'a'+a),...(state.avoidedNotes||[]).map(n=>'n'+canonicalNote(n))]
 let support=loves.length+avoids.length,seasonal=false
 const ids=new Set([...state.Shelf,...state.Samples,...state.Wishlist,...ratedIds(),...wears.keys(),...Object.keys(state.trials||{}),...Object.keys(state.feedback||{})])
 for(const id of ids){
  const r=map[id];if(!r||id===except)continue
  const stars=state['rating'+id],stage=state.trials?.[id]?.stage
  const f=state.feedback?.[id]||{},vote=f.seasons?.[seasonName]
  const recent=Math.min(.42,Math.log1p(wears.get(id)||0)*.18)
  let weight=stars?[0,-1,-.62,0,.68,1][stars]:state.Shelf.includes(id)?.27:state.Wishlist.includes(id)?.13:state.Samples.includes(id)?.07:0
  if(stage==='Passed'&&!stars)weight=-.90
  else if(weight>=0)weight=Math.min(1,weight+recent)
  if(vote){weight=vote;seasonal=true}
  if(!weight)continue
  const notes=notesOf(r),loud=f.loud||[],selected=vote?[]:(f.notes||[]).map(canonicalNote),reasons=vote?[]:f.reasons||[]
  const targeted=selected.length||reasons.length
  const vector=scentVector(r[7],notes,loud)
  const direct=vote||stars&&stars!==3||stage==='Passed'
  support+=Math.abs(weight)
  const target=weight>0?plus:minus
  // Specific explanations replace broad inference. Intensity alone says
  // nothing about the notes of an unseen perfume.
  for(const [key,v] of vector){
   const pointed=key[0]==='n'&&selected.includes(key.slice(1))||key==='asweet'&&reasons.includes('Sweetness')
   if(targeted&&!pointed)continue
   const amount=pointed?1.65:v*Math.abs(weight)
   target.set(key,(target.get(key)||0)+amount)
   if(direct)counts.set(key,(counts.get(key)||0)+1)
  }
  if(reasons.includes('Sweetness')&&!vector.has('asweet'))target.set('asweet',(target.get('asweet')||0)+1.65)
  if(targeted&&!reasons.includes('Blend'))continue
  if(Math.abs(weight)>=.25)examples.push([weight,r[7],notes,loud])
  if(!direct)continue
  if(!targeted)comparisons.push({vector,weight})
  const keys=[...vector].filter(([k])=>k[0]==='n'&&(!reasons.includes('Blend')||loud.length<2||loud.includes(k.slice(1)))).sort((a,b)=>b[1]-a[1]).slice(0,10).map(([k])=>k).sort()
  for(let i=0;i<keys.length;i++)for(let j=i+1;j<keys.length;j++){
   const a=keys[i],b=keys[j],key=JSON.stringify([a,b])
   if(noteKin(a.slice(1))===b.slice(1)||noteKin(b.slice(1))===a.slice(1))continue
   const p=pairs.get(key)||{a,b,sum:0,total:0,count:0,explicit:false}
   p.sum+=weight;p.total+=Math.abs(weight);p.count++;p.explicit||=reasons.includes('Blend')
   pairs.set(key,p)
  }
 }
 // Find one close opposite for each rating. Cap comparisons on large shelves.
 const contrast=new Map()
 const pool=comparisons.sort((a,b)=>Math.abs(b.weight)-Math.abs(a.weight))
 const anchors=[...pool.filter(x=>x.weight>0).slice(0,32),...pool.filter(x=>x.weight<0).slice(0,32)]
 for(const item of pool){
  let near=null,similarity=.32
  for(const other of anchors){
   if(item.weight*other.weight>=0)continue
   const sim=scentSimilarity(item.vector,other.vector)
   if(sim>similarity){near=other;similarity=sim}
  }
  if(!near)continue
  for(const [key,v] of item.vector){
   if(!near.vector.has(key))contrast.set(key,(contrast.get(key)||0)+item.weight*similarity*v)
  }
 }
 const weights=[],opinions=new Map()
 for(const key of new Set([...plus.keys(),...minus.keys()])){
  const p=plus.get(key)||0,n=minus.get(key)||0
  const value=Math.tanh((p-n+.85*(contrast.get(key)||0))/(p+n+1.35))
  if(Math.abs(value)>.04){weights.push([key,value]);opinions.set(key,value)}
 }
 // A repeated pair should add information beyond its two ingredients.
 const learned=[]
 for(const {a,b,sum,total,count,explicit} of pairs.values()){
  if(count<2&&!explicit)continue
  const baseline=((opinions.get(a)||0)+(opinions.get(b)||0))/2
  const residual=(sum/total-.65*baseline)*total/(total+(explicit ? .65 : 2))
  if(Math.abs(residual)>.07)learned.push([a,b,Math.max(-1,Math.min(1,residual))])
 }
 examples.sort((a,b)=>Math.abs(b[0])-Math.abs(a[0]))
 return {weights,loves,avoids,support,season:seasonal?seasonName:'',counts:[...counts].filter(x=>x[1]>=2),
  pairs:learned.sort((a,b)=>Math.abs(b[2])-Math.abs(a[2])).slice(0,180),
  examples:[...examples.filter(x=>x[0]>0).slice(0,8),...examples.filter(x=>x[0]<0).slice(0,8)]}
}
function tasteWeights(except=''){
 const data=tasteProfile(except),values=new Map(data.weights)
 for(const k of data.loves)values.set(k,1)
 for(const k of data.avoids)values.set(k,-1)
 return values
}
function fit(r){
 const data=tasteProfile(r[8])
 const result=evaluateFit(scentVector(r[7],notesOf(r),state.feedback?.[r[8]]?.loud),makeProfile(data),true)
 if(result){
  result.season=data.season
  const projection=knownProjection(r[8])
  const signal=projection&&projectionTaste(r[8]).get(projection)
  if(signal){
   result.projectionPoints=8*Math.tanh(signal);result.raw=result.value+result.projectionPoints
   result.score=Math.round(result.value=Math.max(2,Math.min(result.blocked?39:98,result.raw)))
   result[signal>0?'positive':'negative'].push(projection+' projection')
  }
 }
 return result
}
// The rated scents that pull this estimate up or down the most.
function closestRated(r){
 const vector=scentVector(r[7],notesOf(r),state.feedback?.[r[8]]?.loud)
 const found={liked:null,disliked:null}
 for(const id of ratedIds()){
  const stars=state['rating'+id],other=map[id]
  if(!other||id===r[8]||!stars||stars===3)continue
  const key=stars>3?'liked':'disliked',match=scentSimilarity(vector,scentVector(other[7],notesOf(other),state.feedback?.[id]?.loud))
  if(match>=.2&&match>(found[key]?.match||0))found[key]={r:other,stars,match}
 }
 return found
}
function fitRows(r,match){
 const {parts}=match,rows=[],list=a=>esc(a.join(', '))
 const add=(title,points,text)=>{if(Math.abs(points)>=.5)rows.push({title,points,text})}
 add('Your chosen notes',parts.chosen.points,[parts.chosen.plus.length&&'You love '+list(parts.chosen.plus),parts.chosen.minus.length&&'You avoid '+list(parts.chosen.minus)].filter(Boolean).join('. '))
 add('What you usually rate well or poorly',parts.learned.points,[parts.learned.plus.length&&'Tends to suit you: '+list(parts.learned.plus),parts.learned.minus.length&&'Tends not to: '+list(parts.learned.minus)].filter(Boolean).join('. '))
 const near=closestRated(r),name=x=>esc(x.r[0])+' ('+x.stars+(x.stars===1?' star':' stars')+')'
 add('Scents like it',parts.similar.points,[near.liked&&'Shares a profile with '+name(near.liked),near.disliked&&'Also close to '+name(near.disliked)].filter(Boolean).join('. ')||'Compared with scents you own, wish for or have worn')
 add('Notes together',parts.blends.points,[parts.blends.plus.length&&list(parts.blends.plus)+' works for you',parts.blends.minus.length&&list(parts.blends.minus)+' usually does not'].filter(Boolean).join('. '))
 if(match.projectionPoints)add('Strength',match.projectionPoints,'Based on how far you like a scent to project')
 return rows
}
function fitCard(r){
 const match=fit(r)
 if(!match)return `<div class="signal fitExplain"><strong>Build your scent fit</strong><p>Rate a few scents you know, or tap a note below to love or avoid it. KOLONE then estimates how well this one suits you.</p></div>`
 const score=match.score,rated=ratedIds().length
 const verdict=match.blocked?'Contains something you avoid':score>=75?'A strong match for you':score>=60?'A good match for you':score>=45?'Could go either way':'Probably not your style'
 const rows=fitRows(r,match)
 // Whole points should add up to the score people see.
 const shown=rows.map(x=>Math.round(x.points)),limited=match.raw<(match.blocked?-Infinity:2)||match.raw>(match.blocked?39:98)
 const gap=score-50-shown.reduce((a,b)=>a+b,0)
 if(rows.length&&!limited&&gap){
  const largest=rows.reduce((best,x,i)=>Math.abs(x.points)>Math.abs(rows[best].points)?i:best,0)
  shown[largest]+=gap
 }
 const signed=n=>n>0?'+'+n:n<0?'−'+Math.abs(n):'0'
 return `<details class="signal fitExplain"><summary><span class=fitScore><strong>${score}</strong><small>/100</small></span><span class=fitVerdict>${verdict}<small>Scent fit · ${match.confidence.toLowerCase()}</small></span></summary>
 <div class=fitScale role=img aria-label="Scent fit ${score} out of 100, where 50 is neutral"><i style="left:${Math.min(50,score)}%;width:${Math.abs(score-50)}%" class="${score<50?'down':''}"></i><b></b></div>
 <div class=fitEnds aria-hidden=true><span>Not for you</span><span>Neutral</span><span>Love it</span></div>
 <p class=fitLead>Every scent starts at 50. This is what moved it.</p>
 <ul class=fitRows>${rows.map((x,i)=>`<li><div><strong>${x.title}</strong>${x.text?`<p>${x.text}.</p>`:''}</div><span class="${shown[i]<0?'down':''}">${signed(shown[i])}</span></li>`).join('')||'<li><div><p>Nothing here strongly matches or clashes with your taste yet.</p></div></li>'}</ul>
 ${match.blocked?'<p>A scent with a note you avoid can score 39 at most, and it stays out of your picks.</p>':limited?'<p>Scores stop at 2 and 98, because no estimate is certain.</p>':''}
 ${match.season?'<p>Uses your '+esc(match.season)+' feedback.</p>':''}
 <p class=fitHint>${rated<6&&match.confidence!=='Strong evidence'?`Based on ${rated} rated ${rated===1?'scent':'scents'}. Rating about six gives a steadier estimate.`:`Based on ${rated} rated ${rated===1?'scent':'scents'}, plus the notes, shelf and wears you’ve logged.`} Notes only hint at how something smells, so trust your nose over the number.</p></details>`
}

function contextKeys(){
 const ctx=state.context||{}
 const current=ctx.date===localDay()?ctx:{}
 const base=new Date().getHours()>=18?['amber','woody','vanilla']:['fresh','citrus','green']
 return [...base,...({Warm:['citrus','fresh','aquatic','green'],Cool:['amber','woody','vanilla','spicy'],Rain:['green','woody','aromatic']}[current.weather]||[]),...({Work:['fresh','musky','powdery'],Casual:['citrus','green','fruity'],Evening:['amber','vanilla','woody'],Formal:['leather','woody','floral']}[current.occasion]||[])]
}
function contextPicker(){
 const ctx=state.context?.date===localDay()?state.context:{}
 const menu=(key,values)=>`<select aria-label="${key}" onchange="setContext('${key}',this.value)">${values.map(x=>`<option ${ctx[key]===x?'selected':''}>${x}</option>`).join('')}</select>`
 return `<div class="duo conditions">${menu('weather',['Weather','Warm','Cool','Rain'])}${menu('occasion',['Occasion','Work','Casual','Evening','Formal'])}</div>`
}
function setContext(k,v){
 state.context={...(state.context?.date===localDay()?state.context:{}),date:localDay(),[k]:v}
 save('Today’s pick updated');rotationIndex=0;updateRotation()
}
// Reuse one search index when the network is unavailable.
let offlineWorker,requestId=0
const pendingQueries=new Map()
function closeOffline(){
 offlineWorker?.terminate();offlineWorker=null
 for(const settle of pendingQueries.values())settle({error:true})
}
function offlineLookup(payload){
 return new Promise(resolve=>{
 const key=++requestId
 const timer=setTimeout(closeOffline,16000)
 pendingQueries.set(key,data=>{
  clearTimeout(timer);pendingQueries.delete(key)
  resolve({...data,seq:payload.seq})
 })
 try{
  if(!offlineWorker){
   offlineWorker=new Worker('search.js')
   offlineWorker.onmessage=({data})=>pendingQueries.get(data.seq)?.(data)
   offlineWorker.onerror=closeOffline
  }
  offlineWorker.postMessage({...payload,seq:key})
 }catch{closeOffline()}
 })
}
async function requestCatalog(payload){
 if(navigator.onLine===false)return offlineLookup(payload)
 try{
 const result=await fetch('/api/catalog',{method:'POST',headers:apiHeaders,body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)})
 if(!result.ok)throw Error()
 return await result.json()
 }catch{return offlineLookup(payload)}
}
let dailyKey='',dailySet=[],dailyPending='',pickGeneration=0
function invalidatePicks(){
 pickGeneration++
 dailyPending='';dailyKey='';dailySet=[]
 if(detail||page!=='Home'){deck=null;slide=0}
 local.put('daily','null')
}
async function planDaily(){
 const taste=tasteProfile()
 const exclude=[...excludedPicks()]
 const day=Date.parse(localDay())/86400000,key=JSON.stringify([day,taste,exclude])
 if(key===dailyKey&&dailySet.length){dailyPending="";return}
 if(key===dailyPending)return
 dailyPending=key
 const generation=++pickGeneration
 try{
 const d=await requestCatalog({mode:'daily',day,taste,exclude,custom:[]})
 if(!d.out?.length||generation!==pickGeneration||key!==dailyPending)return
 const records=await Promise.allSettled(d.out.map(loadRow))
 if(generation!==pickGeneration||key!==dailyPending)return
 const selected=availablePicks(records.filter(x=>x.status==='fulfilled').map(x=>x.value[8])).map(id=>map[id])
 if(!selected.length)return
 dailySet=selected.map(r=>r[8]);dailyKey=key
 local.put('daily',JSON.stringify({day,selected}))
 if(!detail&&page==='Home'&&!slide&&scrollY<30&&!document.querySelector('dialog[open]')){
  deck=null;advance(0)
 }
 }finally{if(generation===pickGeneration&&dailyPending===key)dailyPending=''}
}
function knownProjection(id){return state.feedback?.[id]?.projection||state.trials?.[id]?.projection}
function projectionTaste(except=''){
 const result=new Map()
 for(const [id,f] of Object.entries(state.feedback||{})){
  if(id===except||!f.reasons?.includes('Intensity'))continue
  const projection=knownProjection(id)
  if(!projection)continue
  const stars=state['rating'+id]
  const vote=stars?Math.sign(stars-3):state.trials?.[id]?.stage==='Passed'?-1:0
  result.set(projection,(result.get(projection)||0)+vote)
 }
 return result
}
function contextBonus(r,intensity=projectionTaste()){
 const matches=contextKeys().filter(v=>r[7].some(a=>a.includes(v)))
 const conflict=excludedByTaste(r,state)
 const projection=knownProjection(r[8])
 const strength=intensity.get(projection)||0
 const preferred=state.feedback?.[r[8]]?.seasons?.[currentSeason()]
 if(preferred===1)matches.push(currentSeason()+' favorite')
 if(strength)matches.push(projection+' projection'+(strength<0?' · less preferred':''))
 const boost=10*Math.tanh(strength)+(preferred===1?12:0)+matches.filter(m=>!m.includes(' ')).length*5+(state.prefs.some(a=>r[7].includes(a))?4:0)+(notesOf(r).some(n=>state.lovedNotes?.includes(n))?5:0)
 return {boost:conflict?-100:boost,explanation:conflict?'Contains an avoided note or accord':[...new Set(matches)].slice(0,2).join(' · ')}
}
function bottleStats(id){
 const b=state.inventory[id]||{},count=state.wears.filter(x=>x.id===id).length
 return {perMl:b.size&&b.cost!=null?b.cost/b.size:null,perWear:count&&b.cost!=null?b.cost/count:null,sprays:b.size&&b.left!=null?Math.round(b.left*b.size/10):null}
}
function bottleSummary(id){
 const b=bottleStats(id)
 return [b.perWear!=null?dollars(b.perWear)+' per logged wear':'',b.sprays!=null?'~'+b.sprays+' sprays at 10/ml':''].filter(Boolean).join(' · ')
}
function overlapPercent(r){
 const s=shelfCheck(r)
 if(!s.closest)return null
 return Math.round(100*s.overlap.length/(distinctNotes(map[s.closest]).length+distinctNotes(r).length-s.overlap.length))
}
function compareInsights(rows,pair){
 const a=rows.map(r=>fit(r)),common=seasonOf(rows[0]).filter(v=>seasonOf(rows[1]).includes(v))
 const pick=a.every(Boolean)&&a[0].score!==a[1].score?rows[Number(a[1].score>a[0].score)]:null
 return `${pick?`<p class=signal>Closer to your taste · <strong>${esc(pick[0])}</strong></p>`:''}
 ${pair('Scent fit',(r,i)=>a[i]?a[i].score+'/100':'Unrated')}
 ${pair('Closest shelf overlap',r=>overlapPercent(r)==null?'—':overlapPercent(r)+'%')}
 ${pair('Paid per ml',r=>{const n=bottleStats(r[8]).perMl;return n==null?'—':dollars(n)})}
 ${pair('Wear test',r=>{const t=state.trials?.[r[8]];return [t?.hours?t.hours+' h':'',t?.projection].filter(Boolean).join(' · ')})}
 ${common.length?'<p>Shared seasons · '+common.join(' and ')+'</p>':''}`
}
function testPanel(id){
 const t=state.trials?.[id]||{},owned=state.Shelf.includes(id)
 if(!owned&&!state.Samples.includes(id)&&!t.stage)return ''
 return `<details class=signal><summary>Wear test · ${owned?'Purchased':esc(t.stage||'Sampled')}</summary>
 <form onsubmit="recordTrial(event)">
 ${owned?'':`<label>Decision<select name=stage>${[...(t.stage==='Archived'?['Archived']:[]),'Sampled','Testing','Purchased','Passed'].map(v=>`<option ${v===t.stage?'selected':''}>${v}</option>`).join('')}</select></label>`}
 <label>Opening<textarea name=opening maxlength=600 rows=2>${esc(t.opening||'')}</textarea></label>
 <label>Dry-down<textarea name=dry maxlength=600 rows=2>${esc(t.dry||'')}</textarea></label>
 <div class=duo><label>Lasted (hours)<input type=number min=".25" step=".25" max=72 name=hours value="${t.hours??''}"></label>
 <label>Projection<select name=projection><option value="">Unknown</option>${['Intimate','Moderate','Strong'].map(v=>`<option ${v===t.projection?'selected':''}>${v}</option>`).join('')}</select></label></div>
 <button class="pill wide">Save wear test</button></form></details>`
}
function recordTrial(e){
 e.preventDefault()
 const d=Object.fromEntries(new FormData(e.target))
 d.hours=d.hours?Number(d.hours):null;d.stage||='Purchased'
 commitTrial(detail,d)
 save('Wear test saved');render()
}
function commitTrial(detail,d){
 invalidatePicks()
 if(state.trials?.[detail]?.stage==='Passed'&&d.stage!=='Passed'&&!state['rating'+detail])delete state.feedback?.[detail]
 ;(state.trials??={})[detail]=d
 if(state.feedback?.[detail]&&d.projection)delete state.feedback[detail].projection
 if(d.stage==='Purchased'&&!state.Shelf.includes(detail))setCollection(state,'Shelf',detail)
 if(d.stage==='Passed'){state.Samples=state.Samples.filter(x=>x!==detail);state.Wishlist=state.Wishlist.filter(x=>x!==detail)}
 if(['Sampled','Testing'].includes(d.stage)){
  if(!state.Samples.includes(detail))state.Samples.unshift(detail)
  state.Wishlist=state.Wishlist.filter(id=>id!==detail)
 }
}
function monthlyReport(){
 const month=localDay().slice(0,7),recent=state.wears.filter(w=>w.day.startsWith(month))
 const last=new Date();last.setDate(1);last.setMonth(last.getMonth()-1)
 const prev=state.wears.filter(w=>w.day.startsWith(localDay(last).slice(0,7)))
 const favorite=items=>ranking(items.flatMap(w=>map[w.id]?.[7]||[]))[0]?.[0]||'—'
 const lastWear=new Map()
 for(const w of state.wears)if(!lastWear.has(w.id)||lastWear.get(w.id)<w.day)lastWear.set(w.id,w.day)
 const cutoff=Date.parse(localDay())-30*86400000
 const idle=state.Shelf.filter(id=>map[id]&&(!lastWear.has(id)||Date.parse(lastWear.get(id))<=cutoff)).map(id=>({id,reason:lastWear.has(id)?'Last worn '+lastWear.get(id):'No wears logged'}))
 const gap=seasons.filter(s=>!state.Shelf.some(id=>map[id]&&seasonOf(map[id]).includes(s)))
 const tests=Object.keys(state.trials||{}).filter(id=>map[id])
 const today=new Date(),days=new Date(today.getFullYear(),today.getMonth()+1,0).getDate()
 const active=new Set(recent.map(w=>Number(w.day.slice(-2))))
 const ring=Array.from({length:days},(_,i)=>`<path d="M55 5v9" transform="rotate(${i*360/days} 55 55)" class="${active.has(i+1)?'worn':i+1===today.getDate()?'today':''}"/>`).join('')
 const unique=new Set(recent.map(w=>w.id)).size
 const options=state.Shelf.filter(id=>map[id]&&!recent.some(w=>w.day===localDay()&&w.id===id))
 const previous=favorite(prev),current=favorite(recent)
 const start=options.length?`<details class=logPicker><summary>Log today’s scent</summary><div>${options.map(id=>`<button onclick="logWear('${id}')"><span>${esc(map[id][0])}<small>${esc(map[id][1])}</small></span>${icon('Add',19)}</button>`).join('')}</div></details>`:
 !state.Shelf.length?`<button class=reportAction onclick="go('Discover')">Find a fragrance ${icon('right',17)}</button>`:''
 return `<section class="analysis monthly" aria-labelledby=reportTitle>
 <div class=monthCard tabindex="-1">
 <div class=monthTitle><h2 id=reportTitle>${today.toLocaleString('en',{month:'long'})} report</h2><span>${today.getFullYear()}</span></div>
 <div class=monthStats>
 <div><strong>${recent.length}</strong><span>${recent.length===1?'Wear':'Wears'}</span></div>
 <div><strong>${unique}</strong><span>${unique===1?'Scent':'Scents'}</span></div>
 <div class=monthRing><svg aria-hidden=true viewBox="0 0 110 110">${ring}</svg><strong>${active.size}</strong><span>${active.size===1?'Day':'Days'}</span></div>
 </div>
 ${current!=='—'?`<div class=monthLead>${familyArt(current)}<div>Most worn accord<strong>${esc(current)}</strong></div></div>`:!recent.length?`<p>${state.Shelf.length?'Log a wear to see which accords you reach for most.':'Your first wear starts your monthly scent diary.'}</p>`:''}
 ${prev.length?`<p>Last month · ${prev.length} ${prev.length===1?'wear':'wears'}${previous!=='—'?' · '+esc(previous):''}</p>`:''}
 ${start}</div>
 ${state.Shelf.length&&gap.length?`<button class=gapLink onclick="go('Discover');season='${gap[0]}';render()"><span>Explore ${gap[0]} scents<small>Fill a seasonal gap on your shelf</small></span>${icon('right',18)}</button>`:''}
 ${idle.length?`<details><summary>Unworn in 30 days · ${idle.length}</summary>${idle.map(x=>preview(map[x.id],x.reason)).join('')}</details>`:''}
 ${tests.length?`<details><summary>Wear tests · ${tests.length}</summary>${tests.map(id=>preview(map[id],state.trials[id].stage)).join('')}</details>`:''}</section>`
}
function dna(){
 const weights=[...tasteWeights()].filter(([k])=>k.startsWith('n')).sort((a,b)=>b[1]-a[1])
 const named=new Set(weights.filter(x=>x[1]>0).slice(0,12).map(x=>noteKin(x[0].slice(1))))
 const picks=weights.filter(x=>x[1]>0&&(!named.has(x[0].slice(1))||state.lovedNotes?.includes(x[0].slice(1)))).slice(0,Math.max(4,state.lovedNotes?.length||0))
 const avoid=weights.filter(x=>x[1]<0&&!state.avoidedNotes?.includes(x[0].slice(1))).reverse().slice(0,3)
 return `<section class=analysis><div class=row><h2>Scent DNA</h2><button class=link onclick="editCollector()">Tune</button></div>

 <p>${picks.length?'Notes your ratings, shelf and wear history favor':'Choose favorite accords or rate a few scents to build your profile.'}</p>
 <div class=ingredients>${picks.map(([k])=>noteTile(k.slice(1))).join('')}</div>
 ${avoid.length?'<p>Lower rated · '+esc(avoid.map(([k])=>k.slice(1)).join(', '))+'</p>':''}
 ${state.avoidedNotes?.length?`<p>Excluded from picks · tap to change</p><div class=ingredients>${state.avoidedNotes.map(noteTile).join('')}</div>`:''}
 ${state.avoid?.length?'<p>Show less · '+esc(state.avoid.join(', '))+'</p>':''}</section>`
}

// These observations describe one bottle. They never change global exclusions.
function feedbackPanel(id,expand=false){
 const stars=state['rating'+id],passed=state.trials?.[id]?.stage==='Passed'
 if(!stars&&!passed)return ''
 const f=state.feedback?.[id]||{},notes=notesOf(map[id])
 const disliked=stars?stars<3:passed
 const chips=(key,items)=>items.map((n,i)=>`<button type=button aria-pressed="${!!f[key]?.includes(n)}" onclick="toggleSignal(this,'${key}',${i})">${key==='reasons'?'':noteArt(n,17)}${esc(n)}</button>`).join('')
 return `<details class="signal impressions" ${expand?'open':''}><summary>Refine my recommendations</summary>
 ${stars===3?'':`<h3>${disliked?'What didn’t work?':'What did you like?'}</h3>
 <p>Optional · only for this scent. Choose any that apply.</p>
 <div class=responses role=group aria-label="Reasons for rating">${chips('reasons',['Blend','Sweetness','Intensity'])}${chips('notes',notes)}</div>
 <div id=projectionFeedback ${f.reasons?.includes('Intensity')?'':'hidden'}>
 <label class=seasonPref>How far did it project?<select onchange="state.feedback[detail].projection=this.value;saveSignal()"><option value="">Unsure</option>${['Intimate','Moderate','Strong'].map(p=>`<option ${knownProjection(id)===p?'selected':''}>${p}</option>`).join('')}</select></label>
 <p>Intensity affects scents with known projection. It won’t count against individual notes.</p></div>`}
 ${notes.length?`<h3>Which notes stood out?</h3><p>Choose the strongest notes. With Blend selected, pick two or more to identify the combination.</p><div class=responses role=group aria-label="Prominent notes">${chips('loud',notes)}</div>`:''}
 <h3>How does it wear by season?</h3>
 <p>Season choices override your overall rating for similar picks during that season.</p>
 <div class=seasonVotes>${seasons.map((name,i)=>`<label>${name}<select onchange="seasonSignal(${i},Number(this.value))">${[[0,'No opinion'],[1,'Love it'],[-1,'Skip it']].map(([v,label])=>`<option value="${v}" ${(f.seasons?.[name]||0)===v?'selected':''}>${label}</option>`).join('')}</select></label>`).join('')}</div>
 <button class=link onclick="clearSignals()">Clear feedback for this scent</button></details>`
}
function saveSignal(){
 invalidatePicks()
 save('Feedback saved')
 const card=$('.fitExplain')
 if(card)card.outerHTML=fitCard(map[detail])
}
function toggleSignal(button,key,i){
 const f=((state.feedback??={})[detail]??={})
 const value=key==='reasons'?['Blend','Sweetness','Intensity'][i]:notesOf(map[detail])[i]
 const values=new Set(f[key]||[])
 if(values.has(value))values.delete(value);else values.add(value)
 f[key]=[...values]
 if(value==='Intensity')$('#projectionFeedback').hidden=!values.has(value)
 button.setAttribute('aria-pressed',String(values.has(value)))
 saveSignal()
}
function seasonSignal(i,v){
 const f=((state.feedback??={})[detail]??={})
 ;(f.seasons??={})[seasons[i]]=v
 saveSignal()
}
function clearSignals(){
 delete state.feedback?.[detail]
 $('#tuneRating').innerHTML=feedbackPanel(detail,true)
 saveSignal()
}
function changeRating(id,n){
 const key='rating'+id,prev=state[key]
 state[key]=prev===n?0:n
 if(!state[key])delete state.feedback?.[id]
 else if(state.feedback?.[id]&&Math.sign((prev||1)-3)!==Math.sign(state[key]-3)){
  delete state.feedback[id].notes
  delete state.feedback[id].reasons
 }
 invalidatePicks()
}
function useSeason(value){
 state.fitSeason=value;invalidatePicks()
 save('Using '+currentSeason()+' preferences')
 render()
}
