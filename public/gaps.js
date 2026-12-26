// What a shelf is missing. One quiet card under the bottles names a season nothing on
// the shelf suits, and shows three scents that would. It never grades the shelf.
const gapWords={Spring:'spring',Summer:'hot days',Fall:'fall',Winter:'cold nights'}
// Generous on purpose. If Home would call a bottle right for cool weather, or it has a
// fair share of a season's character, that season is not missing.
function seasonsCovered(r){
 const scores=seasonScores(r)
 return [...scores.filter(x=>x[1]&&x[1]>=scores[0][1]*.4).map(x=>x[0]),...(weatherSuits(r,'Cool')>.2?['Winter']:[]),...(weatherSuits(r,'Warm')>.2?['Summer']:[])]
}
function shelfGap(){
 const rows=state.Shelf.map(id=>map[id])
 // Too few bottles, or one we know nothing about, and "nothing for" could be wrong.
 if(rows.length<4||rows.some(r=>!r||!seasonOf(r).length))return ''
 const covered=new Set(rows.flatMap(seasonsCovered)),rest=stored('gapRest')||[],now=seasons.indexOf(calendarSeason())
 // This season first, then the ones coming up.
 return seasons.map((_,i)=>seasons[(now+i)%4]).find(s=>!covered.has(s)&&!rest.includes(s))||''
}
const gapKey=season=>[season,lastFriday(),dropFor(),discoveryVersion].join('|')
function savedGap(season=shelfGap()){
 try{
  const g=JSON.parse(local.get('gap'))
  if(!season||g?.key!==gapKey(season))return null
  const rows=g.rows.filter(r=>!state.Shelf.includes(r[8])&&!excludedByTaste(r,state))
  return rows.length?{season,rows}:null
 }catch{return null}
}
let gapBusy=false
async function planGap(){
 const season=shelfGap()
 if(!season||gapBusy||savedGap(season))return
 gapBusy=true
 try{
  // Same picks until Friday, so the card is not different on every visit.
  const d=await requestCatalog({mode:'drop',season,day:Date.parse(lastFriday())/86400000,taste:tasteProfile(),custom:[],hidden:historyList('hiddenPicks'),exclude:[...excludedPicks()],context:[],shelf:state.Shelf.slice(0,150)})
  const rows=(await Promise.allSettled((d.out||[]).map(loadRow))).filter(x=>x.status==='fulfilled').map(x=>x.value)
   // Someone filling a gap wants to go and smell it, so findable scents lead.
   .sort((a,b)=>Number(!!shopEase(b))-Number(!!shopEase(a))).slice(0,3)
  if(rows.length<3)return
  local.put('gap',JSON.stringify({key:gapKey(season),rows}))
  const host=$('#gapCard');if(host)host.outerHTML=gapCard()
 }catch{}finally{gapBusy=false}
}
function gapCard(){
 const g=savedGap()
 if(!g){planGap();return '<div id=gapCard hidden></div>'}
 g.rows.forEach(register)
 return `<section class="signal dropCard" id=gapCard><button onclick="openGap()"><span class=dropBottles aria-hidden=true>${g.rows.map(r=>bottleImage(r[8],r)).join('')}</span><span><strong>Nothing for ${gapWords[g.season]} yet</strong><span class=dropNext>See what would fit</span></span>${icon('right',18)}</button></section>`
}
function openGap(){
 const g=savedGap()
 if(!g||document.querySelector('dialog[open]'))return
 g.rows.forEach(register)
 const words=gapWords[g.season]
 const d=sheet('For '+words,`${g.rows.map(r=>preview(r,seasonReasons(r,g.season).join(' · '))).join('')}<button type=button class="chip wide" data-all>All ${g.season.toLowerCase()} scents</button><button type=button class="link gapRest" data-rest>I don’t need one</button>`,'page')
 d.addEventListener('click',e=>{if(e.target.closest('.scentRow'))d.close()})
 d.querySelector('[data-all]').onclick=()=>{d.close();go('Discover');season=g.season;render()}
 d.querySelector('[data-rest]').onclick=()=>{local.put('gapRest',JSON.stringify([...(stored('gapRest')||[]),g.season]));d.close();const host=$('#gapCard');if(host)host.outerHTML=gapCard()}
}
