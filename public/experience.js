function welcome(){
 if(local.get('welcomed')||state.Shelf.length||state.prefs.length)return ''
 return `<div class="signal invitation"><button onclick="go('Profile');editCollector()"><strong>Find your scent profile</strong><br>Choose the accords you love ${icon('right',15)}</button><button class=circle aria-label="Dismiss" onclick="local.put('welcomed','yes');this.parentElement.remove()">×</button></div>`
}
function settingsPanel(){
 let error;try{error=JSON.parse(local.get('health'))}catch{}
 return `<section class=analysis><h2>Display &amp; feedback</h2>
 <label>Appearance<select onchange="setAppearance(this.value)">${['System','Light','Dark'].map(k=>`<option ${k===(local.get('appearance')||'System')?'selected':''}>${k}</option>`).join('')}</select></label>
 <button type=button class=hapticRow role=switch aria-label="Haptics" aria-checked="${local.get('feedback')==='yes'}" onclick="toggleHaptics(this)"><span>Haptics<small>Tap feedback on supported devices</small></span><i aria-hidden=true></i></button></section>
 <section class=analysis><h2>Recommendations</h2>
 <label class=seasonPref>Season for recommendations<select onchange="useSeason(this.value)"><option value="">Automatic · ${calendarSeason()}</option>${seasons.map(n=>`<option ${state.fitSeason===n?'selected':''}>${n}</option>`).join('')}</select></label>
 </section><section class=analysis><h2>Offline catalog</h2>
 <button id=offlineAction class="chip wide" onclick="prepareOffline(this)">Save catalog for offline search</button>
 <p><span id=offlineStatus role=status></span>Saved shelf records stay on this device. Full details and photos may require a connection.</p>
 <details><summary>Catalog sources</summary><p>Private, noncommercial preview. Original catalog from Martin Carossino’s Fragrantica snapshot. Additional records and note identifiers adapted from <a href="https://www.kaggle.com/datasets/ledecanteur/fragrantica-perfumes" rel=noreferrer>ledecanteur’s September 2026 dataset</a> under <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" rel=noreferrer>CC BY-NC-SA 4.0</a>. Names, tiers and accord lists normalized. Images remain with their respective owners.</p></details>
 <details><summary>Device diagnostics</summary><p>Home rendered in ${Number(local.get('launchMs'))} ms · ${navigator.onLine?'Online':'Offline'}</p>
 <p>${error?esc(error.kind)+' · '+new Date(error.time).toLocaleString():'No local errors recorded.'}</p>
 <p>Diagnostics stay on this device.</p></details></section>`
}
function toggleHaptics(button){
 const on=button.getAttribute('aria-checked')!=='true'
 local.put('feedback',on?'yes':'no')
 button.setAttribute('aria-checked',String(on))
}
function setAppearance(theme){
 local.put('appearance',theme)
 document.documentElement.dataset.theme=theme==='System'?(matchMedia('(prefers-color-scheme: dark)').matches?'Dark' :'Light'):theme
 const chrome=document.querySelector('meta[name=theme-color]')
 if(chrome)chrome.content=document.documentElement.dataset.theme==='Dark'?'#0c1014':'#f6fbff'
}
setAppearance(local.get('appearance')||'System')
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>setAppearance(local.get('appearance')||'System'))
document.addEventListener('click',e=>{
 if(!e.target.closest('button')||local.get('feedback')!=='yes')return
 if(window.webkit?.messageHandlers?.feedback)window.webkit.messageHandlers.feedback.postMessage('tap')
 else navigator.vibrate?.(8)
})
let gesture
document.addEventListener('touchstart',e=>{
 gesture=null
 if(e.touches.length!==1||(!detail&&page!=='Settings')||e.target.closest('dialog,textarea,input,select,.chips,nav'))return
 const {clientX:x,clientY:y}=e.touches[0]
 if(x<45)gesture={x,y}
},{passive:true})
document.addEventListener('touchend',e=>{
 const t=e.changedTouches[0]
 if(gesture&&(detail||page==='Settings')&&t.clientX-gesture.x>90&&Math.abs(t.clientY-gesture.y)<45)back()
 gesture=null
},{passive:true})
document.addEventListener('touchcancel',()=>gesture=null)
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>issue('Offline storage unavailable'))
const offlineName='kolone.catalog.v1'
async function checkOffline(){
 const label=$('#offlineStatus'),button=$('#offlineAction')
 if(!label||!button)return
 try{
 const cached=await caches.match('/data/index.json',{cacheName:offlineName})
 if(!label.isConnected||button.disabled)return
 label.textContent=cached?(Number(local.get('offlineCount'))===scentCounts.size?'Offline search ready. ':'Refresh for the latest fragrances. '):local.get('offlineDate')?'Download again for offline search. ':''
 button.textContent=cached?'Refresh offline catalog':'Save catalog for offline search'
 }catch{label.textContent='Offline storage unavailable. '}
}
async function prepareOffline(button){
 button.disabled=true;button.textContent='Saving catalog…'
 try{
 if(!navigator.serviceWorker?.controller)throw Error()
 const r=await fetch('/data/index.json',{cache:'reload'})
 if(!r.ok||r.redirected||!r.headers.get('content-type')?.includes('application/json'))throw Error()
 const [words,rows]=await r.clone().json()
 if(!Array.isArray(words)||!Array.isArray(rows)||!rows.length)throw Error()
 const cache=await caches.open(offlineName)
 await cache.put('/data/index.json',r)
 closeOffline();local.put('offlineCount',String(rows.length));local.put('offlineDate',new Date().toLocaleDateString())
 if(button.isConnected)$('#offlineStatus').textContent=rows.length.toLocaleString()+' fragrances saved. '
 button.textContent='Refresh offline catalog'
 }catch{button.textContent='Offline unavailable · Retry'}
 finally{button.disabled=false}
}
const photoNames=new Set(['coffee','grapefruit','jasmine','lavender','lemon'])
function setNotePreference(button,label,key){
 const other=key==='lovedNotes'?'avoidedNotes':'lovedNotes'
 const active=!state[key]?.includes(label)
 state[other]=(state[other]||[]).filter(v=>v!==label)
 state[key]=(state[key]||[]).filter(v=>v!==label)
 if(active)state[key].push(label)
 const group=button.parentElement
 for(const el of group.querySelectorAll('button'))el.setAttribute('aria-pressed',String(active&&el===button))
 dailySet=[];dailyKey='';dailyPending='';deck=null
 local.put('daily','null')
 save(active?(key==='lovedNotes'?'Favorite note added':'Note excluded from picks'):'Note preference cleared')
}
function noteLens(label){
 const d=document.createElement('dialog')
 d.className='lens';d.setAttribute('aria-label',label)
 const owned=state.Shelf.filter(id=>map[id]&&notesOf(map[id]).includes(label))
 const count=owned.length
 const caption=!state.Shelf.length?'Your shelf is empty':!count?'Not on your shelf yet':`In ${count} of your ${state.Shelf.length} ${state.Shelf.length===1?'bottle':'bottles'}`
 d.innerHTML=`<div class=lensHead><div class=lensArt>${noteArt(label,42)}</div>
 <div><h2>${esc(label)}</h2><p>${caption}</p></div>
 <button class=circle aria-label="Close" onclick="this.closest('dialog').close()"><svg width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 4L14 14M14 4L4 14"/></svg></button></div>
 <div class="duo noteChoice" role=group aria-label="Note preference"><button class=chip aria-pressed="${!!state.lovedNotes?.includes(label)}">${icon('heart',17)}Love</button><button class=chip aria-pressed="${!!state.avoidedNotes?.includes(label)}"><svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="M4 4L16 16"/></svg>Avoid</button></div>
 ${count?'<div class=lensList>'+owned.slice(0,3).map(id=>`<button class=noteLink onclick="this.closest('dialog').close();openItem('${id}')"><span>${esc(map[id][0])}</span>${icon('right',18)}</button>`).join('')+'</div>':''}
 <button class="pill wide">Explore this note ${icon('right',18)}</button>`
 let changed=false
 d.querySelectorAll('.noteChoice button').forEach((b,i)=>b.onclick=()=>{changed=true;setNotePreference(b,label,i?'avoidedNotes':'lovedNotes')})
 const origin=detail
 d.querySelector('.pill').onclick=()=>{d.close();followNote(label,false,label)}
 document.body.append(d);d.onclose=()=>{
 d.remove()
 if(!changed||origin!==detail)return
 if(detail&&map[detail]){
  const target=$('#studio')
  if(target){$('.fitExplain')?.remove();target.insertAdjacentHTML('beforebegin',fitCard(map[detail]))}
 }else if(!detail&&page==='Profile')render()
 };d.showModal()
}
