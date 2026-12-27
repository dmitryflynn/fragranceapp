// Brand pages and the brand list, from small files made when the app is built.
//
// These used to ask the server to search the whole catalog, which took seconds whenever
// the server had been idle. Now a brand is one file of about 10 KB. If a file can't be
// read, the old search still answers, and offline it uses the downloaded catalog.
const houseFile=name=>{let sum=0;for(const c of name)sum=(sum*31+c.codePointAt(0))%128;return sum}
const brandFiles=new Map()
function brandData(file){
 if(!brandFiles.has(file)){
  if(brandFiles.size>=24)brandFiles.delete(brandFiles.keys().next().value)
  brandFiles.set(file,fetch('data/'+file+'.json').then(r=>{if(!r.ok)throw Error('Brand file');return r.json()}).catch(e=>{brandFiles.delete(file);throw e}))
 }
 return brandFiles.get(file)
}
// Fetches a brand before it's opened. A miss is fine, because opening it tries again.
const readyHouse=name=>{if(name&&navigator.onLine!==false)brandData('brand-'+houseFile(name)).catch(()=>{})}
async function loadHouse(name){
 try{
  const [words,houses]=await brandData('brand-'+houseFile(name)),word=i=>words[i]||''
  // Scents they added themselves come first, the same as in the search.
  const own=state.custom.filter(r=>r[1]===name).map(r=>({r,notes:notesOf(r),perfumer:r[6]||''}))
  const all=[...own,...(Object.hasOwn(houses,name)?houses[name]:[]).map(([id,title,year,gender,accords,notes,perfumer,hints])=>({r:[title,name,year,'','','','',accords.map(word),id,gender,'','',hints.map(word)],notes:notes.map(word),perfumer:word(perfumer)}))]
  const most=list=>{const n=new Map();for(const v of list)if(v&&v!=='unknown')n.set(v,(n.get(v)||0)+1);return [...n].sort((a,b)=>b[1]-a[1]).slice(0,4).map(x=>x[0])}
  return {out:all.map(x=>[...x.r.slice(0,3),x.notes.join(', '),'','',x.perfumer,...x.r.slice(7)]),notes:most(all.flatMap(x=>x.notes)),accords:most(all.flatMap(x=>x.r[7])),noses:most(all.flatMap(x=>x.perfumer.split(',').map(v=>v.trim())))}
 }catch{return requestCatalog({mode:'house',house:name,custom:state.custom})}
}
async function loadBrands(){
 try{
  const counts=new Map()
  for(const r of state.custom)if(r[1])counts.set(r[1],(counts.get(r[1])||0)+1)
  for(const [name,n] of await brandData('brands'))counts.set(name,(counts.get(name)||0)+n)
  return {out:[...counts]}
 }catch{return requestCatalog({mode:'brands',custom:state.custom})}
}
// The brands on Discover are fetched while they look at the page.
let soon
function brandsSoon(names){clearTimeout(soon);soon=setTimeout(()=>names.slice(0,6).forEach(readyHouse),500)}
// A finger coming down is a good sign of where they're going, so start then.
addEventListener('pointerdown',e=>{const b=e.target.closest?.('[data-house]');if(b)readyHouse(b.dataset.house)},{passive:true})
