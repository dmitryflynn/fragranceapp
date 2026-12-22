const local={
 get(k){try{return localStorage.getItem(k)}catch{return null}},
 put(k,v){try{localStorage.setItem(k,v);return true}catch{return false}}
}
function validState(s){try{
 const list=x=>Array.isArray(x)&&x.every(v=>typeof v==='string')
 const id=x=>typeof x==='string'&&/^\d{1,14}$/.test(x)
 const row=r=>Array.isArray(r)&&r.length>=10&&list(r.slice(0,7))&&list(r[7])&&id(r[8])&&typeof r[9]==='string'
 const obj=x=>x&&typeof x==='object'&&!Array.isArray(x)
 const numeric=x=>x==null||Number.isFinite(x)
 return obj(s)&&['Shelf','Wishlist','Samples'].every(k=>Array.isArray(s[k])&&s[k].every(id))&&
 list(s.prefs)&&typeof s.name==='string'&&Array.isArray(s.custom)&&s.custom.every(row)&&
 obj(s.saved||{})&&Object.entries(s.saved||{}).every(([k,r])=>id(k)&&(!r||row(r)&&r[8]===k))&&
 Array.isArray(s.wears)&&s.wears.every(x=>id(x.id)&&list([x.day,x.name,x.brand]))&&
 list(s.houses||[])&&list(s.avoid||[])&&Array.isArray(s.presets||[])&&(s.presets||[]).every(x=>obj(x)&&list(Object.values(x)))&&
 obj(s.inventory)&&Object.entries(s.inventory).every(([k,b])=>id(k)&&obj(b)&&[b.size,b.cost,b.left].every(numeric))&&
 obj(s.trials||{})&&Object.entries(s.trials||{}).every(([k,b])=>id(k)&&obj(b)&&numeric(b.hours)&&list([b.stage,b.opening,b.dry,b.projection]))&&
 Object.entries(s).every(([k,v])=>!k.startsWith('rating')||Number.isInteger(v)&&v>=0&&v<=5)
}catch{return false}}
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
const apiHeaders={'Content-Type':'application/json','X-Kolone':'1'}
let syncBusy=false,cloudCopy,cloudStatus=local.get('cloud')==='on'?'Checking backup':'Off',syncDelay
function checkpoint(){
 const raw=JSON.stringify(state),old=local.get('accord1')
 if(old&&raw!==old){try{if(validState(JSON.parse(old)))local.put('previous',old)}catch{}}
 if(!local.put('accord1',raw)){
   try{localStorage.removeItem('previous')}catch{}
   if(!local.put('accord1',raw))return false
 }
 local.put('dirty','1')
 clearTimeout(syncDelay)
 if(local.get('cloud')==='on')syncDelay=setTimeout(syncVault,900)
 return true
}
function statusLabel(v){
 cloudStatus=v
 const host=document.getElementById('syncState')
 if(host)host.textContent=v
 const conflict=document.getElementById('chooseVersion')
 if(conflict)conflict.hidden=!cloudCopy
}
async function syncVault(){
 if(syncBusy||local.get('cloud')!=='on'||cloudCopy)return
 syncBusy=true
 try{
 const endpoint='/api/vault'
 const read=await fetch(endpoint,{cache:'no-store',signal:AbortSignal.timeout(12000)})
 if(!read.ok)throw Error()
 const remote=await read.json()
 if(local.get('cloud')!=='on')return
 const rev=local.get('revision')||''
 if(remote.record&&remote.revision!==rev){
  if(!validState(remote.record))throw Error()
  if(local.get('dirty')==='1'||!rev||document.querySelector('dialog[open],textarea:focus,input:focus')){
   cloudCopy=remote;return statusLabel('Choose which copy to keep')
  }
  applyRecord(remote.record,remote.revision)
  return
 }
 if(!remote.record||local.get('dirty')==='1'){
  if(!validState(state))throw Error()
  let snapshot=JSON.stringify(state)
  const post=await fetch(endpoint,{method:'POST',headers:apiHeaders,body:JSON.stringify({revision:remote.revision,record:state}),signal:AbortSignal.timeout(15000)})
  if(post.status===409){setTimeout(syncVault,1000);return}
  if(!post.ok)throw Error()
  local.put('revision',(await post.json()).revision)
  if(snapshot===JSON.stringify(state)&&local.get('accord1')===snapshot)local.put('dirty','0')
  else if(snapshot!==JSON.stringify(state))setTimeout(syncVault,1000)
 }
 local.put('lastSync',new Date().toISOString())
 statusLabel('Synced · '+new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}))
 }catch{statusLabel('Sync unavailable · saved locally')}
 finally{syncBusy=false}
}
function applyRecord(record,rev){
 if(!validState(record))throw Error()
 normalizeCollection(record)
 local.put('previous',JSON.stringify(state))
 if(!local.put('accord1',JSON.stringify(record)))return message('Insufficient device storage')
 local.put('daily','null')
 local.put('dirty',rev?'0':'1')
 if(rev)local.put('revision',rev)
 location.reload()
}
function chooseVersion(cloud){
 if(!cloudCopy||!confirm(cloud?'Replace this device’s collection with the online copy?':'Replace the online copy with this device’s collection?'))return
 if(cloud)return applyRecord(cloudCopy.record,cloudCopy.revision)
 local.put('revision',cloudCopy.revision);local.put('dirty','1');cloudCopy=null;statusLabel('Updating…');syncVault()
}
function toggleCloud(){
 const enable=local.get('cloud')!=='on'
 local.put('cloud',enable?'on':'off')
 cloudCopy=null;statusLabel(enable?'Connecting…':'Off')
 render();if(enable)syncVault()
}
function exportCollection(){
 const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,collection:state})],{type:'application/json'}))
 const a=document.createElement('a');a.href=url;a.download='KOLONE-'+localDay()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
