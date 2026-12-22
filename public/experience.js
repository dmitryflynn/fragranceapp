function welcome(){
 if(local.get('welcomed')||state.Shelf.length||state.prefs.length)return ''
 return `<div class="signal invitation"><button onclick="go('Profile');editCollector()"><strong>Find your scent profile</strong><br>Choose the accords you love ${icon('right',15)}</button><button class=circle aria-label="Dismiss" onclick="local.put('welcomed','yes');this.parentElement.remove()">×</button></div>`
}
function settingsPanel(){
 let error;try{error=JSON.parse(local.get('health'))}catch{}
 return `<section class=analysis><h2>App settings</h2>
 <label>Appearance<select onchange="setAppearance(this.value)">${['System','Light','Dark'].map(k=>`<option ${k===(local.get('appearance')||'System')?'selected':''}>${k}</option>`).join('')}</select></label>
 <label><input type=checkbox ${local.get('feedback')==='yes'?'checked':''} onchange="local.put('feedback',this.checked?'yes':'no')"> Haptics on supported devices</label>
 <button class="chip wide" onclick="prepareOffline(this)">Save catalog for offline search</button>
 <p>${local.get('offlineDate')?'Catalog saved '+esc(local.get('offlineDate'))+'. ':''}Saved shelf records stay on this device. Full details and photos may require a connection.</p>
 <details><summary>Device diagnostics</summary><p>Home rendered in ${Number(local.get('launchMs'))} ms · ${navigator.onLine?'Online':'Offline'}</p>
 <p>${error?esc(error.kind)+' · '+new Date(error.time).toLocaleString():'No local errors recorded.'}</p>
 <p>Diagnostics stay on this device.</p></details></section>`
}
function setAppearance(theme){
 local.put('appearance',theme)
 document.documentElement.dataset.theme=theme==='System'?(matchMedia('(prefers-color-scheme: dark)').matches?'Dark':'Light'):theme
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
 if(e.touches.length!==1||!detail||e.target.closest('dialog,textarea,input,select,.chips,nav'))return
 const {clientX:x,clientY:y}=e.touches[0]
 if(x<45)gesture={x,y}
},{passive:true})
document.addEventListener('touchend',e=>{
 const t=e.changedTouches[0]
 if(gesture&&detail&&t.clientX-gesture.x>90&&Math.abs(t.clientY-gesture.y)<45)back()
 gesture=null
},{passive:true})
document.addEventListener('touchcancel',()=>gesture=null)
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>issue('Offline storage unavailable'))
async function prepareOffline(button){
 button.disabled=true;button.textContent='Saving catalog…'
 try{
 if(!navigator.serviceWorker?.controller)throw Error()
 const r=await fetch('/data/index.json',{cache:'reload'})
 if(!r.ok)throw Error()
 await r.arrayBuffer()
 if(!await caches.match('/data/index.json'))throw Error()
 local.put('offlineDate',new Date().toLocaleDateString())
 button.textContent='Catalog saved'
 }catch{button.textContent='Offline unavailable · Retry'}
 finally{button.disabled=false}
}
const photoNames=new Set(['coffee','grapefruit','jasmine','lavender','lemon'])
function noteLens(label){
 const d=document.createElement('dialog')
 d.className='lens';d.setAttribute('aria-label',label)
 const owned=state.Shelf.filter(id=>map[id]&&notesOf(map[id]).includes(label))
 d.innerHTML=`<div class=row><h2>${esc(label)}</h2><button class=circle aria-label="Close" onclick="this.closest('dialog').close()">×</button></div>
 ${photoNames.has(label)?`<img src="botanicals/${label}.webp" alt="${esc(label)}">`:noteSymbol(label,44)}
 <p>In ${owned.length} of your ${state.Shelf.length} bottles</p>
 ${owned.slice(0,3).map(id=>`<button class=noteLink onclick="this.closest('dialog').close();openItem('${id}')">${esc(map[id][0])} →</button>`).join('')}
 <button class="pill wide">Explore this note</button>`
 d.querySelector('.pill').onclick=()=>{d.close();followNote(label,false,label)}
 document.body.append(d);d.onclose=()=>d.remove();d.showModal()
}
