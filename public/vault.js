const sessionId=globalThis.koloneSession?.id
const scoped=k=>'kolone.'+sessionId+'.'+k
const scopeHeaders={'X-Kolone-Account':sessionId}
const local={
 get(k){try{return sessionId?localStorage.getItem(scoped(k)):null}catch{return null}},
 put(k,v){try{if(!sessionId)return false;localStorage.setItem(scoped(k),v);return true}catch{return false}}
}
function validState(s){try{
 const list=x=>Array.isArray(x)&&x.every(v=>typeof v==='string')
 const id=x=>typeof x==='string'&&/^\d{1,14}$/.test(x)
 const row=r=>Array.isArray(r)&&r.length>=10&&list(r.slice(0,7))&&list(r[7])&&id(r[8])&&typeof r[9]==='string'&&(r[12]==null||list(r[12]))
 const obj=x=>x&&typeof x==='object'&&!Array.isArray(x)
 const numeric=x=>x==null||Number.isFinite(x)
 return obj(s)&&['Shelf','Wishlist','Samples'].every(k=>Array.isArray(s[k])&&s[k].every(id))&&
 list(s.prefs)&&typeof s.name==='string'&&Array.isArray(s.custom)&&s.custom.every(row)&&
 obj(s.saved||{})&&Object.entries(s.saved||{}).every(([k,r])=>id(k)&&(!r||row(r)&&r[8]===k))&&
 Array.isArray(s.wears)&&s.wears.every(x=>id(x.id)&&list([x.day,x.name,x.brand,x.weather??'',x.occasion??'',x.memo??''])&&(x.memo??'').length<=240&&[undefined,-1,0,1].includes(x.feel)&&numeric(x.at))&&
 list(s.lovedNotes||[])&&list(s.avoidedNotes||[])&&list(s.houses||[])&&list(s.avoid||[])&&Array.isArray(s.presets||[])&&(s.presets||[]).every(x=>obj(x)&&list(Object.values(x)))&&
 (!s.fitSeason||seasons.includes(s.fitSeason))&&(s.lean===undefined||list(s.lean)&&s.lean.every(x=>audiences.includes(x)))&&
 obj(s.feedback||{})&&Object.entries(s.feedback||{}).every(([k,f])=>id(k)&&obj(f)&&obj(f.stages??{})&&Object.entries(f.stages??{}).every(([j,v])=>['0','1','2'].includes(j)&&[1,-1].includes(v))&&(f.projection===undefined||['','Intimate','Moderate','Strong'].includes(f.projection))&&list(f.notes||[])&&list(f.loud||[])&&list(f.reasons||[])&&(f.reasons||[]).every(x=>['Blend','Sweetness','Intensity'].includes(x))&&obj(f.seasons||{})&&Object.entries(f.seasons||{}).every(([season,v])=>seasons.includes(season)&&[-1,0,1].includes(v)))&&
 obj(s.inventory)&&Object.entries(s.inventory).every(([k,b])=>id(k)&&obj(b)&&[b.size,b.cost,b.left,b.sprays].every(numeric)&&[undefined,true,false].includes(b.wore)&&(b.asOf===undefined||typeof b.asOf==='string'))&&numeric(s.sprays)&&
 obj(s.trials||{})&&Object.entries(s.trials||{}).every(([k,b])=>id(k)&&obj(b)&&numeric(b.hours)&&list([b.stage,b.opening,b.dry,b.projection]))&&
 Array.isArray(s.spots||[])&&(s.spots||[]).every(x=>obj(x)&&id(x.id)&&list([x.day,x.spot])&&[x.u,x.v,x.at].every(Number.isFinite))&&
 Object.entries(s).every(([k,v])=>!k.startsWith('rating')||Number.isInteger(v)&&v>=0&&v<=5)
}catch{return false}}
let lastLocal=local.get('accord1'),unsaved=false
function staleTab(){return lastLocal!==local.get('accord1')}
function initialCollection(){
 const empty={Shelf:[],Wishlist:[],Samples:[],custom:[],prefs:[],name:'',inventory:{},wears:[]}
 for(let key of ['accord1','previous']){
  try{const raw=local.get(key);if(!raw)continue
   const value={...empty,...JSON.parse(raw)}
   if(validState(value))return value
  }catch{}
 }
 return empty
}
const apiHeaders={...scopeHeaders,'Content-Type':'application/json','X-Kolone':'1'}
// Backup is on unless someone turned it off. A phone's browser storage can vanish,
// and a Home Screen app starts with an empty copy, so "off" was the risky default.
// The older hosted preview keeps its opt-in, because its saves were never tied to an account.
const backupOn=()=>local.get('cloud')==='on'||!!sessionId&&local.get('cloud')===null&&!globalThis.koloneSession?.gateway
let syncEpoch=0,syncBusy=false,cloudCopy,cloudStatus=backupOn()?'Checking backup':'Off',syncDelay
// Join two copies without losing anything. Used when a device meets the online copy
// for the first time, or when someone picks "Combine both". This device wins ties.
// A bottle removed on only one side comes back, which beats losing one.
function combineCollections(mine,theirs){
 const out={...theirs,...mine}
 for(const k of ['Shelf','Samples','Wishlist','prefs','lovedNotes','avoidedNotes','houses','avoid'])out[k]=[...new Set([...(mine[k]||[]),...(theirs[k]||[])])]
 out.lovedNotes=out.lovedNotes.filter(n=>!mine.avoidedNotes?.includes(n))
 out.avoidedNotes=out.avoidedNotes.filter(n=>!out.lovedNotes.includes(n))
 out.avoid=out.avoid.filter(a=>!out.prefs.includes(a))
 const keep=(a,b,key)=>{const seen=new Map();for(const x of [...a||[],...b||[]]){const k=key(x),old=seen.get(k);if(!old)seen.set(k,x);else if(old.feel===undefined&&x.feel!==undefined||!old.memo&&x.memo)seen.set(k,{...old,...(old.feel===undefined&&x.feel!==undefined?{feel:x.feel}:{}),...(!old.memo&&x.memo?{memo:x.memo}:{})})}return [...seen.values()]}
 out.custom=keep(mine.custom,theirs.custom,r=>r[8])
 out.presets=keep(mine.presets,theirs.presets,x=>JSON.stringify(x))
 out.wears=keep(mine.wears,theirs.wears,w=>w.id+w.day).sort((a,b)=>b.day.localeCompare(a.day))
 out.spots=keep(mine.spots,theirs.spots,s=>s.id+s.day)
 for(const k of ['inventory','trials','feedback','saved'])out[k]={...theirs[k],...mine[k]}
 for(const k of Object.keys(out))if(/^(rating|note)\d+$/.test(k))out[k]=mine[k]||theirs[k]
 out.name=mine.name||theirs.name
 out.lean=mine.lean?.length?mine.lean:theirs.lean||[]
 normalizeCollection(out)
 return out
}
function checkpoint(){
 if(staleTab()){unsaved=true;return false}
 const raw=JSON.stringify(state),old=lastLocal
 if(old&&raw!==old){try{if(validState(JSON.parse(old)))local.put('previous',old)}catch{}}
 if(!local.put('accord1',raw)){
   try{localStorage.removeItem(scoped('previous'))}catch{}
   if(!local.put('accord1',raw)){unsaved=true;return false}
 }
 lastLocal=raw;unsaved=false
 local.put('dirty','1')
 clearTimeout(syncDelay)
 // Storage writes are limited on the free plan, and running out locks everyone out of
 // storage. So wait for a quiet moment. Leaving the app sends right away.
 if(backupOn())syncDelay=setTimeout(syncVault,20000)
 return true
}
function statusLabel(v){
 cloudStatus=v
 const host=document.getElementById('syncState')
 if(host)host.textContent=v
 const conflict=document.getElementById('chooseVersion')
 if(conflict){
  conflict.hidden=!cloudCopy
  if(cloudCopy)conflict.querySelector('p').innerHTML=versionSummary()
 }
}
// A short mark for one exact copy of the shelf. A phone that sleeps mid-save never hears
// that it worked, and this is how it knows the online copy is its own.
function copyMark(text){
 let a=0x811c9dc5,b=0x1b873593
 for(let i=0;i<text.length;i++){const c=text.charCodeAt(i);a=Math.imul(a^c,0x01000193);b=Math.imul(b^c,0x5bd1e995)^b>>>13}
 return [text.length,a>>>0,b>>>0].join('.')
}
function stopDeletedSync(){
 syncEpoch++;cloudCopy=null
 local.put('cloud','off');local.put('revision','')
 statusLabel('Online data deleted · resume backup in Account before enabling sync')
 if(document.getElementById('toggleBackup'))render()
}
async function syncVault(){
 if(syncBusy||!backupOn()||cloudCopy)return
 if(staleTab()||unsaved)return statusLabel('Sync paused · export local edits before refreshing')
 const epoch=syncEpoch
 syncBusy=true
 try{
 const endpoint='/api/vault'
 const read=await fetch(endpoint,{headers:scopeHeaders,cache:'no-store',signal:AbortSignal.timeout(12000)})
 if(epoch!==syncEpoch||!backupOn())return
 if(read.status===410)return stopDeletedSync()
 if([401,403].includes(read.status))return location.reload()
 if(!read.ok)throw Error()
 const remote=await read.json()
 if(!backupOn()||epoch!==syncEpoch||staleTab()||unsaved)return
 let rev=local.get('revision')||''
 if(remote.record&&remote.revision!==rev&&local.get('sent')===copyMark(JSON.stringify(remote.record)))local.put('revision',rev=remote.revision)
 if(remote.record&&remote.revision!==rev){
  if(!validState(remote.record))throw Error()
  // Never swap the shelf or ask a question while they are in the middle of something.
  const wait=text=>{clearTimeout(syncDelay);syncDelay=setTimeout(syncVault,8000);statusLabel(text)}
  const midway=document.querySelector('dialog[open],form[data-edited],textarea:focus,input:focus,select:focus')
  // This device has never met the online copy. Join them, so nothing has to be chosen.
  if(!rev){
   if(midway)return wait('Waiting to restore your shelf')
   const joined=lastLocal?combineCollections(state,remote.record):remote.record
   if(!validState(joined))throw Error()
   local.put('cloud','on');local.put('notice',lastLocal?'Combined with your online shelf':'Your shelf is back')
   return applyRecord(joined,remote.revision,!!lastLocal)
  }
  if(midway)return wait('Waiting to update your shelf')
  if(local.get('dirty')==='1'){
   cloudCopy=remote;statusLabel('Choose which copy to keep');return askVersion()
  }
  applyRecord(remote.record,remote.revision)
  return
 }
 if(!remote.record&&rev){
  local.put('cloud','off');local.put('revision','')
  statusLabel('Online copy missing · enable sync again to create a backup')
  if(document.getElementById('toggleBackup'))render()
  return
 }
 if(!remote.record&&!lastLocal){
  return statusLabel('Ready · waiting for your first save')
 }
 if(!remote.record||local.get('dirty')==='1'){
  if(!validState(state))throw Error()
  let snapshot=JSON.stringify(state)
  local.put('sent',copyMark(snapshot))
  const post=await fetch(endpoint,{method:'POST',headers:apiHeaders,body:JSON.stringify({revision:remote.revision,record:state}),signal:AbortSignal.timeout(15000)})
  if(epoch!==syncEpoch||staleTab()||unsaved)return
  if(post.status===410)return stopDeletedSync()
  if([401,403].includes(post.status))return location.reload()
  if(post.status===409){setTimeout(syncVault,1000);return}
  if(post.status===413)return statusLabel('Backup too large for sync · export your local copy')
  if(!post.ok)throw Error()
  const result=await post.json()
  if(epoch!==syncEpoch||staleTab()||unsaved)return
  local.put('revision',result.revision)
  if(snapshot!==JSON.stringify(state)){
   statusLabel('Saving newer edits…');setTimeout(syncVault,500);return
  }
  local.put('dirty','0')
 }
 local.put('lastSync',new Date().toISOString())
 // Say so once when backup came on by itself.
 if(local.get('cloud')===null&&remote){local.put('cloud','on');if(!remote.record)message('Backup is on. You can change it in Settings.')}
 statusLabel('Synced · '+new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}))
 }catch{if(epoch===syncEpoch)statusLabel('Sync unavailable · saved locally')}
 finally{syncBusy=false}
}
// `unsent` means this copy still has changes the server has not seen.
function applyRecord(record,rev,unsent=false){
 if(staleTab())return staleWarning()
 syncEpoch++;cloudCopy=null
 if(!validState(record))throw Error()
 normalizeCollection(record)
 const previous=JSON.stringify(state)
 if(!local.put('previous',previous))return message('Could not save a recovery copy. Export first.')
 if(!local.put('accord1',JSON.stringify(record)))return message('Insufficient device storage')
 lastLocal=JSON.stringify(record)
 local.put('daily','null')
 local.put('dirty',rev&&!unsent?'0':'1')
 if(rev)local.put('revision',rev)
 location.reload()
}
function chooseVersion(cloud){
 if(staleTab())return staleWarning()
 if(!cloudCopy||!confirm(cloud?'Replace this device’s collection with the online copy?':'Replace the online copy with this device’s collection?'))return
 if(cloud)return applyRecord(cloudCopy.record,cloudCopy.revision)
 local.put('revision',cloudCopy.revision);local.put('dirty','1');cloudCopy=null;statusLabel('Updating…');syncVault()
}
// Both copies changed since they last met. This is rare, so ask, and make the safe
// answer the first one.
function askVersion(){
 if(document.querySelector('dialog[open]'))return
 const d=sheet('Two versions of your shelf',`<p>${versionSummary()}</p><button class="pill wide" data-pick=both>Combine both</button><button class="chip wide" data-pick=cloud>Use the online one</button><button class="chip wide" data-pick=device>Use this device’s</button>`)
 d.onclick=e=>{const pick=e.target.dataset.pick;if(!pick)return;d.close();pick==='both'?combineVersions():chooseVersion(pick==='cloud')}
}
function combineVersions(){
 if(staleTab())return staleWarning()
 if(!cloudCopy)return
 local.put('notice','Both versions combined')
 applyRecord(combineCollections(state,cloudCopy.record),cloudCopy.revision,true)
}
function toggleCloud(){
 const enable=!backupOn()
 if(!local.put('cloud',enable?'on':'off'))return message('Device storage unavailable')
 syncEpoch++
 cloudCopy=null;statusLabel(enable?'Connecting…':'Off')
 render();if(enable)syncVault()
}
async function downloadPrior(){
 try{
  const res=await fetch('/api/vault?version=previous',{headers:scopeHeaders,cache:'no-store',signal:AbortSignal.timeout(12000)})
  if(!res.ok)throw Error()
  const {record}=await res.json()
  if(!record)return message('No previous online save yet')
  if(!validState(record))throw Error()
  exportCollection(record,'previous-')
 }catch{message('Could not download the previous online save')}
}
function exportCollection(collection=state,prefix=''){
 const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,collection})],{type:'application/json'}))
 const a=document.createElement('a');a.href=url;a.download='KOLONE-'+prefix+localDay()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