async function restoreCollection(file){
 try{
 if(file&&file.size>3400000)throw Error()
 const next=file?JSON.parse(await file.text()).collection:JSON.parse(local.get('previous'))
 if(!validState(next))throw Error()
 if(confirm('Replace your current collection with this backup of '+next.Shelf.length+' bottles?'))applyRecord(next)
 }catch{message('Unable to read this backup')}
}
function vaultPanel(){
 return `<section class="analysis vault"><h2>Collection backup</h2><p id=syncState>${esc(cloudStatus)}</p><p>Sync your shelf, ratings and journal through your signed-in account. Photo uploads stay separate.</p>
 <button class="chip wide" onclick="toggleCloud()">${local.get('cloud')==='on'?'Turn off sync':'Enable automatic sync'}</button>
 <div id=chooseVersion ${cloudCopy?'':'hidden'}><button class="chip wide" onclick="chooseVersion(true)">Use online collection</button><button class="chip wide" onclick="chooseVersion(false)">Keep this device’s collection</button></div>
 <div class=duo><button class=chip onclick="exportCollection()">Export</button><button class=chip onclick="document.getElementById('restoreFile').click()">Import</button></div>
 <input type=file id=restoreFile hidden accept=".json,application/json" onchange="if(this.files[0])restoreCollection(this.files[0]);this.value=''">
 ${local.get('previous')?'<button class=link onclick="restoreCollection()">Restore previous save</button>':''}</section>`
}
addEventListener('online',syncVault)
addEventListener('visibilitychange',()=>{if(!document.hidden)syncVault()})
addEventListener('storage',e=>{if(e.key==='accord1'&&e.newValue!==JSON.stringify(state))message('Another tab changed your shelf. Refresh before editing.')})
setInterval(()=>{if(!document.hidden)syncVault()},120000)
function issue(kind){local.put('health',JSON.stringify({kind,time:Date.now()}))}
addEventListener('error',()=>issue('Script error'))
addEventListener('unhandledrejection',()=>issue('Request failure'))

