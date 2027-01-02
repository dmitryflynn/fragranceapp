// Device-local, account-scoped presentation history. Never turn a skip into a dislike.
function historyList(key){
 try{
  const values=JSON.parse(local.get(key))
  if(Array.isArray(values))return values.filter(v=>typeof v==='string'&&/^\d{1,14}$/.test(v)).slice(0,300)
 }catch{}
 return []
}
function recentViews(day){
 try{
  const rows=JSON.parse(local.get('views'))
  if(Array.isArray(rows))return rows.filter(v=>v&&/^\d{1,14}$/.test(v.id)&&Number.isInteger(v.day)&&v.day<=day&&v.day>day-30).slice(0,120)
 }catch{}
 return []
}
function viewSignals(day){
 const past=recentViews(day).filter(v=>v.day<day)
 return {recent:past.filter(v=>v.lead&&day-v.day<=7).map(v=>v.id).slice(0,28),seen:past.map(v=>v.id)}
}
let pickObserver
function watchPick(id,lead){
 if(typeof IntersectionObserver==='undefined')return
 requestAnimationFrame(()=>{
  const el=document.querySelector('.campaign')
  if(!el||deck?.[slide]!==id)return
  pickObserver?.disconnect()
  const observer=pickObserver=new IntersectionObserver(([entry])=>{
   if(!el.isConnected){observer.disconnect();return}
   if(!entry.isIntersecting||document.hidden||document.querySelector('dialog[open]'))return
   observer.disconnect()
   const day=Date.parse(localDay())/86400000
   const rows=recentViews(day)
   const old=rows.find(v=>v.id===id&&v.day===day)
   if(old)old.lead||=lead
   else rows.unshift({day,id,lead})
   local.put('views',JSON.stringify(rows.slice(0,120)))
  })
  observer.observe(el)
 })
}
function hidePick(id){
 const ids=[id,...historyList('hiddenPicks').filter(v=>v!==id)].slice(0,300)
 if(!local.put('hiddenPicks',JSON.stringify(ids)))return message('Device storage unavailable')
 // The next pick is already here, so the card never shrinks to its loading state.
 const rest=availablePicks(dailySet)
 deck=null;slide=0;invalidatePicks();dailySet=rest;render()
 message('We won’t suggest it again. Undo in Settings.')
}
function resetHidden(){
 if(!local.put('hiddenPicks','[]'))return message('Device storage unavailable')
 invalidatePicks();render();message('Hidden picks restored')
}
function excludedPicks(){
 return new Set([...state.Shelf,...state.Samples,...state.Wishlist,...ratedIds(),...state.wears.map(w=>w.id),
  ...Object.keys(state.trials||{}).filter(id=>state.trials[id].stage==='Passed')])
}
function availablePicks(ids){
 const blocked=excludedPicks(),hidden=new Set(historyList('hiddenPicks'))
 const lines=[...blocked].filter(id=>map[id]).map(id=>lineOf(map[id]))
 return ids.filter(id=>{
  if(!map[id]||hidden.has(id)||blocked.has(id)||excludedByTaste(map[id],state))return false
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
// Drawing one page asks for the same profile up to five times, and it reads the whole
// collection. Nothing changes while a page is drawn, so render() keeps the answers until it
// is done.
let tasteKept=null
function tasteProfile(except='',seasonName=currentSeason(),mixedNotes){
 if(!tasteKept||mixedNotes)return readTaste(except,seasonName,mixedNotes)
 const key=except+'|'+seasonName
 if(!tasteKept.has(key))tasteKept.set(key,readTaste(except,seasonName))
 return tasteKept.get(key)
}
// What their favorites cost and who they are made for, as an average and a count.
function habitsOf(except=''){
 const liked=[...new Set([...ratedIds().filter(id=>state['rating'+id]>=4),...state.Shelf.filter(id=>!state['rating'+id])])].filter(id=>map[id]&&id!==except).map(id=>map[id])
 const mean=list=>[list.length?list.reduce((a,b)=>a+b,0)/list.length:0,list.length]
 return {spend:mean(liked.map(r=>typeof priceLevel==='function'?priceLevel(r):0).filter(Boolean)),audience:mean(liked.map(r=>sideOf[r[9]]).filter(x=>x!==undefined))}
}
// Points for a brand, from following it or from ratings. Each further rating that agrees
// counts for more. Small on purpose: a brand says less than the scent does.
function houseOpinions(except=''){
 const sums=new Map(),out=new Map((state.houses||[]).map(name=>[name,3]))
 for(const id of ratedIds()){
  if(!map[id]||id===except)continue
  const [n,sum]=sums.get(map[id][1])||[0,0]
  sums.set(map[id][1],[n+1,sum+state['rating'+id]-3])
 }
 for(const [name,[n,sum]] of sums)if(sum)out.set(name,Math.max(-6,Math.min(6,(out.get(name)||0)+3.5*sum/(n+1))))
 return [...out]
}
function readTaste(except,seasonName,mixedNotes){
 const stageVotes=new Map()
 let directCount=0
 const plus=new Map(),minus=new Map(),examples=[],comparisons=[],pairs=new Map(),counts=new Map()
 const wears=new Map(),today=Date.parse(localDay())
 const moods=wearMoods()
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
  // Nightly answers nudge a rating but never flip it. Without a rating they count
  // for more, because they are the only opinion there is.
  const mood=moods.get(id)||0
  if(mood)weight=stars?weight+Math.max(-.12,Math.min(.12,.05*mood)):Math.max(-1,Math.min(1,weight+Math.max(-.6,Math.min(.45,.18*mood))))
  if(vote){weight=vote;seasonal=true}
  if(f.stages){
   const tiers=stageNotes(r)
   let observed=false
   for(const [index,notes] of tiers.entries()){
    const sign=f.stages[index]
    if(!sign||!notes.length)continue
    observed=true
    for(const n of notes){
     const k=index+':'+n,[sum,count]=stageVotes.get(k)||[0,0]
     stageVotes.set(k,[sum+sign,count+1])
    }
   }
   // A stage-specific review should not make an entire pyramid negative.
   if(observed&&!vote&&!f.notes?.length&&!f.reasons?.length){directCount++;support++;continue}
  }
  if(!weight)continue
  const notes=notesOf(r),loud=f.loud||[],selected=vote?[]:(f.notes||[]).map(canonicalNote),reasons=vote?[]:f.reasons||[]
  const targeted=selected.length||reasons.length
  const vector=scentVector(r[7],notes,loud)
  const direct=vote||stars&&stars!==3||stage==='Passed'
  if(direct)directCount++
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
  if(Math.abs(weight)>=.25)examples.push([weight,r[7],notes,loud,id])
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
 const weights=[],opinions=new Map(),conflicts=[]
 for(const key of new Set([...plus.keys(),...minus.keys()])){
  const p=plus.get(key)||0,n=minus.get(key)||0
  if(key.startsWith('n')&&Math.min(p,n)>.12&&!loves.includes(key)&&!avoids.includes(key))conflicts.push([key.slice(1),Math.min(p,n)])
  const value=Math.tanh((p-n+.85*(contrast.get(key)||0))/(p+n+1.35))
  // Loving vetiver covers Haitian vetiver too, unless that one was singled out.
  if(value<0&&key[0]==='n'&&!avoids.includes(key)&&loves.includes('n'+noteKin(key.slice(1))))continue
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
 const stages=[...stageVotes].map(([k,[sum,count]])=>[k,sum/(count+.75)]).filter(x=>x[1]).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,500)
 // Keep conflicts local so collectors can resolve them without sharing extra data.
 if(mixedNotes)mixedNotes.push(...conflicts.sort((a,b)=>b[1]-a[1]).slice(0,4).map(x=>x[0]))
 return {weights,loves,avoids,houses:houseOpinions(except),...habitsOf(except),lean:state.lean||[],support,stages,direct:directCount,season:seasonal?seasonName:'',counts:[...counts].filter(x=>x[1]>=2),
  pairs:learned.sort((a,b)=>Math.abs(b[2])-Math.abs(a[2])).slice(0,180),
  examples:[...examples.filter(x=>x[0]>0).slice(0,nearMost),...examples.filter(x=>x[0]<0).slice(0,nearMost)]}
}
function tasteWeights(except='',mixedNotes){
 const data=tasteProfile(except,currentSeason(),mixedNotes),values=new Map(data.weights)
 for(const k of data.loves)values.set(k,1)
 for(const k of data.avoids)values.set(k,-1)
 // Never tell someone they like a note and dislike one of its own varieties. Keep
 // the plain note, which has more evidence behind it, unless they chose otherwise.
 const chosen=new Set([...data.loves,...data.avoids])
 for(const [k,v] of [...values]){
  const kin=k[0]==='n'&&noteKin(k.slice(1)),parent=kin&&values.get('n'+kin)
  if(parent&&parent*v<0&&!chosen.has(k))values.delete(k)
 }
 return values
}
function fit(r){
 const data=tasteProfile(r[8])
 const result=evaluateFit(scentVector(r[7],notesOf(r),state.feedback?.[r[8]]?.loud),makeProfile(data),true,stageNotes(r))
 if(result){
  result.season=data.season
  const projection=knownProjection(r[8])
  const signal=projection&&projectionTaste(r[8]).get(projection)
  if(signal){
   // Keep the existing order of operations visible when projection follows a limit.
   const adjustment=result.value-result.raw
   if(adjustment)result.parts.limit={points:adjustment}
   result.projectionPoints=8*Math.tanh(signal);result.raw=result.value+result.projectionPoints
   result.score=Math.round(result.value=Math.max(2,Math.min(result.blocked?39:98,result.raw)))
   result[signal>0?'positive':'negative'].push(projection+' projection')
  }
 }
 return result
}
// Scores stay hidden until there is enough to go on. A pass counts as a rating.
function ratingsLeft(){
 const passed=Object.keys(state.trials||{}).filter(id=>state.trials[id].stage==='Passed'&&!state['rating'+id])
 // A scent added by name only has nothing to learn from.
 const useful=ratedIds().filter(id=>!map[id]||map[id][7].length||notesOf(map[id]).length)
 return Math.max(0,steadyRatings-useful.length-passed.length)
}
const learning=()=>ratingsLeft()>0
const scoreText=n=>learning()?'Still learning':n+'/100'
function fitRows(r,match){
 const {parts}=match,rows=[],list=a=>esc(a.join(', '))
 const add=(title,points,text)=>{if(Math.abs(points)>=.5)rows.push({title,points,text})}
 add('Your notes and accords',parts.chosen.points,[parts.chosen.plus.length&&'You love '+list(parts.chosen.plus),parts.chosen.minus.length&&'You avoid '+list(parts.chosen.minus)].filter(Boolean).join('. '))
 add('Patterns in your activity',parts.learned.points,[parts.learned.plus.length&&'Tends to suit you: '+list(parts.learned.plus),parts.learned.minus.length&&'Tends not to: '+list(parts.learned.minus)].filter(Boolean).join('. '))
 const {bestId,worstId}=parts.similar
 const reference=(id,label)=>id&&map[id]?label+esc(map[id][0])+' by '+esc(tidyName(map[id][1])):''
 add('Scents like it',parts.similar.points,[reference(bestId,'Positive match with '),reference(worstId,'Negative match with ')].filter(Boolean).join('. '))
 if(parts.development)add('How it develops',parts.development.points,parts.development.notes.slice(0,3).map(esc).join(', '))
 add('Notes together',parts.blends.points,[parts.blends.plus.length&&list(parts.blends.plus)+' works for you',parts.blends.minus.length&&list(parts.blends.minus)+' usually does not'].filter(Boolean).join('. '))
 add('Average scent',parts.average.points,parts.average.points<0?'Most scents would earn some of these points with you, so they are taken off':'Most scents would lose some points with you, so they are given back')
 if(parts.limit)add('Score limit',parts.limit.points,'Applied before adjusting for strength')
 if(match.projectionPoints)add('Strength',match.projectionPoints,'Based on how far you like a scent to project')
 return rows
}
function openRating(){
 const tab=[...document.querySelectorAll('.fragranceTabs button')].find(b=>b.textContent==='My log')
 if(tab)switchDetail(tab)
 document.querySelector('.personal')?.scrollIntoView({block:'center'})
}
function fitCard(r){
 const stars=state['rating'+r[8]]
 // Their own rating beats any prediction, so a rated scent never shows a guess.
 if(stars)return ''
 const match=fit(r)
 // Nothing to tap or score while its notes are unknown.
 if(!match&&!notesOf(r).length)return ''
 if(!match)return `<div class="signal fitExplain"><strong>Build your scent fit</strong><p>Tap a note below to love or avoid it.</p><button class=chip onclick="rateKnown()">Rate scents you know ${icon('right',17)}</button></div>`
 const score=match.score,left=ratingsLeft()
 // Before the score is steady, say what looks right or wrong without a number.
 if(left){
  const likes=match.positive.slice(0,3),dislikes=match.negative.slice(0,3)
  return `<div class="signal fitExplain fitLearning"><strong>Still learning your taste</strong>
  ${match.blocked?'<p>Contains something you avoid.</p>':''}${likes.length?'<p>Looks right: '+esc(likes.join(', '))+'</p>':''}${dislikes.length&&!match.blocked?'<p>Might not suit you: '+esc(dislikes.join(', '))+'</p>':''}
  <button class=chip onclick="rateKnown()">Rate ${left} more to see your score ${icon('right',17)}</button></div>`
 }
 const verdict=match.blocked?'Contains something you avoid':score>=75?'A strong match for you':score>=60?'A good match for you':score>=45?'Could go either way':'Probably not your style'
 const rows=fitRows(r,match)
 // Whole points should add up to the score people see.
 const shown=rows.map(x=>Math.round(x.points)),limited=match.raw<2||match.raw>(match.blocked?39:98)
 const gap=score-50-shown.reduce((a,b)=>a+b,0)
 if(rows.length&&!limited&&gap){
  const largest=rows.reduce((best,x,i)=>Math.abs(x.points)>Math.abs(rows[best].points)?i:best,0)
  shown[largest]+=gap
 }
 const signed=n=>n>0?'+'+n:n<0?'−'+Math.abs(n):'0'
 return `<details class="signal fitExplain"><summary><span class=fitScore><strong>${score}</strong><small>/100</small></span><span class=fitVerdict>${verdict}<small>Scent fit · ${match.confidence.toLowerCase()}</small></span></summary>
 <div class=fitScale role=img aria-label="Scent fit ${score} out of 100, where 50 is neutral"><i style="left:${Math.min(50,score)}%;width:${Math.abs(score-50)}%" class="${score<50?'down':''}"></i><b></b></div>
 <div class=fitEnds aria-hidden=true><span>Not for you</span><span>Neutral</span><span>Love it</span></div>
 <p class=fitLead>Every scent starts at 50</p>
 <ul class=fitRows>${rows.map((x,i)=>`<li><div><strong>${x.title}</strong>${x.text?`<p>${x.text}.</p>`:''}</div><span class="${shown[i]<0?'down':''}">${signed(shown[i])}</span></li>`).join('')||'<li><div><p>Nothing here strongly matches or clashes with your taste yet.</p></div></li>'}</ul>
 ${limited?'<p>Capped at '+score+(match.blocked&&score===39?' because it has something you avoid':'')+'.</p>':''}
</details>`
}

// By hand only. Picks for the day must not change a moment after they appear, which is
// what would happen when the weather loads.
function contextKeys(){
 const current=todayContext()
 const base=new Date().getHours()>=18?['amber','woody','vanilla']:['fresh','citrus','green']
 return [...base,...({Warm:['citrus','fresh','aquatic','green'],Cool:['amber','woody','vanilla','warm spicy'],Rain:['green','woody','aromatic']}[current.weather]||[]),...({Work:['fresh','musky','powdery'],Casual:['citrus','green','fruity'],Evening:['amber','vanilla','woody'],Formal:['leather','woody','floral']}[current.occasion]||[])]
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
// `picksFailed` means today's picks could not load, so Home may show the built-in
// scents. Until then it shows a loading card, never a stand-in that looks personal.
let picksFailed=false,picksRetry
// Put today's picks on Home. If someone is reading further down, or on another slide,
// leave a personal set alone, but always replace the built-in scents or loading card.
function showPicks(){
 if(detail||page!=='Home'||!dailySet.length||document.querySelector('dialog[open]')||!$('#cover'))return
 const personal=deck?.some(id=>dailySet.includes(id))
 if(personal&&(slide||scrollY>=30||deck[0]===dailySet[0]&&deck.length===availablePicks(dailySet).length))return
 deck=null;advance(0)
}
function picksUnavailable(){
 picksFailed=true
 if(!detail&&page==='Home'&&!dailySet.length&&$('#cover')&&!document.querySelector('dialog[open]')){deck=null;advance(0)}
 // One more try by itself. Opening Home tries again too.
 clearTimeout(picksRetry);picksRetry=setTimeout(()=>{if(!dailySet.length&&!detail&&page==='Home')planDaily(false).catch(()=>{})},6000)
}
function invalidatePicks(){
 pickGeneration++
 dailyPending='';dailyKey='';dailySet=[]
 if(detail||page!=='Home'){deck=null;slide=0}
 local.put('daily','null')
}
async function planDaily(retry=true){
 const taste=tasteProfile()
 const exclude=[...excludedPicks()]
 const day=Date.parse(localDay())/86400000
 const seasonal={Spring:'floral',Summer:'citrus',Fall:'woody',Winter:'amber'}
 const hidden=historyList('hiddenPicks'),context=[...new Set([...contextKeys(),seasonal[currentSeason()]])],shelf=state.Shelf.slice(0,150)
 const key=JSON.stringify([discoveryVersion,day,taste,exclude,hidden,context,shelf])
 if(key===dailyKey&&dailySet.length){dailyPending="";return}
 if(key===dailyPending)return
 dailyPending=key
 const generation=++pickGeneration
 try{
 const d=await requestCatalog({mode:'daily',day,taste,exclude,custom:[],hidden,context,shelf,...viewSignals(day)})
 if(generation!==pickGeneration||key!==dailyPending)return
 if(!d.out?.length){if(retry)picksUnavailable();return}
 let records=await Promise.allSettled(d.out.map(loadRow))
 // A dropped connection should not leave someone with one pick for the whole day.
 for(let i=0;i<3&&records.some(x=>x.status==='rejected');i++){
  await new Promise(done=>setTimeout(done,400*i))
  records=await Promise.allSettled(d.out.map(loadRow))
 }
 const complete=records.every(x=>x.status==='fulfilled')
 if(generation!==pickGeneration||key!==dailyPending)return
 const selected=availablePicks(records.filter(x=>x.status==='fulfilled').map(x=>x.value[8])).map(id=>map[id])
 if(!selected.length){if(retry)picksUnavailable();return}
 picksFailed=false
 // An incomplete set is shown, but Home keeps asking for the rest.
 dailySet=selected.map(r=>r[8]);dailyKey=complete?key:''
 if(complete)local.put('daily',JSON.stringify({day,selected,version:discoveryVersion}))
 showPicks()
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
// How well each season's character suits the day. Values run from -1 to 1.
const weatherFit={
 Warm:{Summer:1,Spring:.5,Fall:-.6,Winter:-1},
 Cool:{Winter:1,Fall:.7,Spring:-.4,Summer:-1},
 Rain:{Fall:1,Spring:.4,Winter:.2,Summer:-.7}
}
const oppositeSeason={Spring:'Fall',Summer:'Winter',Fall:'Spring',Winter:'Summer'}
// Accords that help or hurt for an occasion. Work favors quiet and clean.
const occasionFit={
 Work:[/fresh$|citrus|musky|powdery|soapy|aromatic|green|iris|\btea\b/,/sweet|\boud\b|animalic|tobacco|smoky|caramel|leather|warm spicy|cinnamon|honey/],
 Casual:[/citrus|green|fruity|aquatic|marine|fresh$|aromatic|coconut/,/\boud\b|smoky|animalic|incense|tobacco|leather|balsamic|warm spicy/],
 Evening:[/amber|vanilla|sweet|warm spicy|leather|\boud\b|tobacco|\brum\b|cacao|coffee|smoky|animalic|balsamic|patchouli|honey|cinnamon|caramel/,/citrus|aquatic|marine|green|ozonic|fresh$|tropical/],
 Formal:[/woody|iris|leather|aromatic|powdery|earthy|white floral/,/fruity|sweet|aquatic|coconut|caramel/]
}
// From -1 to 1, how well a scent's character suits a kind of weather, or a mix of kinds.
function weatherSuits(r,kind){
 const scores=seasonScores(r),total=scores.reduce((n,x)=>n+x[1],0),fit=typeof kind==='string'?weatherFit[kind]:kind
 return total?scores.reduce((n,[name,v])=>n+v/total*fit[name],0):0
}
// What a day asks for. With the real temperature, 71° is a little warm and 90° is hot, and
// 60° asks for something in between. Rain comes on top of the temperature, so a hot wet day
// never asks for a winter scent. A plain "Warm", from someone's own words, counts in full.
const mildFit={Spring:1,Fall:.8,Summer:.2,Winter:-.2}
function dayWeather({weather,high}){
 if(!Number.isFinite(high))return weatherFit[weather]&&{fit:weatherFit[weather],weight:30}
 const heat=Math.max(-1,Math.min(1,(high-62)/20)),far=Math.abs(heat),wet=weather==='Rain'?.3:0,fit={}
 for(const name of seasons)fit[name]=(1-wet)*(far*weatherFit[heat>0?'Warm':'Cool'][name]+(1-far)*mildFit[name])+wet*weatherFit.Rain[name]
 return {fit,weight:18+12*far}
}
// Points for wearing a scent today, with the reasons people see.
function dayFit(r){
 const ctx=plannedDay||todayContext(),reasons=[]
 const scores=seasonScores(r),total=scores.reduce((n,x)=>n+x[1],0)
 let points=0
 if(total){
  // Real weather beats the calendar, which only nudges.
  const now=currentSeason(),target=dayWeather(ctx)
  const suits=target?weatherSuits(r,target.fit):scores.reduce((n,[name,v])=>n+v/total*(name===now?1:name===oppositeSeason[now]?-1:0),0)
  points+=(target?.weight||12)*suits
  if(suits>.2)reasons.push(target?{Warm:'Suits warm weather',Cool:'Suits cool weather',Rain:'Suits a rainy day'}[ctx.weather]||'Suits a mild day':'Suits '+now.toLowerCase())
 }
 const chosen=occasionFit[ctx.occasion]
 const [good,bad]=chosen||occasionFit[!plannedDay&&new Date().getHours()>=18?'Evening':'Casual']
 // The first accords describe a scent best, so they count most.
 let match=0,mass=0
 r[7].forEach((a,i)=>{const w=1/(1+.5*i);mass+=w;match+=good.test(a)?w:bad.test(a)?-w:0})
 if(mass)match/=mass
 points+=(chosen?20:5)*match
 if(chosen&&match>.2)reasons.push({Work:'Easy to wear at work',Casual:'Good for a casual day',Evening:'Made for evening',Formal:'Dresses up well'}[ctx.occasion])
 // A loud scent is a poor desk neighbor.
 if(ctx.occasion==='Work'&&knownProjection(r[8])==='Strong')points-=8
 return {points,reasons}
}
function contextBonus(r,intensity=projectionTaste()){
 if(excludedByTaste(r,state))return {boost:-100,explanation:'Contains an avoided note or accord'}
 const day=dayFit(r),matches=[...day.reasons]
 const projection=knownProjection(r[8])
 const strength=intensity.get(projection)||0
 const preferred=state.feedback?.[r[8]]?.seasons?.[currentSeason()]
 if(preferred===1)matches.unshift(currentSeason()+' favorite')
 if(strength)matches.push(projection+' projection'+(strength<0?' · less preferred':''))
 const boost=day.points+10*Math.tanh(strength)+(preferred===1?12:0)+(state.prefs.some(a=>r[7].includes(a))?4:0)+(hasNote(notesOf(r),state.lovedNotes)?5:0)
 return {boost,explanation:[...new Set(matches)].slice(0,2).join(' · ')}
}
function bottleStats(id){
 const b=state.inventory[id]||{},count=state.wears.filter(x=>x.id===id).length
 return {perMl:b.size&&b.cost!=null?b.cost/b.size:null,perWear:count&&b.cost!=null?b.cost/count:null}
}
function overlapPercent(r){
 const s=shelfCheck(r)
 if(!s.closest)return null
 return Math.round(100*s.overlap.length/(distinctNotes(map[s.closest]).length+distinctNotes(r).length-s.overlap.length))
}
function compareInsights(rows,pair){
 const a=rows.map(r=>fit(r)),common=seasonOf(rows[0]).filter(v=>seasonOf(rows[1]).includes(v))
 const stars=rows.map(r=>state['rating'+r[8]]||0)
 // Compare like with like: two ratings, or two predictions. Never one of each.
 const known=stars[0]&&stars[1]?stars:!stars[0]&&!stars[1]&&!learning()&&a.every(Boolean)?a.map(x=>x.score):null
 const pick=known&&known[0]!==known[1]?rows[Number(known[1]>known[0])]:null
 return `${pick?`<p class=signal>Closer to your taste · <strong>${esc(pick[0])}</strong></p>`:''}
 ${pair('Scent fit',(r,i)=>stars[i]?'You rated it '+stars[i]+'/5':a[i]?scoreText(a[i].score):'Unrated')}
 ${pair('Closest shelf overlap',r=>overlapPercent(r)==null?'—':overlapPercent(r)+'%')}
 ${pair('Paid per ml',r=>{const n=bottleStats(r[8]).perMl;return n==null?'—':dollars(n)})}
 ${pair('Wear test',r=>{const t=state.trials?.[r[8]];return [t?.hours?t.hours+' h':'',t?.projection].filter(Boolean).join(' · ')})}
 ${common.length?'<p>Shared seasons · '+common.join(' and ')+'</p>':''}`
}
function testPanel(id){
 const t=state.trials?.[id]||{},owned=state.Shelf.includes(id)
 // A bottle they bought no longer needs testing, unless there are notes to keep.
 if(owned?!(t.opening||t.dry||t.hours):!state.Samples.includes(id)&&!t.stage)return ''
 return `<details class=signal><summary>Wear test · ${owned?'Purchased':esc(t.stage||'Sampled')}</summary>
 <form data-test="${id}" onsubmit="recordTrial(event)">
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
 testDraft=null;delete e.target.dataset.edited
 save('Wear test saved');render()
}
function commitTrial(detail,d){
 invalidatePicks()
 if(state.trials?.[detail]?.stage==='Passed'&&d.stage!=='Passed'&&!state['rating'+detail])dropReasons(detail)
 ;(state.trials??={})[detail]={...state.trials?.[detail],...d}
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
 const gap=[shelfGap()].filter(Boolean)
 const tests=Object.keys(state.trials||{}).filter(id=>map[id])
 const today=new Date(),days=new Date(today.getFullYear(),today.getMonth()+1,0).getDate()
 const active=new Set(recent.map(w=>Number(w.day.slice(-2))))
 const ring=Array.from({length:days},(_,i)=>`<path d="M55 5v9" transform="rotate(${i*360/days} 55 55)" class="${active.has(i+1)?'worn':i+1===today.getDate()?'today':''}"/>`).join('')
 const unique=new Set(recent.map(w=>w.id)).size
 const previous=favorite(prev),current=favorite(recent)
 const start=!state.Shelf.length?`<button class=reportAction onclick="go('Add')">Add your first bottle ${icon('right',17)}</button>`:''
 const color=recapData(),poster=color?.now?monthPoster(color):''
 return `<section class="analysis monthly" aria-labelledby=reportTitle>${poster||`<div class=monthCard tabindex="-1">
 <div class=monthTitle><h2 id=reportTitle>${today.toLocaleString('en',{month:'long'})} report</h2><span>${today.getFullYear()}</span></div>
 <div class=monthStats>
 <div><strong>${recent.length}</strong><span>${recent.length===1?'Wear':'Wears'}</span></div>
 <div><strong>${unique}</strong><span>${unique===1?'Scent':'Scents'}</span></div>
 <div class=monthRing><svg aria-hidden=true viewBox="0 0 110 110">${ring}</svg><strong>${active.size}</strong><span>${active.size===1?'Day':'Days'}</span></div>
 </div>
 ${current!=='—'?`<div class=monthLead>${familyArt(current)}<div>Most worn accord<strong>${esc(current)}</strong></div></div>`:!recent.length?`<p>${state.Shelf.length?'Log a wear to see which accords you reach for most.':'Your first wear starts your monthly scent diary.'}</p>`:''}
 ${prev.length?`<p>Last month · ${prev.length} ${prev.length===1?'wear':'wears'}${previous!=='—'?' · '+esc(previous):''}</p>`:''}
 ${recapButton()}${start}</div>`}
 ${(rows=>rows?`<div class=linkCard>${rows}</div>`:'')(`${state.Shelf.length&&gap.length?`<button class=gapLink onclick="go('Discover');season='${gap[0]}';render()"><span>Explore ${gap[0]} scents</span>${icon('right',18)}</button>`:''}${idle.length?`<details><summary>Unworn in 30 days · ${idle.length}</summary>${idle.map(x=>preview(map[x.id],x.reason)).join('')}</details>`:''}${tests.length?`<details><summary>Wear tests · ${tests.length}</summary>${tests.map(id=>preview(map[id],state.trials[id].stage)).join('')}</details>`:''}`)}</section>`
}
// What they told KOLONE, and the notes it can't place. The rest is in tasteLead().
function dna(){
 const mixedNotes=[],prefs=state.prefs
 tasteWeights('',mixedNotes)
 const loved=state.lovedNotes||[],avoided=state.avoidedNotes||[],avoid=state.avoid||[],any=prefs.length||loved.length||avoided.length||avoid.length
 return `<section class="analysis tasteChoices"><div class=row><h2>Your choices</h2>${any?'<button class=link onclick="editCollector()">Edit</button>':''}</div>
 ${any?'':'<p>Pick the accords you love, or tap any note to love or avoid it.</p><button class="chip wide" onclick="editCollector()">Choose your accords</button>'}
 ${prefs.length?`<div class="chips wrap">${prefs.map(f=>`<button class=chip onclick="followNote(this.textContent,true)">${esc(f)}</button>`).join('')}</div>`:''}
 ${loved.length?'<h3>Notes you love</h3><div class=ingredients>'+loved.map(noteTile).join('')+'</div>':''}
 ${avoided.length||avoid.length?`<h3>Kept out of your picks</h3>${avoided.length?'<div class=ingredients>'+avoided.map(noteTile).join('')+'</div>':''}${avoid.length?'<p>'+esc(avoid.join(', '))+'</p>':''}`:''}
 ${mixedNotes.length?`<details><summary>Mixed reactions · ${mixedNotes.length}</summary><p>In scents you liked and scents you didn’t. Tap one to decide.</p><div class=ingredients>${mixedNotes.map(noteTile).join('')}</div></details>`:''}</section>`
}

// These observations describe one bottle. They never change global exclusions.
function feedbackPanel(id,expand=false){
 const stars=state['rating'+id],passed=state.trials?.[id]?.stage==='Passed'
 const f=state.feedback?.[id]||{}
 // Answers they already gave can always be seen and changed.
 if(!stars&&!passed&&!state.Samples.includes(id)&&!f.stages&&!f.seasons)return ''
 const notes=notesOf(map[id])
 const disliked=stars?stars<3:passed
 const chips=(key,items)=>items.map((n,i)=>`<button type=button aria-pressed="${!!f[key]?.includes(n)}" onclick="toggleSignal(this,'${key}',${i})">${key==='reasons'?'':noteArt(n,17)}${esc(n)}</button>`).join('')
 return `<details class="signal impressions" ${expand?'open':''}><summary>Refine my recommendations</summary>
 ${stars===3||(!stars&&!passed)?'':`<h3>${disliked?'What didn’t work?':'What did you like?'}</h3>
 <div class=responses role=group aria-label="Reasons for rating">${chips('reasons',['Blend','Sweetness','Intensity'])}${chips('notes',notes)}</div>
 <div id=projectionFeedback ${f.reasons?.includes('Intensity')?'':'hidden'}>
 <label class=seasonPref>How far did it project?<select onchange="state.feedback[detail].projection=this.value;saveSignal()"><option value="">Unsure</option>${['Intimate','Moderate','Strong'].map(p=>`<option ${knownProjection(id)===p?'selected':''}>${p}</option>`).join('')}</select></label></div>`}
 ${notes.length?`<h3>Which notes stood out?</h3><p>With Blend selected, pick two or more.</p><div class=responses role=group aria-label="Prominent notes">${chips('loud',notes)}</div>`:''}
 ${stageControls(id)}
 <h3>How does it wear by season?</h3>
 <div class=seasonVotes>${seasons.map((name,i)=>`<label>${name}<select onchange="seasonSignal(${i},Number(this.value))">${[[0,'No opinion'],[1,'Love it'],[-1,'Skip it']].map(([v,label])=>`<option value="${v}" ${(f.seasons?.[name]||0)===v?'selected':''}>${label}</option>`).join('')}</select></label>`).join('')}</div>
 <button class=link onclick="clearSignals()">Clear feedback for this scent</button></details>`
}
function stageControls(id){
 const tiers=stageNotes(map[id])
 if(tiers.filter(a=>a.length).length<2)return ''
 const selected=state.feedback?.[id]?.stages||{}
 return '<h3>How did it develop?</h3><p>Rate each part separately, even if your overall rating is different.</p><div class=stageVotes>'+tiers.map((notes,i)=>notes.length?`<div><strong>${wearStages[i]}</strong><small>${notes.slice(0,3).map(esc).join(' · ')}</small><div class=responses role=group aria-label="${wearStages[i]}">${[[1,'Liked'],[-1,'Disliked']].map(([v,label])=>`<button type=button aria-pressed="${selected[i]===v}" onclick="voteStage(this,${i},${v})">${label}</button>`).join('')}</div></div>`:'').join('')+'</div>'
}
function voteStage(button,i,v){
 const f=((state.feedback??={})[detail]??={})
 const votes=f.stages??={}
 if(votes[i]===v)delete votes[i];else votes[i]=v
 for(const b of button.parentElement.children)b.setAttribute('aria-pressed',String(b===button&&votes[i]===v))
 saveSignal()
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
// Why they liked or didn't like a scent only makes sense next to that rating. How it wears
// through the day and the seasons was answered separately, so it stays.
function dropReasons(id){
 const f=state.feedback?.[id]
 if(!f)return
 delete f.notes;delete f.reasons
 if(!Object.values(f).some(v=>v&&Object.keys(v).length))delete state.feedback[id]
}
function changeRating(id,n){
 const key='rating'+id,prev=state[key]
 state[key]=prev===n?0:n
 if(!state[key]||Math.sign((prev||1)-3)!==Math.sign(state[key]-3))dropReasons(id)
 invalidatePicks()
}
function setLean(button,value){
 const on=!state.lean?.includes(value)
 state.lean=[...(state.lean||[]).filter(v=>v!==value),...(on?[value]:[])]
 button.setAttribute('aria-pressed',String(on))
 invalidatePicks();save('Picks updated')
 planDrop().catch(()=>issue('Friday drop'))
}
function useSeason(value){
 state.fitSeason=value;invalidatePicks()
 save('Using '+currentSeason()+' preferences')
 render()
}

function discoveryContext(r){
 const shelf=shelfCheck(r)
 const ctx=todayContext()
 // Speak about the day only once someone has said what it is like.
 const asked=!!(dayWeather(ctx)||occasionFit[ctx.occasion]),reasons=asked?dayFit(r).reasons:[]
 if(!shelf.valid&&!asked)return ''
 const overlap=shelf.closest?Math.round(100*shelf.overlap.length/(distinctNotes(map[shelf.closest]).length+distinctNotes(r).length-shelf.overlap.length)):0
 return `<details class="signal discoveryContext"><summary>How it fits your day &amp; shelf</summary>
 ${shelf.valid?`<h3>Collection fit</h3><p>${shelf.closest?overlap+'% note overlap with '+esc(map[shelf.closest][0]):'No shared notes with your shelf'}.</p>${shelf.newNotes.length?'<p>New to your shelf · '+shelf.newNotes.slice(0,3).map(esc).join(', ')+'</p>':''}`:''}
 ${asked?`<h3>Today</h3><p>${reasons.length?reasons.join('. '):'Not the best fit for today’s weather or occasion'}.</p>`:''}</details>`
}
