function tasteWeights(except=''){
 const values=new Map(),put=(k,v)=>values.set(k,(values.get(k)||0)+v)
 const wears=new Map(ranking(state.wears.map(w=>w.id)))
 for(const id of new Set([...state.Shelf,...state.Samples,...state.Wishlist,...ratedIds(),...wears.keys(),...Object.keys(state.trials||{})])){
  const r=map[id];if(!r||id===except)continue
  const stars=state['rating'+id]
  const points=state.trials?.[id]?.stage==='Passed'?-4:stars?(stars-3)*2:state.Shelf.includes(id)?1.4:0.5
  const weight=points+(points<0?0:Math.min(3,Math.log2(1+(wears.get(id)||0))))
  r[7].forEach(a=>put('a'+a,weight))
  notesOf(r).forEach(n=>put('n'+n,weight))
 }
 for(const a of state.prefs)put('a'+a,7)
 for(const a of state.avoid||[])values.set('a'+a,-12)
 return values
}
function fit(r,weights=tasteWeights(r[8])){
 const keys=[...r[7].map(x=>'a'+x),...notesOf(r).map(x=>'n'+x)]
 const hits=keys.filter(x=>weights.get(x)).sort((a,b)=>Math.abs(weights.get(b))-Math.abs(weights.get(a)))
 if(!hits.length)return null
 const total=hits.reduce((sum,k)=>sum+Math.max(-12,Math.min(8,weights.get(k))),0)
 const score=Math.round(50+48*Math.tanh(total/(12+keys.length*1.6)))
 return {score,why:[...new Set(hits.slice(0,3).map(k=>(weights.get(k)<0?'Less of ':'')+k.slice(1)))].join(' · ')}
}
function fitCard(r){
 const match=fit(r)
 return match?`<details class="signal"><summary><strong>${match.score}/100</strong> Scent fit</summary><p>${esc(match.why)}</p><p>Estimated from shared notes and accords in your preferences, ratings and wears. This score excludes this fragrance itself.</p></details>`:''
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
async function requestCatalog(payload){
 try{
 const result=await fetch('/api/catalog',{method:'POST',headers:apiHeaders,body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)})
 if(!result.ok)throw Error()
 return await result.json()
 }catch{
 return new Promise(resolve=>{
 let w
 try{w=new Worker('search.js')}catch{return resolve({error:true})}
 const finish=data=>{clearTimeout(deadline);w.terminate();resolve(data)}
 const deadline=setTimeout(()=>finish({error:true}),16000)
 w.onmessage=e=>finish(e.data);w.onerror=()=>finish({error:true});w.postMessage(payload)
 })
 }
}
let dailyKey='',dailySet=[],dailyPending=''
async function planDaily(){
 const weights=[...tasteWeights()].sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,150)
 const exclude=[...state.Shelf,...state.Samples,...ratedIds().filter(id=>state['rating'+id]<3),...Object.keys(state.trials||{}).filter(id=>state.trials[id].stage==='Passed')]
 const day=Date.parse(localDay())/86400000,key=JSON.stringify([day,weights,exclude])
 if(key===dailyKey||key===dailyPending)return
 dailyPending=key
 try{
 const d=await requestCatalog({mode:'daily',day,weights,exclude,custom:[]})
 if(!d.out?.length)return
 const records=await Promise.allSettled(d.out.map(loadRow))
 if(key!==dailyPending)return
 const selected=records.filter(x=>x.status==='fulfilled').map(x=>x.value).filter(r=>!state.Shelf.includes(r[8])&&!state.Samples.includes(r[8]))
 if(!selected.length)return
 dailySet=selected.map(r=>r[8]);dailyKey=key
 local.put('daily',JSON.stringify({day,selected}))
 if(!detail&&page==='Home'&&!slide&&scrollY<30&&!document.querySelector('dialog[open]')){
  deck=null;advance(0)
 }
 }finally{if(dailyPending===key)dailyPending=''}
}
function contextBonus(r){
 const matches=contextKeys().filter(v=>r[7].some(a=>a.includes(v)))
 return {boost:matches.length*4,explanation:[...new Set(matches)].slice(0,2).join(' · ')}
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
 ${owned?'':`<label>Decision<select name=stage>${['Sampled','Testing','Purchased','Passed'].map(v=>`<option ${v===t.stage?'selected':''}>${v}</option>`).join('')}</select></label>`}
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
 ;(state.trials??={})[detail]=d
 if(d.stage==='Purchased'&&!state.Shelf.includes(detail))setCollection(state,'Shelf',detail)
 if(d.stage==='Passed'){state.Samples=state.Samples.filter(x=>x!==detail);state.Wishlist=state.Wishlist.filter(x=>x!==detail)}
 if(['Sampled','Testing'].includes(d.stage)&&!state.Samples.includes(detail))state.Samples.unshift(detail)
 save('Wear test saved');render()
}
function monthlyReport(){
 const month=localDay().slice(0,7),recent=state.wears.filter(w=>w.day.startsWith(month))
 const last=new Date();last.setDate(1);last.setMonth(last.getMonth()-1)
 const prev=state.wears.filter(w=>w.day.startsWith(localDay(last).slice(0,7)))
 const favorite=items=>ranking(items.flatMap(w=>map[w.id]?.[7]||[]))[0]?.[0]||'—'
 const idle=rotationOptions().filter(v=>v.days==null||v.days>=30)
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
 const picks=weights.filter(x=>x[1]>0).slice(0,4)
 const avoid=weights.filter(x=>x[1]<0).reverse().slice(0,3)
 return `<section class=analysis><div class=row><h2>Scent DNA</h2><button class=link onclick="editCollector()">Tune</button></div>
 <p>${picks.length?'Notes your ratings, shelf and wear history favor':'Choose favorite accords or rate a few scents to build your profile.'}</p>
 <div class=ingredients>${picks.map(([k])=>noteTile(k.slice(1))).join('')}</div>
 ${avoid.length?'<p>Lower rated · '+esc(avoid.map(([k])=>k.slice(1)).join(', '))+'</p>':''}
 ${state.avoid?.length?'<p>Show less · '+esc(state.avoid.join(', '))+'</p>':''}</section>`
}