async function restoreCollection(file){
 try{
 if(file&&file.size>8000000)throw Error()
 const backup=file?JSON.parse(await file.text()):null
 if(file&&backup?.version!==1)throw Error()
 const next=file?backup.collection:JSON.parse(local.get('previous'))
 if(!validState(next))throw Error()
 if(confirm('Replace this collection with '+collectionStats(next)+'? Your current copy will be kept as the previous save.'))applyRecord(next)
 }catch{message('Unable to read this backup')}
}
function collectionStats(v){
 const n=(count,word,many=word+'s')=>count?count+' '+(count===1?word:many):''
 return [n(v.Shelf.length,'bottle'),n(v.Samples.length,'sample'),n(v.Wishlist.length,'wish','wishes'),n(Object.keys(v).filter(k=>/^rating\d+$/.test(k)&&v[k]).length,'rating'),n(v.wears.length,'wear')].filter(Boolean).join(', ')||'Empty'
}
function versionSummary(){
 const stats=collectionStats
 return cloudCopy?'<b>This device</b><br>'+stats(state)+'<br><b>Online</b><br>'+stats(cloudCopy.record):''
}
function vaultPanel(){
 const on=backupOn()
 return `<div class=vault><button type=button class=hapticRow id=toggleBackup role=switch aria-label="Backup" aria-checked="${on}" onclick="toggleCloud()"><span>Backup<small>${on?'Your shelf, ratings and journal are saved to your account. Photos are saved separately.':'Your shelf is only on this device. Clearing the browser would erase it.'}</small></span><i aria-hidden=true></i></button>
 <p id=syncState role=status>${cloudStatus==='Off'?'':esc(cloudStatus)}</p>
 <div id=chooseVersion ${cloudCopy?'':'hidden'}><p>${versionSummary()}</p><button class="chip wide" onclick="combineVersions()">Combine both</button><button class="chip wide" onclick="chooseVersion(true)">Use the online one</button><button class="chip wide" onclick="chooseVersion(false)">Use this device’s</button></div>
 <details><summary>Copies &amp; restore</summary>
 <div class=duo><button class=chip onclick="exportCollection()">Export</button><button class=chip onclick="document.getElementById('restoreFile').click()">Import</button></div>
 ${local.get('previous')?'<button class="chip wide" onclick="restoreCollection()">Restore previous save</button>':''}
 ${on?'<button class="chip wide" onclick="downloadPrior()">Download previous online save</button>':''}
 ${legacyRecord()?'<button class="chip wide" onclick="claimDevice()">Recover earlier device collection</button>':''}</details>
 <input type=file id=restoreFile hidden accept=".json,application/json" onchange="if(this.files[0])restoreCollection(this.files[0]);this.value=''"></div>`
}
addEventListener('online',syncVault)
// Pick up changes on return, and send unsaved ones before the phone sleeps.
addEventListener('visibilitychange',()=>{if(!document.hidden||local.get('dirty')==='1')syncVault()})
function staleWarning(){
 if(document.getElementById('saveConflict'))return
 const warning=document.createElement('aside')
 warning.id='saveConflict';warning.setAttribute('role','alert')
 warning.innerHTML='<strong>Newer save in another tab</strong><p>Saving here is paused. Export any edits you want to keep before refreshing.</p><div class=duo><button class=chip onclick="exportCollection()">Export edits</button><button class=pill onclick="location.reload()">Refresh</button></div>'
 document.body.append(warning)
}
addEventListener('storage',e=>{if((!e.key||e.key===scoped('accord1'))&&staleTab())staleWarning()})
document.addEventListener('input',e=>{const form=e.target.closest('form');if(form)form.dataset.edited='true'})
setInterval(()=>{if(!document.hidden)syncVault()},600000)
function issue(kind){local.put('health',JSON.stringify({kind,time:Date.now()}))}
addEventListener('error',()=>issue('Script error'))
addEventListener('unhandledrejection',()=>issue('Request failure'))

