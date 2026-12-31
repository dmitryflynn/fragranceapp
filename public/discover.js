// Discover opens with something to look at: picks for this person, notes on the
// rise and brands worth a visit. Searching or filtering swaps in the result list.
// "All" shows the whole catalog, which used to be the first thing on this page.
let browseAll=false
const onLanding=()=>page==='Discover'&&!detail&&!compareId&&!browseAll&&!Object.values(currentFilter()).some(Boolean)

// Everything the page needs, kept for the visit. Coming back from a scent then
// draws at once and can return to the same scroll position.
let discoverKept={key:'',picks:[],why:{}},notesKept=null
function discoverKey(){
 return JSON.stringify([localDay(),tasteProfile(),state.Shelf,state.Wishlist,state.Samples,historyList('hiddenPicks'),dailySet])
}
const hasTaste=t=>!!(t.weights.length||t.loves.length||t.examples.length||t.stages.length)
// Personal picks need an opinion to work from. Until then, offer scents that are
// easy to find in a shop, and say so instead of calling them personal.
async function discoverPicks(){
 const key=discoverKey()
 if(discoverKept.key===key)return discoverKept
 const taste=tasteProfile(),mine=[...new Set([...state.Shelf,...state.Wishlist,...state.Samples])]
 let rows=[],why={},personal=false
 if(hasTaste(taste)){
  const d=await requestCatalog({mode:'taste',taste,shelf:state.Shelf.slice(0,150),custom:[],hidden:historyList('hiddenPicks'),exclude:[...new Set([...mine,...dailySet,...excludedPicks()])]})
  if(d.error)throw Error('picks')
  rows=d.out.map(x=>x.r);personal=rows.length>0
  for(const x of d.out)why[x.r[8]]=[learning()?'':x.score+'/100',x.like&&state['rating'+x.like]>=4&&map[x.like]?'Like '+map[x.like][0]:[...new Set(x.shared)][0]].filter(Boolean).join(' · ')
 }
 if(!rows.length){
  const skip=new Set([...mine,...excludedPicks(),...historyList('hiddenPicks')])
  const day=Date.parse(localDay())/86400000
  const pool=familiarScents.filter(([id,,,audience])=>!skip.has(id)&&leanPenalty(state.lean,audience)<14),from=pool.length?day*6%pool.length:0
  rows=(await Promise.allSettled([...pool.slice(from),...pool.slice(0,from)].slice(0,6).map(([id])=>loadRow(id)))).filter(x=>x.status==='fulfilled').map(x=>x.value)
  if(!rows.length)throw Error('picks')
 }
 rows.forEach(r=>map[r[8]]||register(r))
 return discoverKept={key,picks:rows.map(r=>r[8]),why,personal}
}
async function risingNotes(){
 if(notesKept)return notesKept
 const d=await requestCatalog({mode:'trends',custom:[]})
 if(d.error||!Array.isArray(d.out))throw Error('notes')
 return notesKept=d.out
}
// Followed houses first, then houses of scents they rated well, then well-known ones.
function discoverHouses(){
 const liked=ratedIds().filter(id=>state['rating'+id]>=4&&map[id]).map(id=>map[id][1])
 return [...new Set([...(state.houses||[]),...liked,...familiarScents.map(x=>x[2])])].filter(name=>markSource(name)).slice(0,9)
}
// The first pick gets the page to itself, on the water. The rest follow in a row.
function leadPick(id,why=''){
 const r=map[id]
 return `<section class=leadPick>${wearPhoto(id)}${heart(id)}<button class=leadName onclick="openItem('${id}')">${brandRef(r[1])}${scentTitle(r[0],r[1])}<p>${esc([why,...r[7].slice(0,2)].filter((x,i,all)=>x&&!all.slice(0,i).some(y=>y.includes(x))).join(' · '))}</p></button></section>`
}
function landingPicks(d){
 const [lead,...rest]=d.picks.filter(id=>map[id])
 return `<h2 class=section>${d.personal?'Picks for you':'Good places to start'}</h2>${lead?leadPick(lead,d.why[lead]):''}<div class="grid rail">${rest.map(id=>card(id,false,d.why[id])).join('')}</div>
 ${d.personal?'':'<button class="chip wide" onclick="rateKnown()">Rate scents you know</button>'}`
}
function landingNotes(notes){
 const skip=new Set((state.avoidedNotes||[]).map(canonicalNote)),shown=notes.filter(n=>!skip.has(canonicalNote(n)))
 return shown.length?`<h2 class=section>Notes on the rise</h2><p class=muted>Showing up more in new releases</p><div class="ingredients noteRail">${shown.slice(0,8).map(n=>`<button class=ingredient data-note="${esc(n)}" onclick="followNote(this.dataset.note,false,this.dataset.note)">${noteArt(n)}<span>${esc(n)}</span></button>`).join('')}</div>`:''
}
function landingHouses(){
 brandsSoon(discoverHouses())
 return `<div class="sectionHead section"><h2>Brands</h2><button class=link onclick="brandDirectory()">See all</button></div><div class=houseGrid>${discoverHouses().map(name=>`<button data-house="${esc(name)}" aria-label="${esc(tidyName(name))}" onclick="visitHouse(this.dataset.house)">${wordmark(name)}</button>`).join('')}</div>`
}
const waiting='<div class=skeleton role=status aria-label="Loading"></div>'
function showLanding(host){
 const ready=discoverKept.key===discoverKey()
 host.innerHTML=`<section id=landingPicks>${ready?landingPicks(discoverKept):waiting}</section><section id=landingNotes>${notesKept?landingNotes(notesKept):''}</section><section>${landingHouses()}</section>
 <button class="chip wide" onclick="showEverything()">Browse all fragrances ${icon('right',16)}</button>`
 if(offset){scrollTo(0,offset);offset=0}
 // Each part loads by itself, so a slow one never hides the others.
 if(!ready)discoverPicks().then(d=>{const el=$('#landingPicks');if(el&&host.contains(el))el.innerHTML=landingPicks(d)})
  .catch(()=>{const el=$('#landingPicks');if(el&&host.contains(el))el.innerHTML='<button class="chip wide" onclick="results()">Retry picks</button>'})
 if(!notesKept)risingNotes().then(n=>{const el=$('#landingNotes');if(el&&host.contains(el))el.innerHTML=landingNotes(n)}).catch(()=>{})
}
function showEverything(){browseAll=true;limit=30;render();scrollTo(0,0)}
