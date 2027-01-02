
let compareId='',houseView
function visitHouse(name){
 // The second half of a double tap would need Back twice.
 if(detail==='house:'+name)return
 pending++;trail.push([detail,scrollY,detailSection]);detail='house:'+name;render();scrollTo(0,0);enter()
}
function followHouse(){
 const name=detail.slice(6)
 const a=state.houses??=[]
 if(a.includes(name))a.splice(a.indexOf(name),1)
 else a.unshift(name)
 save(a.includes(name)?'House followed':'House unfollowed')
 $('#follow').textContent=a.includes(name)?'Following':'Follow';$('#follow').setAttribute('aria-pressed',a.includes(name))
}
function showHouse(name){
 main.innerHTML=`<div class="panel house"><section class=househead><h1 aria-label="${esc(name)}">${wordmark(name)}</h1><button id=follow aria-pressed="${!!state.houses?.includes(name)}" class=pill onclick="followHouse()">${state.houses?.includes(name)?'Following':'Follow'}</button></section><div id=houseBody><div class=skeleton role=status aria-label="Loading"></div><div class=skeleton></div></div></div>${brandNotice()}`
 // Room for the bottles is kept from the start, so nothing jumps when they arrive.
 $('.househead h1').insertAdjacentHTML('afterend','<div class="houseBottles waiting" aria-hidden=true></div>')
 const el=$('#houseBody'),spot=$('.houseBottles.waiting')
 loadHouse(name).then(d=>{
 if(!el.isConnected)return // They already went somewhere else.
 if(d.error){el.innerHTML='<button class=chip onclick="render()">Retry catalog</button>';return}
 houseView=d.out
 const highlights=houseView.slice(0,3)
 spot.outerHTML=!highlights.length?'':'<div class=houseBottles>'+highlights.map(r=>`<button aria-label="${esc(r[0])}" onclick="rememberHouse();openItem('${r[8]}')">${bottleImage(r[8],r)}</button>`).join('')+'</div>'
 const botanical=d.notes.find(n=>photoNames.has(n));if(botanical)document.querySelector('.househead').insertAdjacentHTML('afterbegin','<img class=houseBackdrop alt="" src="botanicals/'+botanical+'.webp">')
 const years=houseView.map(r=>+r[2]).filter(y=>y>0)
 const dates=[...new Set(years)].sort((a,b)=>a-b)
 const counts=['Shelf','Wishlist'].map(k=>houseView.filter(r=>state[k].includes(r[8])).length)
 el.innerHTML=`<div class="metrics">${[[houseView.length,'Catalog'],[counts[0],'On shelf'],[counts[1],'Wishlist']].map(([n,k],i)=>`<button onclick="houseFilter(${i})"><strong>${n}</strong>${k}</button>`).join('')}</div>
 <section class=analysis><h2>House signature</h2>${dates.length?`<p>Releases from ${dates[0]}${dates.length>1?' to '+dates.at(-1):''}</p>`:''}
 <div class="chips wrap">${d.accords.map(v=>`<button class=chip onclick="houseSearch(this.textContent)">${esc(v)}</button>`).join('')}</div>
 ${d.notes.length?`<small>Most listed notes</small><div class=ingredients>${d.notes.map(noteTile).join('').replaceAll('browseIngredient','houseSearch')}</div>`:''}
 ${d.noses.length?`<small>Featured perfumers</small><p>${esc(d.noses.join(' · '))}</p>`:''}</section>
 <h2 id=houseCatalog>Fragrances</h2><input id=houseText type=search aria-label="Search this house" placeholder="Search this house" oninput="houseList()"><div class=duo><select id=houseScope aria-label="Collection" onchange="houseList()"><option>All</option><option>Shelf</option><option>Wishlist</option></select><select id=houseOrder aria-label="Order" onchange="houseList()"><option>Newest</option><option>Oldest</option><option>A–Z</option></select></div><div id=houseList></div>`
 decorateAccords();houseList()
 if(houseReturn?.name===name){
 const t=houseReturn;houseReturn=null
 $('#houseText').value=t.text;$('#houseScope').selectedIndex=t.scope;$('#houseOrder').selectedIndex=t.sort;houseList(t.n);scrollTo(0,t.y)
 }
 })
}
let houseReturn=null,houseN=20
function rememberHouse(){
 houseReturn={name:detail.slice(6),text:$('#houseText').value,scope:$('#houseScope').selectedIndex,sort:$('#houseOrder').selectedIndex,n:houseN,y:scrollY}
}
function houseFilter(i){
 $('#houseScope').selectedIndex=i;houseSearch('')
}
function houseSearch(v){
 $('#houseText').value=v;houseList();$('#houseCatalog').scrollIntoView()
}
function houseList(n=20){
 houseN=n
 const key=norm($('#houseText').value),scope=$('#houseScope').value,sort=$('#houseOrder').selectedIndex
 const out=houseView.filter(r=>(scope==='All'||state[scope].includes(r[8]))&&norm([r[0],r[2],r[3],r[6],...r[7]].join(' ')).includes(key))
 out.sort((a,b)=>sort===2?a[0].localeCompare(b[0]):(!+a[2]- !+b[2])||((+b[2]- +a[2])*(sort?-1:1)))
 $('#houseList').innerHTML=out.slice(0,n).map(r=>preview(r).replace('onclick="openItem','onclick="rememberHouse();openItem')).join('')+(out.length>n?`<button class="chip wide" onclick="houseList(${n+20})">Show more</button>`:out.length?'':'<p>No fragrances here yet.</p>')
}
// Every day shown to people goes through here: Today, Yesterday, Dec 1, or Dec 1, 2025.
// Building a date format is slow, and a long diary needs one per line, so both are kept.
const shortDay=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'}),shortDayYear=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
function dayLabel(day){
 const now=localDay()
 if(day===now)return 'Today'
 if(day===new Date(Date.parse(now)-86400000).toISOString().slice(0,10))return 'Yesterday'
 const date=new Date(day+'T12:00:00Z')
 if(isNaN(date))return ''
 return (day.slice(0,4)===now.slice(0,4)?shortDay:shortDayYear).format(date)
}
function localDay(d=new Date()){
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
// `day` is today unless someone fills in a day they missed.
function logWear(id=detail,day=localDay()){
 const today=day===localDay(),a=state.wears??=[],i=a.findIndex(x=>x.id===id&&x.day===day)
 // Everything else about a wear can be tapped back in. Their own words can't.
 if(a[i]?.memo&&!confirm('Remove this wear and its memory?'))return
 invalidatePicks()
 if(i>=0)a.splice(i,1)
 else{
  startLevel(id)
  // Newest day first. A past day has no time or weather, since we don't know them.
  const wear={id,day,...(today?{at:Date.now()}:{}),name:map[id][0],brand:map[id][1],...(today?wearConditions():{})},at=a.findIndex(x=>x.day<=day)
  a.splice(at<0?a.length:at,0,wear)
 }
 save(i>=0?'Wear removed':today?'':'Logged for '+dayLabel(day).replace('Yesterday','yesterday'))
 // A brand page has nothing to update.
 if(detail&&!map[detail]){}
 else if(detail){$("#studio").outerHTML=studio(map[detail]);$('#inventory').outerHTML=inventoryControls()}else if(page==="Profile"){render();document.querySelector(".monthCard")?.focus({preventScroll:true})}else {rotationIndex=Math.max(0,rotationOptions().findIndex(x=>x.id===id));updateRotation();if($('#storeItems'))refreshGrid();planDaily().catch(()=>issue('Daily picks'))}
 if(i<0&&today)wearMoment(id)
}
function journal(){
 const log=state.wears||[]
 const top=ranking(log.map(x=>x.id))[0]
 const line=(x,i)=>`<div class=wearItem><button type=button onclick="openWear(${i})">${map[x.id]?bottleImage(x.id,map[x.id]):''}<span><strong>${esc(x.name)}</strong><small>${dayLabel(x.day)}</small>${premiumVisible()&&x.memo?`<em>${esc(x.memo)}</em>`:''}</span></button></div>`
 const best=top?.[1]>1&&map[top[0]]
 return `${log.length?`${best?`<button class=mostWorn onclick="openItem('${top[0]}')">${bottleImage(top[0],best)}<span><small>Most worn</small><strong>${esc(best[0])}</strong><small>${top[1]} wears</small></span>${icon('right',18)}</button>`:''}`:''}<section class="analysis diary"><div class=row><h2>Wear diary${log.length?` <small>${log.length}</small>`:''}</h2>${state.Shelf.length||state.Samples.length?'<button class=link onclick="openLogger()">Add</button>':''}</div>${log.length?`${log.slice(0,3).map(line).join('')}${log.length>3?`<details><summary>Earlier wears</summary>${log.length>12?'<input type=search class=diarySearch aria-label="Search your diary" placeholder="Search your diary" autocomplete=off oninput="searchDiary(this)">':''}${log.slice(3).map((x,i)=>line(x,i+3)).join('')}</details>`:''}`:'<p>Tap “Wear today” on a fragrance to start your diary.</p>'}</section>`
}
// Finds a scent, brand, date or memory. Rows are hidden, not redrawn, so typing stays quick.
function searchDiary(input){
 const keys=input.value.trim().split(/\s+/).map(norm)
 for(const row of input.parentElement.querySelectorAll('.wearItem'))row.hidden=!keys.every(k=>norm(row.textContent).includes(k))
}
// Everything about one wear in one place, so the diary itself stays a clean list.
function openWear(i){
 const w=state.wears[i]
 if(!w||document.querySelector('dialog[open]'))return
 const d=sheet(w.name,`<p class=wearWhen>${dayLabel(w.day)}${w.weather?' · '+esc(w.weather):''}${w.occasion?' · '+esc(w.occasion):''}</p>${premiumVisible()&&w.memo?`<p class=wearMemo>${esc(w.memo)}</p>`:''}
 ${premiumVisible()?`<button type=button class="pill wide" data-memo>${w.memo?'Edit memory':'Add a memory'}</button>`:''}${map[w.id]?'<button type=button class="chip wide" data-open>See fragrance</button>':''}<button type=button class="link wearRemove" data-remove>Remove this wear</button>`)
 // The diary may have changed on another device, so find this wear again first.
 const again=()=>state.wears.findIndex(x=>x.id===w.id&&x.day===w.day),then=act=>()=>{d.close();const n=again();if(n>=0)act(n)}
 const on=(name,act)=>{const b=d.querySelector('[data-'+name+']');if(b)b.onclick=then(act)}
 on('memo',openMemory);on('open',()=>openItem(w.id));on('remove',eraseWear)
}
function eraseWear(i){
 if(confirm('Remove this wear from your diary?')){state.wears.splice(i,1);invalidatePicks();save('Wear removed');render()}
}


function shelfCheck(r){
 const notes=distinctNotes(r),seen=new Set()
 let closest,score=0,overlap=[]
 const vector=scentVector(r[7],notesOf(r))
 const shelf=state.Shelf.filter(id=>id!==r[8]&&map[id])
 for(const id of shelf){
 const other=distinctNotes(map[id])
 other.forEach(v=>seen.add(v))
 const both=notes.filter(v=>other.includes(v))
 // The notes that set a scent apart count for more than the bergamot in both.
 const weight=both.length?scentSimilarity(vector,scentVector(map[id][7],notesOf(map[id]))):0
 if(weight>score){score=weight;closest=id;overlap=both}
 }
 return {closest,alike:score,overlap,newNotes:notes.filter(n=>!seen.has(n)),valid:seen.size&&notes.length}
}
function studio(r){
 const logged=state.wears?.some(x=>x.id===detail&&x.day===localDay())
 const owned=state.Shelf.includes(detail)
 const wear=`<button class="${logged?'chip active':'pill'}" aria-pressed="${!!logged}" onclick="logWear()">${logged?'Worn today ✓':'Wear today'}</button>`
 // One tap each way in. A sample can be worn too, and becomes a bottle when they buy it.
 const buttons=owned?`<div class="duo ownerActions">${wear}<button class=chip onclick="editBottle()">Edit bottle</button></div>`
  :state.Samples.includes(detail)?`<div class="duo ownerActions">${wear}<button class=chip onclick="toggle('Shelf',detail)">I bought it</button></div><p class=sampleLine>In your samples <button type=button class=link onclick="toggle('Samples',detail)">Remove</button></p>`
  :`<p class=saveHead>Add to your shelf</p><div class="save saveBar"><button class=pill onclick="toggle('Shelf',detail)">Full bottle</button><button class=pill onclick="toggle('Samples',detail)">Sample</button>${heart(detail)}</div>`
 return `<section id=studio>${buttons}</section>`
}
function pickSecond(){
 const id=detail
 go('Discover');compareId=id;render();$('.finder input').focus()
}
function compareBanner(){
 return compareId?`<div class=insight><small>Comparing with</small><div class=wear><button onclick="endCompare()">${scentRef(map[compareId])}</button><button aria-label="Cancel comparison" onclick="endCompare()">${icon('close',18)}</button></div><p>Tap a result to compare.</p></div>`:''
}
function endCompare(id=compareId){
 compareId='';openItem(id)
}
async function compareTo(id){
 const first=compareId||detail,ticket=++pending
 if(id===first)return message('Choose another fragrance')
 let b
 try{b=await loadRow(id)}catch{return message('Could not load fragrance')}
 if(ticket!==pending)return
 const rows=[map[first],b],notes=rows.map(distinctNotes),shared=notes[0].filter(n=>notes[1].includes(n)),known=notes.every(a=>a.length)
 const pair=(label,fn)=>`<div class=pair><small>${label}</small><div class=duo>${rows.map((r,i)=>`<div>${esc(fn(r,i)||'—')}</div>`).join('')}</div></div>`
 const d=document.createElement('dialog')
 d.className='compare';d.setAttribute('aria-label','Compare fragrances')
 d.innerHTML=`<div class=row><h2 id=compareTitle>Compare</h2><button class=circle aria-label="Close comparison" onclick="this.closest('dialog').close()">${icon('close',18)}</button></div>
 <div class="duo bottles">${rows.map(r=>`<button onclick="this.closest('dialog').close();if(detail!=='${r[8]}')endCompare('${r[8]}')">${bottleImage(r[8],r)}${scentRef(r)}</button>`).join('')}</div>
 <section class=insight><small>Shared notes</small>${known&&shared.length?`<div class=ingredients>${shared.map(noteTile).join('').replaceAll('browseIngredient','this.closest("dialog").close();browseIngredient'.replaceAll('"',"'"))}</div>`:`<p>${known?'No listed notes in common.':'Missing note data.'}</p>`}</section>
 ${compareInsights(rows,pair)}
 ${pair('Only in each scent',(r,i)=>known?notes[i].filter(v=>!shared.includes(v)).join(', ')||'None':'Unknown')}
 ${pair('Main accords',r=>r[7].join(', '))}
 ${state.prefs.length?pair('Your preferred accords',r=>r[7].filter(f=>state.prefs.includes(f)).join(', ')||'No overlap'):''}
 ${pair('Suggested seasons',r=>seasonOf(r).join(' · '))}
 ${pair('Audience & release',r=>[r[9],r[2]].filter(Boolean).join(' · '))}
 ${pair('Your wears',r=>String((state.wears||[]).filter(x=>x.id===r[8]).length))}`
 d.setAttribute('aria-labelledby','compareTitle');document.body.append(d);d.onclose=()=>d.remove();present(d,'page')
}
function currentFilter(){return {q:q.trim(),gender,season,family,exactNote}}
function refreshPresets(){
 const host=$('#presets')
 if(!host||page!=='Discover')return
 const p=currentFilter(),list=state.presets||[]
 const i=list.findIndex(v=>JSON.stringify(v)===JSON.stringify(p))
 host.innerHTML=`<div class=presets>${Object.values(p).some(Boolean)?`<button class=chip onclick="saveFilter(${i})">${i<0?'+ Save search':'Remove saved search'}</button>`:''}${Object.values(p).some(Boolean)||browseAll?'<button class=chip onclick="useFilter(-1)">Clear</button>':''}${list.map((v,j)=>j===i?'':`<button class=chip onclick="useFilter(${j})">${icon('search',14)}${esc([v.q===v.exactNote?'':v.q,v.exactNote,v.gender,v.season,v.family].filter(Boolean).join(' · '))}</button>`).join('')}</div>`
}
function saveFilter(i){
 const a=state.presets??=[]
 if(i<0)a.unshift(currentFilter())
 else a.splice(i,1)
 save(i<0?'Search saved':'Search removed');refreshPresets()
}
function useFilter(i){
 ({q,gender,season,family,exactNote}=state.presets?.[i]||{q:'',gender:'',season:'',family:'',exactNote:''})
 // Searches saved before a note was its own filter hold it as the words too.
 if(q===exactNote)q=''
 browseAll=false;limit=30;render()
}


function brandDirectory(){
 const d=document.createElement('dialog')
 d.className='compare directory'
 d.setAttribute('aria-label','Brands')
 d.innerHTML=`<div class=row><h2 id=brandsTitle>Brands</h2><button class=circle aria-label="Close brands" onclick="this.closest('dialog').close()">${icon('close',18)}</button></div><input type=search placeholder="Search brands" aria-label="Search brands"><div id=directoryList><div class=skeleton role=status aria-label="Loading brands"></div><div class=skeleton></div><div class=skeleton></div></div>${brandNotice()}`
 d.setAttribute('aria-labelledby','brandsTitle');document.body.append(d);present(d,'page')
 const search=d.querySelector('input'),list=d.querySelector('#directoryList')
 d.onclose=()=>{d.remove();if(!detail&&page==='Discover'&&$('#results')?.querySelector('.skeleton'))results()}
 loadBrands().then(data=>{
 if(!d.open)return
 if(data.error){list.textContent='Could not load brands. Go back and try again.';return}
 // Thousands of brands, so they are put in order once and typing only picks from that.
 // Names that start with a digit or a sign go last.
 const compare=new Intl.Collator().compare,other=s=>Number(!/^\p{L}/u.test(s)),sorted=data.out.map(([name,count])=>[name,count,norm(name)]).sort((a,b)=>other(a[0])-other(b[0])||compare(a[0],b[0]))
 function draw(n=40){
 const key=norm(search.value),follows=state.houses||[],groups=[[],[],[],[]]
 for(const x of sorted)if(x[2].includes(key))groups[(follows.includes(x[0])?0:2)+(x[2].startsWith(key)?0:1)].push(x)
 const all=groups.flat()
 list.innerHTML=`<small>${all.length.toLocaleString()} ${all.length===1?"brand":"brands"}</small>`+all.slice(0,n).map(([name,count])=>`<button class=branditem data-house="${esc(name)}"><i>${wordmark(name,true)}</i><span>${esc(tidyName(name))}</span><em>${follows.includes(name)?'Following · ':''}${count}</em>${icon('right',16)}</button>`).join('')+(all.length>n?'<button class="chip wide">Show more</button>':'')
 list.querySelectorAll('.branditem').forEach((button,i)=>button.onclick=()=>{d.close();visitHouse(all[i][0])})
 const more=list.querySelector('.wide')
 if(more)more.onclick=()=>draw(n+40)
 }
 search.oninput=()=>draw();draw()
 })
}


function followingHouses(){
 const houses=state.houses||[]
return `${houses.length?`<section class=analysis><h2>Following</h2><div class="chips wrap">${houses.map(v=>`<button class=followedHouse data-house="${esc(v)}" onclick="visitHouse(this.dataset.house)">${brandRef(v)}</button>`).join('')}</div></section>`:''}`
}
