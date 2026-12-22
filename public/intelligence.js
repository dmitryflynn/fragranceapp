function excludedPicks(){
 return new Set([...state.Shelf,...state.Samples,...state.Wishlist,...ratedIds(),...state.wears.map(w=>w.id),
  ...Object.keys(state.trials||{}).filter(id=>state.trials[id].stage==='Passed')])
}
function availablePicks(ids){
 const blocked=excludedPicks()
 return ids.filter(id=>map[id]&&!blocked.has(id)&&!map[id][7].some(a=>state.avoid?.includes(a))&&!notesOf(map[id]).some(n=>state.avoidedNotes?.includes(n)))
}
function tasteProfile(except=''){
 const plus=new Map(),minus=new Map(),examples=[]
 const wears=new Map(),today=Date.parse(localDay())
 for(const w of state.wears){
  const age=Math.max(0,(today-Date.parse(w.day))/86400000)
  if(Number.isFinite(age))wears.set(w.id,(wears.get(w.id)||0)+Math.pow(.5,age/90))
 }
 const loves=[...state.prefs.map(a=>'a'+a),...(state.lovedNotes||[]).map(n=>'n'+n)]
 const avoids=[...(state.avoid||[]).map(a=>'a'+a),...(state.avoidedNotes||[]).map(n=>'n'+n)]
 let support=loves.length+avoids.length
 const ids=new Set([...state.Shelf,...state.Samples,...state.Wishlist,...ratedIds(),...wears.keys(),...Object.keys(state.trials||{})])
 for(const id of ids){
  const r=map[id];if(!r||id===except)continue
  const stars=state['rating'+id],stage=state.trials?.[id]?.stage
  const recent=Math.min(.42,Math.log1p(wears.get(id)||0)*.18)
  let weight=stars?[0,-1,-.62,0,.68,1][stars]:state.Shelf.includes(id)?.27:state.Wishlist.includes(id)?.13:state.Samples.includes(id)?.07:0
  if(stage==='Passed')weight=-.90
  else if(weight>=0)weight=Math.min(1,weight+recent)
  if(!weight)continue
  const notes=notesOf(r)
  support+=Math.abs(weight)
  const target=weight>0?plus:minus
  for(const [key,v] of scentVector(r[7],notes)){
   target.set(key,(target.get(key)||0)+v*Math.abs(weight))
  }
  if(Math.abs(weight)>=.25)examples.push([weight,r[7],notes])
 }
 const weights=[]
 for(const key of new Set([...plus.keys(),...minus.keys()])){
  const p=plus.get(key)||0,n=minus.get(key)||0
  const value=(p-n)/(p+n+.52)
  if(Math.abs(value)>.01)weights.push([key,value])
 }
 examples.sort((a,b)=>Math.abs(b[0])-Math.abs(a[0]))
 return {weights,loves,avoids,support,examples:[...examples.filter(x=>x[0]>0).slice(0,8),...examples.filter(x=>x[0]<0).slice(0,5)]}
}
function tasteWeights(except=''){
 const data=tasteProfile(except),values=new Map(data.weights)
 for(const k of data.loves)values.set(k,1)
 for(const k of data.avoids)values.set(k,-1)
 return values
}
function fit(r){
 return evaluateFit(scentVector(r[7],notesOf(r)),makeProfile(tasteProfile(r[8])),true)
}
function fitCard(r){
 const match=fit(r)
 if(!match)return `<div class="signal fitExplain"><strong>Build your scent fit</strong><p>Rate other scents or tap a note below to tell KOLONE what you like.</p></div>`
 return `<details class="signal fitExplain"><summary><strong>${match.score}/100</strong> Scent fit <small>${match.confidence}</small></summary>
 ${match.positive.length?`<p><b>In your favor</b> ${esc(match.positive.join(' · '))}</p>`:''}
 ${match.negative.length?`<p><b>${match.blocked?'On your avoid list':'Less your style'}</b> ${esc(match.negative.join(' · '))}</p>`:''}
 <p>Based on your other scents, preferences and recent wears. Dominant accords and distinctive notes count more. This is a taste estimate, not a probability.</p></details>`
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
let dailyKey='',dailySet=[],dailyPending=''
async function planDaily(){
 const taste=tasteProfile()
 const exclude=[...excludedPicks()]
 const day=Date.parse(localDay())/86400000,key=JSON.stringify([day,taste,exclude])
 if(key===dailyKey&&dailySet.length){dailyPending="";return}
 if(key===dailyPending)return
 dailyPending=key
 try{
 const d=await requestCatalog({mode:'daily',day,taste,exclude,custom:[]})
 if(!d.out?.length||key!==dailyPending)return
 const records=await Promise.allSettled(d.out.map(loadRow))
 if(key!==dailyPending)return
 const selected=availablePicks(records.filter(x=>x.status==='fulfilled').map(x=>x.value[8])).map(id=>map[id])
 if(!selected.length)return
 dailySet=selected.map(r=>r[8]);dailyKey=key
 local.put('daily',JSON.stringify({day,selected}))
 if(!detail&&page==='Home'&&!slide&&scrollY<30&&!document.querySelector('dialog[open]')){
  deck=null;advance(0);related()
 }
 }finally{if(dailyPending===key)dailyPending=''}
}
function contextBonus(r){
 const matches=contextKeys().filter(v=>r[7].some(a=>a.includes(v)))
 const conflict=r[7].some(a=>state.avoid?.includes(a))||notesOf(r).some(n=>state.avoidedNotes?.includes(n))
 const boost=matches.length*5+(state.prefs.some(a=>r[7].includes(a))?4:0)+(notesOf(r).some(n=>state.lovedNotes?.includes(n))?5:0)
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
 return Math.round(100*s.overlap.length/(notesOf(map[s.closest]).length+notesOf(r).length-s.overlap.length))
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
 ;(state.trials??={})[detail]=d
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
 return `<section class=analysis><h2>${new Date().toLocaleString('en',{month:'long'})} report</h2>
 <p>${recent.length} wears · ${new Set(recent.map(x=>x.id)).size} fragrances · ${prev.length} wears last month</p>
 <p>Most worn accord · ${esc(favorite(recent))} <br>Last month · ${esc(favorite(prev))}</p>
 ${state.Shelf.length&&gap.length?`<p>No suggested picks for ${gap.join(', ')}</p><button class=link onclick="go('Discover');season='${gap[0]}';render()">Explore ${gap[0]} →</button>`:''}
 ${idle.length?`<details><summary>Unworn in 30 days · ${idle.length}</summary>${idle.map(x=>preview(map[x.id],x.reason)).join('')}</details>`:''}
 ${tests.length?`<details><summary>Wear tests · ${tests.length}</summary>${tests.map(id=>preview(map[id],state.trials[id].stage)).join('')}</details>`:''}</section>`
}
function dna(){
 const weights=[...tasteWeights()].filter(([k])=>k.startsWith('n')).sort((a,b)=>b[1]-a[1])
 const picks=weights.filter(x=>x[1]>0).slice(0,Math.max(4,state.lovedNotes?.length||0))
 const avoid=weights.filter(x=>x[1]<0&&!state.avoidedNotes?.includes(x[0].slice(1))).reverse().slice(0,3)
 return `<section class=analysis><div class=row><h2>Scent DNA</h2><button class=link onclick="editCollector()">Tune</button></div>
 <p>${picks.length?'Notes your ratings, shelf and wear history favor':'Choose favorite accords or rate a few scents to build your profile.'}</p>
 <div class=ingredients>${picks.map(([k])=>noteTile(k.slice(1))).join('')}</div>
 ${avoid.length?'<p>Lower rated · '+esc(avoid.map(([k])=>k.slice(1)).join(', '))+'</p>':''}
 ${state.avoidedNotes?.length?`<p>Excluded from picks · tap to change</p><div class=ingredients>${state.avoidedNotes.map(noteTile).join('')}</div>`:''}
 ${state.avoid?.length?'<p>Show less · '+esc(state.avoid.join(', '))+'</p>':''}</section>`
}
