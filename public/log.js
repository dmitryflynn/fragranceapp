// The quick logger behind the plus button. Tap plus, tap a bottle, done. It opens over
// any screen, and yesterday or any earlier day can be filled in.

// What this person is most likely wearing, first. Today's suggestion leads, then the
// bottles they reach for, with older wears counting less. The rest keep shelf order.
function likelyWears(today=localDay()){
 const ids=[...new Set([...state.Shelf,...state.Samples])].filter(id=>map[id]),score=new Map()
 for(const w of state.wears){
  const age=Math.max(0,(Date.parse(today)-Date.parse(w.day))/86400000)
  score.set(w.id,(score.get(w.id)||0)+Math.pow(.5,age/30))
 }
 const pick=rotationOptions(today)[0]
 return ids.sort((a,b)=>Number(b===pick?.id)-Number(a===pick?.id)||(score.get(b)||0)-(score.get(a)||0))
}
function openLogger(){
 if(document.querySelector('dialog[open]'))return
 const ids=likelyWears()
 // Nothing to wear yet, so go straight to adding the first one.
 if(!ids.length)return go('Add')
 // `ago` is how far back the chosen day is, or null for a date picked by hand.
 let day=localDay(),ago=0,changed=false,query=''
 const d=sheet('What are you wearing?',`<div class=profileTabs role=group aria-label=Day><button type=button data-ago=0 aria-pressed=true>Today</button><button type=button data-ago=1 aria-pressed=false>Yesterday</button><button type=button data-other aria-pressed=false>Earlier</button></div>
 <input type=date class=logDate aria-label="Which day" max="${dayBefore(day)}" hidden>
 ${ids.length>12?'<input type=search class=logSearch aria-label="Search your bottles" placeholder="Search your bottles" autocomplete=off>':''}
 <div class=logGrid></div><button type=button class="chip wide" data-new>Add a new fragrance</button>`)
 d.classList.add('logger')
 const grid=d.querySelector('.logGrid')
 const worn=id=>state.wears.some(w=>w.id===id&&w.day===day)
 const draw=()=>{
  const found=ids.filter(id=>query.split(/\s+/).every(k=>norm(map[id][0]+' '+map[id][1]).includes(norm(k))))
  grid.innerHTML=found.map(id=>`<button type=button data-id="${id}" aria-pressed="${worn(id)}" aria-label="${esc(map[id][0]+' by '+map[id][1])}">${bottleImage(id,map[id]).replace(/\/(768|384)\?/,'/128?')}<span>${esc(map[id][0])}</span></button>`).join('')||'<p class=muted>No matches.</p>'
 }
 d.querySelector('.profileTabs').onclick=e=>{
  const button=e.target.closest('button'),date=d.querySelector('.logDate')
  if(!button)return
  const other='other' in button.dataset
  date.hidden=!other
  if(other)date.value||=dayBefore(localDay(),2)
  ago=other?null:Number(button.dataset.ago)
  day=other?date.value:dayBefore(localDay(),ago)
  for(const b of d.querySelectorAll('.profileTabs button'))b.setAttribute('aria-pressed',String(b===button))
  retitle()
 }
 const retitle=()=>{
  d.querySelector('h2').textContent=day===localDay()?'What are you wearing?':'What did you wear?'
  for(const b of grid.querySelectorAll('button'))b.setAttribute('aria-pressed',String(worn(b.dataset.id)))
 }
 // A cleared or future date is ignored, so a wear can't land on a day that never was.
 d.querySelector('.logDate').onchange=e=>{const v=e.target.value;if(/^\d{4}-\d\d-\d\d$/.test(v)&&v>'1950'&&v<localDay())day=v;else e.target.value=day;retitle()}
 const search=d.querySelector('.logSearch')
 if(search)search.oninput=()=>{query=search.value.trim();draw()}
 grid.onclick=e=>{
  const tile=e.target.closest('button')
  if(!tile)return
  const id=tile.dataset.id
  // Midnight may have passed since this opened. "Today" means the day of the tap.
  if(ago!==null&&day!==dayBefore(localDay(),ago)){
   const marked=worn(id);day=dayBefore(localDay(),ago);retitle()
   if(marked!==worn(id))return
  }
  const today=day===localDay()
  // Close first when it is today, because the wear moment takes over the screen.
  if(today&&!worn(id)){d.close();return logWear(id)}
  logWear(id,day);changed=true
  tile.setAttribute('aria-pressed',String(worn(id)))
 }
 d.querySelector('[data-new]').onclick=()=>{d.close();customSearch=null;customName='';go('Add')}
 // Yesterday’s wear brings its "How was it?" question to Home.
 d.addEventListener('close',()=>{if(changed&&page==='Home'&&!detail)render()})
 draw()
}