// Older releases used one unassigned local save. Never attach it automatically.
function legacyRecord(){
 try{
  if(!globalThis.koloneSession?.gateway||localStorage.getItem('kolone.claimed'))return
  const record=JSON.parse(localStorage.getItem('accord1'))
  if(validState(record))return record
 }catch{}
}
function claimDevice(confirmed=false){
 const record=legacyRecord()
 if(!record||!confirmed&&!confirm('Is the older KOLONE collection on this device yours? Replace your current device copy with it?'))return
 if(staleTab())return staleWarning()
 if(!local.put('cloud','off'))return message('Device storage unavailable')
 syncEpoch++
 applyRecord(record,'')
 if(lastLocal===JSON.stringify(record))localStorage.setItem('kolone.claimed',sessionId)
}
async function firstVisit(){
 if(lastLocal||local.get('offered')||local.get('welcomed'))return
 if(legacyRecord()){
  if(confirm('Recover your earlier KOLONE shelf? Only continue if this device collection is yours. You can also recover it later in Settings.'))return claimDevice(true)
 }
 try{
  const r=await fetch('/api/vault',{cache:'no-store',headers:scopeHeaders,signal:AbortSignal.timeout(4500)})
  if(r.ok){
   const {record,revision}=await r.json()
   // With backup on, syncVault is already bringing the shelf back.
   if(validState(record)&&backupOn())return
   if(validState(record)&&!lastLocal&&!staleTab()&&page==='Home'&&!detail){
    if(confirm('An online collection exists for this account. Restore it to this device and enable sync?')){
     local.put('cloud','on');return applyRecord(record,revision)
    }
    local.put('offered','yes')
    return
   }
  }
 }catch{}
 if(!lastLocal&&!staleTab()&&page==='Home'&&!detail&&!local.get('welcomed')&&!local.get('offered'))buildProfile()
}
async function verifyCurrentAccount(){
 if(!sessionId||document.hidden)return
 try{
  const r=await fetch('/client-session.js',{cache:'no-store'})
  if(r.status===401||r.status===403||r.redirected||r.ok&&!(await r.text()).includes(sessionId)){
   syncEpoch++;document.body.replaceChildren();location.replace('/')
  }
 }catch{}
}
document.addEventListener('visibilitychange',verifyCurrentAccount)
addEventListener('pageshow',e=>{if(e.persisted)verifyCurrentAccount()})
