
let storeSort='Recent',storeQuery='',rotationIndex=0
const dollars=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n)
// Reminders ask "what if it is cool tomorrow?" by setting this for one call.
let plannedDay=null
// Sum of nightly answers per scent, newest first in weight. An answer given in the
// same kind of weather says more about a day like this one.
function wearMoods(weather=''){
 const out=new Map(),today=Date.parse(localDay())
 for(const w of state.wears||[]){
  if(!w.feel)continue
  const age=Math.max(0,(today-Date.parse(w.day))/86400000)
  out.set(w.id,(out.get(w.id)||0)+w.feel*Math.pow(.5,age/120)*(weather&&w.weather===weather?1.6:1))
 }
 return out
}
function rotationOptions(today=localDay()){
 const intensity=typeof projectionTaste==='function'?projectionTaste():new Map()
 const vote=id=>state.feedback?.[id]?.seasons?.[currentSeason()]
 const last=new Map()
 for(const x of state.wears)if(!last.has(x.id)||last.get(x.id)<x.day)last.set(x.id,x.day)
 const moods=wearMoods(plannedDay?.weather||(state.context?.date===localDay()?state.context.weather:''))
 return state.Shelf.filter(id=>map[id]&&!excludedByTaste(map[id],state)&&state.inventory[id]?.left!==0&&vote(id)!==-1&&(vote(id)===1||(state['rating'+id]||3)>=3))
 .map(id=>{
 const date=last.get(id),days=date?Math.round((Date.parse(today)-Date.parse(date))/86400000):null
 const match=map[id][7].filter(v=>state.prefs.includes(v))
 const ctx=typeof contextBonus==="function"?contextBonus(map[id],intensity):{boost:0,explanation:""}
 const reason=days===0?'Worn today':days===null?'No wears logged':days===1?'Worn yesterday':`Last worn ${days} days ago`
 return {id,reason:[reason,...new Set([...(ctx.explanation?ctx.explanation.split(' · '):[]),...match])].slice(0,3).join(' · '),days,points:ctx.boost+Math.max(-12,Math.min(8,4*(moods.get(id)||0)))+(days===null?10:10*(1-Math.exp(-days/10)))+Math.min(2,match.length)*2+4*((state['rating'+id]||3)-3)}
 }).sort((a,b)=>Number(a.days===0)-Number(b.days===0)||b.points-a.points)
}
function rotationCard(){
 const wearing=wearingCard()
 if(wearing)return wearing
 const items=rotationOptions()
 if(!items.length)return ''
 const done=items.filter(x=>x.days===0)
 const {id,days,reason}=items[rotationIndex%items.length],r=map[id]
 return `<section id=rotation><div class=row><small>From your shelf</small>${items.length>1?`<button class="link anotherPick" onclick="rotationIndex++;updateRotation()">Another pick ${icon('again',15)}</button>`:''}</div>
 <h2>What to wear</h2>${contextPicker()}<button class=rotpick onclick="openItem('${id}')">${bottleImage(id,r)}<span>${scentRef(r)}<p>${esc(reason)}</p></span></button>
 <button class="pill wide" onclick="logWear('${id}')">${days===0?'Worn today · Undo':'Wear today'}</button>
 ${done.length&&days!==0?`<button class=logged onclick="go('Profile')">Worn today · ${done.map(x=>inlineScent(map[x.id])).join(', ')} ${icon('right',18)}</button>`:''}${askLine()}</section>`
}
// The card is missing until the first bottle is on the shelf, so there may be nothing to replace.
function updateRotation(){ const card=$('#rotation');if(card)card.outerHTML=rotationCard() }
function inventoryControls(){
 const owned=state.Shelf.includes(detail),sample=state.Samples.includes(detail),b=state.inventory[detail]||{}
 const count=state.wears.filter(x=>x.id===detail).length
 if(!owned)return `<div id=inventory>${sample?`<p class=muted>${count} ${count===1?'wear':'wears'} logged</p>`:''}</div>`
 const summary=[b.size?b.size+' ml':'',b.left!=null?b.left+'% left':'',b.cost!=null?dollars(b.cost):'',count?count+(count===1?' wear':' wears'):''].filter(Boolean)
 return `<section id=inventory><button class=houseLink onclick="$('#bottleForm').showModal()">My bottle · ${summary.length?'Edit':'Add details'} ${icon('right',16)}</button><p class=muted>${esc([...summary,bottleSummary(detail)].filter(Boolean).join(' · '))}</p>
 <dialog id=bottleForm><form onsubmit="saveBottle(event)"><div class=row><h2>My bottle</h2><button type=button class=circle aria-label="Cancel" onclick="$('#bottleForm').close()">${icon('close',18)}</button></div>
 <div class=dialogScent>${scentRef(map[detail])}</div>
 <label>Size (ml)<input name=sizeMl type=number min=.01 max=100000 step=.01 inputmode=decimal placeholder="100" value="${b.size??''}"></label>
 <label>Remaining (%)<input name=left type=number min=0 max=100 step=1 inputmode=numeric placeholder="100" value="${b.left??''}"></label>
 <label>Amount paid (USD)<input name=cost type=number min=0 max=10000000 step=.01 inputmode=decimal placeholder="Optional" value="${b.cost??''}"></label>
 <button class="pill wide">Save bottle</button><button class=removeBottle type=button onclick="toggle('Shelf',detail)">Remove from shelf</button></form></dialog></section>`
}
// The form lives in My log, so open that first.
function editBottle(){
 const tab=[...document.querySelectorAll('.fragranceTabs button')].find(b=>b.textContent==='My log')
 if(tab)switchDetail(tab)
 $('#bottleForm')?.showModal()
}
function saveBottle(e){
 e.preventDefault()
 const data=new FormData(e.target)
 const value=k=>data.get(k)===''?null:Number(data.get(k))
 state.inventory[detail]={size:value('sizeMl'),left:value('left'),cost:value('cost')}
 save('Bottle saved');$('#bottleForm').close();$('#inventory').outerHTML=inventoryControls()
}
function storeGrid(){
 const ids=state[page],priced=ids.map(i=>state.inventory[i]?.cost).filter(n=>n!=null)
 const summary=page==='Shelf'&&priced.length?`<p class=ledger>${dollars(priced.reduce((a,b)=>a+b,0))} paid · ${priced.length} of ${ids.length} priced</p>`:''
 // A search bar over six bottles only gets in the way.
 return `${summary}${ids.length>6?`<div class=sortbar><input type=search aria-label="Search collection" placeholder="Search ${page.toLowerCase()}" value="${esc(storeQuery)}" oninput="storeQuery=this.value;refreshGrid()"><select aria-label="Sort collection" onchange="storeSort=this.value;refreshGrid()">${['Recent','Most worn','Least worn','Top rated','A–Z'].map(v=>`<option ${storeSort===v?'selected':''}>${v}</option>`).join('')}</select></div>`:''}<div class="grid bottles" id=storeItems>${storeItems()}</div>`
}
function refreshGrid(){$('#storeItems').innerHTML=storeItems()}
function storeItems(){
 const counts=new Map(ranking(state.wears.map(x=>x.id)))
 const ids=state[page].filter(id=>map[id]&&storeQuery.trim().split(/\s+/).every(key=>norm([...map[id].slice(0,6),...map[id][7]].join(' ')).includes(norm(key))))
 const wears=id=>counts.get(id)||0
 if(storeSort==='Most worn'||storeSort==='Least worn')ids.sort((a,b)=>(wears(a)-wears(b))*(storeSort==='Most worn'?-1:1))
 if(storeSort==='Top rated')ids.sort((a,b)=>(state['rating'+b]||0)-(state['rating'+a]||0))
 if(storeSort==='A–Z')ids.sort((a,b)=>map[a][0].localeCompare(map[b][0]))
 return ids.map(id=>{
 const b=state.inventory[id]||{}
 const meta=[page==='Samples'?(state.trials?.[id]?.stage||'').replace('Sampled',''):"",page==='Shelf'&&b.left!=null?b.left+'% left':'',wears(id)?wears(id)+' wear'+(wears(id)===1?'':'s'):page==='Shelf'?'Not worn yet':'',state['rating'+id]?'★ '+state['rating'+id]:''].filter(Boolean)
 return `<div class=ownedItem>${card(id)}${meta.length?`<p>${esc(meta.join(' · '))}</p>`:''}</div>`
 }).join('')||'<p class=muted>No matching fragrances.</p>'
}

function editorialPenalty(id){
 const stars=state['rating'+id]
 return (stars&&stars<3?8:0)+(state.wears.some(x=>x.id===id&&x.day===localDay())?4:0)+(state.Shelf.includes(id)?2:state.Samples.includes(id)?1:0)
}
