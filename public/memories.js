// Scent memories. A wear can carry one line about the day. A year later, Home brings it
// back. Everyone can write and read them. A memory is never locked, even after someone
// leaves Premium. It is saved as `memo` on the wear, inside the normal collection.
const memoLimit=240
const memoText=text=>String(text??'').replace(/\s+/g,' ').trim().slice(0,memoLimit)

function openMemory(i){
 const wear=state.wears[i]
 if(!wear)return
 const d=sheet(wear.memo?'Your memory':'Add a memory',`<p>${esc(wear.name)} · ${esc(dayLabel(wear.day))}</p><textarea rows=4 maxlength=${memoLimit} aria-label="Your memory" placeholder="Where were you? Who were you with?">${esc(wear.memo||'')}</textarea><button type=button class="pill wide" data-save>Save</button>${wear.memo?'<button type=button class="chip wide" data-clear>Remove</button>':''}`)
 d.classList.add('premiumSheet','memory')
 const keep=text=>{
  // Find it again by scent and day, in case the diary changed while this was open.
  const now=state.wears.find(w=>w.id===wear.id&&w.day===wear.day)
  d.close()
  if(!now)return
  if(text)now.memo=text
  else delete now.memo
  save(text?'Memory saved':'Memory removed')
  if(page==='Profile'&&!detail)render()
 }
 d.querySelector('[data-save]').onclick=()=>keep(memoText(d.querySelector('textarea').value))
 const clear=d.querySelector('[data-clear]')
 if(clear)clear.onclick=()=>keep('')
}
// The line under a wear in the diary.
const memoLine=(wear,i)=>premiumVisible()?`<button type=button class=memoLine onclick="openMemory(${i})">${wear.memo?esc(wear.memo):'Add a memory'}</button>`:''
// The most recent earlier year that has a memory on this date.
function memoryToday(today=localDay()){
 return state.wears.filter(w=>w.memo&&w.day<today&&w.day.slice(5)===today.slice(5)&&w.day.slice(0,4)<today.slice(0,4)).sort((a,b)=>b.day.localeCompare(a.day))[0]||null
}
function memoryCard(){
 const w=premiumVisible()&&memoryToday()
 if(!w)return ''
 const years=Number(localDay().slice(0,4))-Number(w.day.slice(0,4))
 // No photo when the card above already shows this bottle.
 const options=rotationOptions(),shown=wearingNow()?.id??options[rotationIndex%options.length]?.id
 const when=(years===1?'A year':years+' years')+' ago today',known=map[w.id]
 const line=`${known&&w.id!==shown?bottleImage(w.id,known):''}<span><strong>${esc(w.name)}</strong> ${when}</span>`
 // Their words are the picture, so they sit on the page in large type, with no box.
 return `<section class=memoryCard aria-label="${when}"><p class="${w.memo.length>150?'long':w.memo.length>80?'medium':''}">${esc(w.memo)}</p>${known?`<button type=button onclick="openItem('${w.id}')">${line}</button>`:`<div>${line}</div>`}</section>`
}
