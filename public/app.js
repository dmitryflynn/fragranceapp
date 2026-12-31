const $=s=>document.querySelector(s),main=$('main'),icons={
 Home:'M3 10L12 3L21 10V21H15V14H9V21H3Z',
 Discover:'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M16 8L13 13L8 16L11 11Z',
 Add:'M4 12H20M12 4V20',Shelf:'M3 20H21M4 17V7H10V17ZM6 4H8M14 17V10H20V17ZM16 7H18',
 Profile:'M16 7A4 4 0 1 1 8 7A4 4 0 1 1 16 7M4 21A8 7 0 0 1 20 21',
 heart:'M12 20.6C10.2 19.1 3 14.2 3 8.9A4.95 4.95 0 0 1 12 6.1A4.95 4.95 0 0 1 21 8.9C21 14.2 13.8 19.1 12 20.6Z',search:'M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L21 21',right:'M4 12H20M14 6L20 12L14 18',back:'M20 12H4M10 6L4 12L10 18',close:'M5.5 5.5L18.5 18.5M18.5 5.5L5.5 18.5',up:'M12 20V4M6 10L12 4L18 10',compose:'M20 13.5V18A3 3 0 0 1 17 21H6A3 3 0 0 1 3 18V7A3 3 0 0 1 6 4H10.5M18.3 3.1A1.8 1.8 0 0 1 20.9 5.7L12.6 14L9 15L10 11.4Z',again:'M20 12A8 8 0 1 1 17.4 6.1M20.2 3.2V7.8H15.6',star:'M10 4Q10 13 2 13Q10 13 10 22Q10 13 18 13Q10 13 10 4M19 2V8M16 5H22',
 // Premium. Drawn on the same grid and line weight as the rest.
 Gift:'M4.5 11.5V20.5H19.5V11.5M3 7.5H21V11.5H3ZM12 7.5V20.5M12 7.5C8.6 7.5 6.9 6 7.6 4.5C8.5 2.6 12 4 12 7.5C12 4 15.5 2.6 16.4 4.5C17.1 6 15.4 7.5 12 7.5',
 Card:'M3 6H21V18.5H3ZM3 10.2H21M6.5 14.8H10',Plan:'M4 8H19M15.5 4.5L19 8L15.5 11.5M20 16H5M8.5 12.5L5 16L8.5 19.5'}
// Arrows and Xs are only a line or two, so they need more weight than a full drawing
// to look the same strength. The smaller they are, the heavier the line.
const boldIcons=new Set(['right','back','close','again','up','compose'])
const icon=(k,w=23,f=false)=>`<svg width="${w}" height="${w}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="${boldIcons.has(k)?Math.max(2.2,Math.min(3,46/w)).toFixed(2):1.65}" stroke-linecap="round" stroke-linejoin="round" fill="${f?'currentColor':'none'}" aria-hidden=true><path d="${icons[k]}"/></svg>`
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
// Letters of every alphabet count, the same as in search.js. Otherwise a word in Cyrillic or
// Japanese came out empty and matched everything.
const norm=v=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
let state=initialCollection(),db=[],map={},page='Home',detail='',q='',family='',limit=30,timer,offset=0
state.Samples??=[];state.inventory??={};state.wears??=[]
const beforeCleanup=[state.Shelf.length,state.Samples.length,state.Wishlist.length].join()
normalizeCollection(state)
if(beforeCleanup!==[state.Shelf.length,state.Samples.length,state.Wishlist.length].join()){
 if(!checkpoint())message('Storage full. Cleanup is temporary.')
}
const featured=['472','6458','3865','33519'],families=['woody','citrus','floral','sweet','fresh','amber','aromatic','green','vanilla','leather','musky','fruity','powdery','aquatic','oud']
function save(msg){dailySet=availablePicks(dailySet);state.saved=Object.fromEntries([...state.Shelf,...state.Wishlist,...state.Samples,...ratedIds(),...state.wears.map(w=>w.id),...Object.keys(state.trials||{}),...Object.keys(state.feedback||{})].filter(id=>map[id]).map(id=>[id,map[id]]));if(!checkpoint())return staleTab()?staleWarning():message("Storage full. Export before closing.");habitsChanged();message(msg)}
// Saved copies can hold an older spelling. Names people typed themselves (13 digit ids) stay as typed.
function register(r){if(r[8].length<13){r[0]=tidyName(r[0]);r[6]=tidyNose(r[6]||'')}map[r[8]]=r}
let serial=0,pending=0,gender='',season='',trail=[],searchTimer
const shards=new Map()
async function loadRow(id){
 if(map[id])return map[id]
 const key=Number(id)%128
 if(!shards.has(key)){
 if(shards.size>=12)shards.delete(shards.keys().next().value)
 shards.set(key,fetch('data/'+key+'.json',{cache:'no-cache'}).then(r=>r.json()).catch(e=>{shards.delete(key);throw e}))
 }
 const row=(await shards.get(key))[id]
 if(!row)throw Error('Missing fragrance')
 register(row);return row
}
async function ask(args,done){
 const seq=++serial
 const custom=['search','house','brands'].includes(args.mode)?state.custom:[]
 const response=await requestCatalog({...args,seq,custom})
 if(seq===serial)done(response)
}
function message(s){
 const toast=$('#toast');toast.textContent=s
 // An open page or tray covers everything, this message too, unless it goes on top of it.
 if(toast.showPopover&&document.querySelector('dialog[open]')){toast.removeAttribute('popover');toast.setAttribute('popover','manual');toast.showPopover()}
 clearTimeout(timer);timer=setTimeout(()=>{toast.textContent='';toast.removeAttribute?.('popover')},2300)
}
let returnPosition=0
function openSettings(){
 returnPosition=scrollY
 go('Settings')
 main.querySelector('h1').focus({preventScroll:true})
}
function returnProfile(){
 page='Profile';render();scrollTo(0,returnPosition)
 $('#profileSettings').focus({preventScroll:true})
}
// Adding can start from any of the three lists, and Back returns to where it started.
let addTo='Shelf',addFrom='Home'
function go(p,list='Shelf'){if(p==='Add'){if(['Shelf','Samples','Wishlist'].includes(list))addTo=list;if(!['Add','Custom'].includes(page))addFrom=page}
 if(p==='Friends'&&page!=='Friends')returnPosition=page==='Profile'?scrollY:0
 if(p==='Profile'&&page!=='Settings')profileSection='Taste'
 if(p==='Custom'){if(page!=='Custom')customFrom=page}else{customName='';customSearch=null}
  browseAll=false;rotationIndex=0;offset=0;storeQuery='';storeSort='Recent';compareId="";deck=null;slide=0;exactNote="";pending++;trail=[];page=p;detail=q=family=gender=season='';limit=30;render();scrollTo(0,0);enter()}
// The bottle someone taps grows into its page, and shrinks back into its place on the way
// out. The new photo starts exactly where the old one stood and moves home, so there is
// only ever one bottle on screen. The rest of the page fades in around it. Browser view
// transitions would be shorter, but Safari's engine drops the new picture part-way.
let pressed=null,arriving=null
document.addEventListener('pointerdown',e=>{pressed={el:e.target.closest?.('button'),at:Date.now()}
 // Fetch the scent while the finger is still down, so its page is ready when it lifts.
 const id=/^openItem\('(\d+)'\)/.exec(pressed.el?.getAttribute('onclick')||'')?.[1]
 if(id&&!map[id])loadRow(id).catch(()=>{})},{passive:true,capture:true})
const onScreen=el=>{const r=el?.getBoundingClientRect();return !!r&&r.width>0&&r.bottom>60&&r.top<innerHeight-40}
function pressedPhoto(){
 const el=pressed&&Date.now()-pressed.at<2500&&pressed.el?.isConnected&&pressed.el.querySelector('.art.bottle')
 return el&&onScreen(el)?el:null
}
// The round corners someone sees on a photo, top left first. They often belong to the card
// that holds it, as on Home, and that card stops cutting while the photo travels.
function seenCorners(el){
 const box=el.getBoundingClientRect(),read=(node,corner)=>parseFloat(getComputedStyle(node)['border'+corner+'Radius'])||0
 return [['TopLeft','top','left'],['TopRight','top','right'],['BottomRight','bottom','right'],['BottomLeft','bottom','left']].map(([corner,y,x])=>{
  let round=read(el,corner)
  for(let up=el.parentElement;up&&up!==main;up=up.parentElement){
   const edge=up.getBoundingClientRect()
   if(getComputedStyle(up).overflowX!=='visible'&&Math.abs(edge[y]-box[y])<2&&Math.abs(edge[x]-box[x])<2)round=Math.max(round,read(up,corner))
  }
  return round
 })
}
function grow(from,to,change){
 // Where the bottle itself is, not the empty space its picture is fitted into.
 const place=(el,shape)=>{
  const img=el.querySelector('img')
  if(!img)return null
  const r=img.getBoundingClientRect(),ratio=shape||img.naturalWidth/img.naturalHeight
  if(!ratio||!r.height)return null
  const height=Math.min(r.height,r.width/ratio),down=parseFloat(getComputedStyle(img).objectPosition.split(' ')[1])
  return {photo:img,ratio,wash:['--wash','--halo','--ink-wash'].map(k=>[k,getComputedStyle(el).getPropertyValue(k)]),box:el.getBoundingClientRect(),img:{left:r.left,width:r.width,top:r.top+(r.height-height)*(Number.isFinite(down)?down:50)/100,height},corners:seenCorners(el)}
 }
 const old=from&&onScreen(from)&&from.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&place(from)
 if(change()===false)return
 const target=old&&[...document.querySelectorAll(to)].find(onScreen),now=target&&place(target,old.ratio)
 if(!now)return enter()
 // Anything that would cut the photo off on its way opens up for a moment. A list that
 // scrolls sideways can't, so those keep the plain fade.
 const holders=[]
 for(let el=target.parentElement;el&&el!==main;el=el.parentElement){
  if(getComputedStyle(el).overflowX==='visible')continue
  if(el.scrollWidth>el.clientWidth+1)return enter()
  holders.push(el)
 }
 arriving?.cancel()
 const scale=old.img.height/now.img.height,middle=r=>[r.left+r.width/2,r.top+r.height/2],[ox,oy]=middle(old.img),[nx,ny]=middle(now.img),[bx,by]=middle(now.box)
 // Scaling happens around the middle of the photo's box, which is not the middle of the bottle.
 const x=ox-bx-(nx-bx)*scale,y=oy-by-(ny-by)*scale
 // Show only as much of the new photo as the old one showed.
 const cut=edge=>Math.max(0,edge/scale)+'px',left=bx+x-now.box.width*scale/2,top=by+y-now.box.height*scale/2
 const start=`inset(${cut(old.box.top-top)} ${cut(left+now.box.width*scale-old.box.right)} ${cut(top+now.box.height*scale-old.box.bottom)} ${cut(old.box.left-left)} round ${old.corners.map(n=>n/scale+'px').join(' ')})`
 const moving={duration:460,easing:'cubic-bezier(.32,.72,0,1)'}
 // The page uses a larger copy of the photo. Until it arrives, the one already seen stands in.
 if(!now.photo.complete||!now.photo.naturalWidth){
  const stand=old.photo.cloneNode();stand.removeAttribute('onload');stand.removeAttribute('onerror');stand.alt='';stand.style.opacity='1'
  target.prepend(stand)
  const gone=()=>setTimeout(()=>stand.remove(),220)
  now.photo.addEventListener('load',gone,{once:true});now.photo.addEventListener('error',gone,{once:true})
 }
 for(const [name,value] of old.wash)if(value&&!getComputedStyle(target).getPropertyValue(name))target.style.setProperty(name,value)
 const kept=[target,...holders].map(el=>[el,el.style.cssText])
 // While the card isn't cutting, whatever else fills its corners has to round itself.
 const beside=[]
 for(let el=target;el&&el!==main;el=el.parentElement)for(const other of el.parentElement.children)if(other!==el)beside.push([other,holders.includes(el.parentElement)?seenCorners(other):null])
 for(const el of holders)el.style.overflow='visible'
 for(let el=target;el&&el!==main;el=el.parentElement){
  if(getComputedStyle(el).position==='static')continue
  if(el!==target&&!holders.includes(el))kept.push([el,el.style.cssText])
  el.style.zIndex='2' // Above the page, below the logo.
 }
 for(const [other,corners] of beside){
  const label=getComputedStyle(other).position==='absolute'
  if(label||corners?.some(Boolean))kept.push([other,other.style.cssText])
  if(corners?.some(Boolean))other.style.borderRadius=corners.map(n=>n+'px').join(' ')
  // Labels that sit on the photo stay in front of it.
  if(label)other.style.zIndex='3'
  other.animate([{opacity:0},{opacity:1}],{duration:340,easing:'ease-out'})
 }
 const tidy=()=>{for(const [el,css] of kept)el.style.cssText=css}
 target.animate([{transform:`translate(${x}px,${y}px) scale(${scale})`,clipPath:start},{transform:'none',clipPath:`inset(0px 0px 0px 0px round ${now.corners.map(n=>n+'px').join(' ')})`}],moving).finished.then(tidy,tidy)
}
async function openItem(id){
 if(compareId&&!detail)return compareTo(id)
 let ticket=++pending
 try{await loadRow(id)}catch{message('Could not load this scent. Check your connection.');return}
 if(ticket!==pending)return
 grow(pressedPhoto(),'.portrait .art.bottle',()=>{
  if(ticket!==pending)return false
  trail.push([detail,scrollY,detailSection]);detailSection='Scent';detail=id;render();main.focus({preventScroll:true});scrollTo(0,0)
 })
}
let customFrom='Shelf'
function back(){if(['Settings','Friends'].includes(page)&&!detail)return returnProfile();if(page==='Custom'&&!detail)return leaveCustom();if(page==='Add'&&!detail)return go(addFrom)
 const from=detail,ticket=++pending
 grow($('.portrait .art.bottle'),`[onclick*="openItem('${from}')"] .art.bottle`,()=>{
  if(ticket!==pending)return false
  let [id,y,section='Scent']=trail.pop()||['',0];detailSection=section;detail=id;if(!id&&['Discover','Add'].includes(page))offset=y;render();scrollTo(0,y)
 })
}
function preview(r,why=''){
 const id=r[8],owned=state.Shelf.includes(id)
 const meta=[r[9],r[2]].filter(Boolean).join(' · ')
 const descriptor=why||r[7].slice(0,2).join(' · ')
 return `<button class="list scentRow" onclick="openItem('${id}')">
 ${art(id,r)}
 <span class=rowCopy><span class=rowMeta><small>${esc(meta)}</small>${cardMark(r[1])}</span>
 ${scentTitle(r[0],r[1])}
 ${descriptor?'<p>'+esc(descriptor)+'</p>':''}</span>
 ${owned?'<em class=ownedTick aria-label="On shelf" title="On shelf">✓</em>':''}</button>`
}
function related(){
 let host=$('#matches');if(!host)return
 const taste={avoids:[...(state.avoidedNotes||[]).map(v=>'n'+canonicalNote(v)),...(state.avoid||[]).map(v=>'a'+v)]}
 host.innerHTML='<div class=skeleton aria-label="Finding matches" role=status></div>'
 ask({mode:'similar',seed:[map[detail]],taste,hidden:historyList('hiddenPicks'),exclude:[detail]},d=>{
 if(d.error){host.innerHTML='<button class=chip onclick="related()">Retry matches</button>';return}
 // The three closest come first. The rest wait behind one button.
 const rows=d.out.map(x=>preview(x.r,(comparedWith(detail).includes(x.r[8])?'Often compared · ':'Shared · ')+[...new Set(x.shared)].slice(0,3).join(' · ')))
 host.innerHTML=rows.length?rows.slice(0,3).join('')+(rows.length>3?`<div class=moreMatches hidden>${rows.slice(3).join('')}</div><button class="chip wide" onclick="showMatches(this)">Show ${rows.length-3} more</button>`:''):'<p>No close matches yet.</p>'
 })
}
function showMatches(button){
 const more=button.previousElementSibling
 more.hidden=false;button.remove();more.querySelector('button')?.focus({preventScroll:true})
}
function results(){
 refreshPresets()
 let host=$('#results')
 if(!host)return
 clearTimeout(searchTimer);serial++
 // The chips stay put while results change, so keep "All" honest here.
 const all=$('[data-family=""]');if(all){const on=!family&&!exactNote&&!onLanding();all.classList.toggle('active',on);all.setAttribute('aria-pressed',String(on))}
 if(onLanding())return showLanding(host)
 host.innerHTML='<div aria-label="Searching…" role=status><div class=skeleton></div><div class=skeleton></div><div class=skeleton></div></div>'
 searchTimer=setTimeout(()=>{if(!host.isConnected||$('.directory[open]'))return
 ask({mode:'search',skip:compareId,exactNote,q,family,gender,season,start:limit-30},d=>{
 if(d.error){host.innerHTML='<button class=chip onclick="results()">Retry search</button>';return}
 host.innerHTML=`<p role=status aria-live=polite class=muted>${d.count?`${d.count.toLocaleString()} fragrance${d.count===1?'':'s'}${limit>30?` · ${limit-29} to ${Math.min(limit,d.count)}`:''}${exactNote?' with '+esc(exactNote):''}${[gender,season].filter(Boolean).map(v=>' · '+v[0].toUpperCase()+v.slice(1)).join('')}`:exactNote?`No matches${q.trim()?' for “'+esc(q.trim())+'”':''} with ${esc(exactNote)}.`:'No matches. Check the spelling, or add a custom scent.'}</p>${noteHit(d.note)}${brandHit(d.out)}${page==='Add'?addRows(d.out):d.out.map(r=>preview(r)).join('')}<div class="row section">${limit>30?'<button class=chip onclick="paginate(-30)">Previous</button>':''}${limit<d.count?'<button class=pill onclick="paginate(30)">Next 30</button>':''}</div>${!d.count&&page!=='Add'?manual():''}`
 if(!d.count)$('#presets [onclick^=saveFilter]')?.remove() // Nothing worth saving.
 if(offset){scrollTo(0,offset);offset=0}
 })
 },q?130:0)
}
// Typing a note finds every scent that mentions the word. This narrows it to scents made with it.
function noteHit(note){
 return note&&page==='Discover'&&!compareId&&limit<=30?`<button type=button class=toolRow data-note="${esc(note)}" onclick="q='';setNote(this.dataset.note)"><span>Only scents with ${esc(note)}</span>${icon('right',18)}</button>`:''
}
function setNote(note){exactNote=note;limit=30;railAt=0;render()}
const noteChip=()=>exactNote?`<button type=button class="chip active noteOn" aria-label="Remove ${esc(exactNote)}" onclick="setNote('')">${noteArt(exactNote,24)}${esc(exactNote)}${icon('close',14)}</button>`:''
// Typing a brand should lead to the brand, not only to its bottles.
function brandHit(rows){
 const key=norm(q)
 if(page!=='Discover'||compareId||limit>30||key.length<3)return ''
 const name=rows.map(r=>r[1]).find(b=>norm(b).startsWith(key))
 return name?`<button type=button class=toolRow data-house="${esc(name)}" onclick="visitHouse(this.dataset.house)"><span>All ${esc(tidyName(name))}</span>${icon('right',18)}</button>`:''
}
// On the Add screen a bottle goes straight in with its plus. Tapping the row still opens it.
const addMark=has=>has?`<svg width=20 height=20 viewBox="0 0 24 24" fill=none stroke=currentColor stroke-width=2 stroke-linecap=round stroke-linejoin=round aria-hidden=true><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`:icon('Add',20)
function addRow(r){
 const id=r[8],has=state[addTo].includes(id)
 return `<div class=addRow>${preview(r)}<button type=button class=addOne aria-pressed=${has} aria-label="${esc((has?'Added ':'Add ')+r[0]+' by '+r[1])}" onclick="quickAdd('${id}',this)">${addMark(has)}</button></div>`
}
// What they already have can't be added again, so it waits below the rest.
function addRows(rows){
 const have=r=>state[addTo].includes(r[8])||state.Shelf.includes(r[8]),mine=rows.filter(have)
 return rows.filter(r=>!have(r)).map(addRow).join('')+(mine.length?`<h2 class=addHave>You already have</h2>${mine.map(addRow).join('')}`:'')
}
async function quickAdd(id,button){
 if(state[addTo].includes(id))return openItem(id)
 button.disabled=true
 try{await loadRow(id)}catch{return message('Could not add this scent. Check your connection.')}finally{button.disabled=false}
 // The list, the search and the scroll position all stay, so the next one is one tap away.
 toggle(addTo,id,true)
 const has=state[addTo].includes(id)
 button.setAttribute('aria-pressed',String(has));button.setAttribute('aria-label',(has?'Added ':'Add ')+map[id][0]+' by '+map[id][1]);button.innerHTML=addMark(has)
 // The next name replaces this one, with nothing to clear first.
 if(has&&q){const box=$('.finder input');box?.addEventListener('focus',()=>setTimeout(()=>box.select()),{once:true})}
}
function paginate(n){limit+=n;scrollTo(0,0);results()}
// Gender and season live behind one button beside the search, so bottles come first.
function filterButton(){
 const on=[gender,season].filter(Boolean)
 return `<button type=button class=filterOpen data-on="${!!on.length}" aria-label="Filter${on.length?', '+esc(on.join(', ')):''}" onclick="openFilters()"><svg width=22 height=22 viewBox="0 0 24 24" fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round aria-hidden=true><path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx=16 cy=8 r=2.6 /><circle cx=8 cy=16 r=2.6 /></svg></button>`
}
function openFilters(){
 if(document.querySelector('dialog[open]'))return
 const audiences={women:'Women’s',men:'Men’s',unisex:'Unisex'},pick={gender,season}
 const tiles=(key,list,text=v=>v,draw=()=>'')=>`<div class=dayChoices role=group data-key="${key}">${list.map(v=>`<button type=button data-pick="${v}" aria-pressed="${pick[key]===v}">${draw(v)}<span>${text(v)}</span></button>`).join('')}</div>`
 const d=sheet('Filter',`${tiles('gender',Object.keys(audiences),v=>audiences[v])}${tiles('season',seasons,v=>v,v=>seasonIcon(v))}`)
 d.classList.add('filterSheet')
 // One tap filters and closes. Tapping a chosen tile clears it.
 for(const group of d.querySelectorAll('.dayChoices'))group.onclick=e=>{
  const button=e.target.closest('button'),key=group.dataset.key
  if(!button)return
  pick[key]=pick[key]===button.dataset.pick?'':button.dataset.pick
  d.close();({gender,season}=pick);limit=30;render()
 }
}
function followNote(v,accord=false,exact=""){pending++;browseAll=false;offset=0;compareId="";exactNote=exact;page='Discover';trail=[];detail=gender=season='';limit=30;family=accord?v:'';q=family||exact?'':v;railAt=0;render();scrollTo(0,0)}
function rate(n){
 const key='rating'+detail;changeRating(detail,n)
 $('#tuneRating').innerHTML=feedbackPanel(detail,state[key]<=2)
 save(state[key]?'Rating saved':'Rating cleared')
 const fitHost=$('.fitHost'),meta=$('.scentMeta')
 if(fitHost)fitHost.innerHTML=fitCard(map[detail])
 if(meta)meta.outerHTML=scentMeta(map[detail])
 deck=null
 const buttons=document.querySelectorAll('.personal button')
 buttons.forEach((b,i)=>{b.classList.toggle('lit',i<state[key]);b.setAttribute('aria-pressed',i+1===state[key])})
 $('.personal span').textContent=state[key]?state[key]+' / 5':'Rate this scent'
}
let detailSection='Scent'
function switchDetail(tab){
 detailSection=tab.textContent
 for(const b of tab.parentElement.children)b.setAttribute('aria-pressed',String(b===tab))
 for(const panel of document.querySelectorAll('[data-scent-panel]'))panel.hidden=panel.dataset.scentPanel!==detailSection
 if(detailSection==='Explore'&&!$('#matches').childElementCount)related()
}
// Someone's own rating sits with the basics. Tapping it opens the stars in My log. A bottle
// they have but never rated shows the stars right here, so rating it is one tap.
function scentMeta(r){
 const stars=state['rating'+r[8]],basics=[r[9],r[2]].filter(Boolean).map(esc).join(' · ')
 return `<p class="scentMeta muted">${basics}${stars?`${basics?' · ':''}<button type=button onclick="openRating()" aria-label="Your rating, ${stars} out of 5. Change">★ ${stars}</button>`:state.Shelf.includes(r[8])||state.Samples.includes(r[8])?`<span class=rateNow role=group aria-label="Rate it">${[1,2,3,4,5].map(n=>`<button type=button aria-label="${n} ${n===1?'star':'stars'}" onclick="rate(${n})">★</button>`).join('')}</span>`:''}</p>`
}
function details(){
 let r=map[detail],owned=state.Shelf.includes(detail),when=seasonOf(r)
 let facts=[['Gender',r[9]||'Unlisted'],['Released',r[2]||'Unlisted'],['Rating',Number(r[10])?Number(r[10]).toFixed(2)+' / 5':'Unrated']]
 return `<div class="panel detail">
 <div class="portrait" style="position:relative">${art(detail)}${owned?onShelf():''}${photoControls()}</div>
 <button class=houseLink data-house="${esc(r[1])}" onclick="visitHouse(this.dataset.house)">${brandRef(r[1],'display')}${icon("right",15)}</button>${scentTitle(r[0],r[1],'h1')}
 ${scentMeta(r)}
 ${studio(r)}${advisorRow(r)}
 <div class="profileTabs fragranceTabs" role=group aria-label="Fragrance sections">${['Scent','My log','Explore'].map(t=>`<button aria-pressed="${detailSection===t}" onclick="switchDetail(this)">${t}</button>`).join('')}</div>
 <section data-scent-panel="Scent" ${detailSection==='Scent'?'':'hidden'}>
 <div class=fitHost>${fitCard(r)}</div>${learnedCard(detail)}${discoveryContext(r)}${accordChart(r)}
 <section class=notesCard><h2>Notes</h2>${pyramid(r)}</section>${seasonGallery(when,r)}
 <details class=signal><summary>About this fragrance</summary>${r[6]?'<p>By '+esc(r[6])+'</p>':''}
 <div class=facts>${facts.map(([a,b])=>'<div><small>'+a+'</small>'+esc(b)+'</div>').join('')}</div>
 ${r[11]?'<p class=muted>Based on '+Number(r[11]).toLocaleString()+' Fragrantica ratings</p>':''}
 </details></section>
 <section data-scent-panel="My log" ${detailSection==='My log'?'':'hidden'}>
 ${owned?'':`<button class="chip wide" aria-pressed="${state.wears.some(w=>w.id===detail&&w.day===localDay())}" onclick="logWear();render()">${state.wears.some(w=>w.id===detail&&w.day===localDay())?'Worn today ✓':'Wear today'}</button>`}${inventoryControls()}${testPanel(detail)}
 <section class=impressionCard><h2>My impressions</h2><div class="personal" role=group aria-label="My rating">${[1,2,3,4,5].map(v=>`<button aria-label="${v} ${v===1?'star':'stars'}" aria-pressed="${(state['rating'+detail]||0)===v}" class="${state['rating'+detail]>=v?'lit':''}" onclick="rate(${v})">★</button>`).join('')}<span class=muted>${state['rating'+detail]?state['rating'+detail]+' / 5':'Rate this scent'}</span></div><textarea aria-label="My impressions" placeholder="How did it wear on your skin?" rows=3 data-note="${detail}" onchange="keepNote(this)">${esc(state['note'+detail]||'')}</textarea></section><div id=tuneRating>${feedbackPanel(detail)}</div>
 </section>
 <section data-scent-panel="Explore" ${detailSection==='Explore'?'':'hidden'}>
 ${shelfSpotlight(r)}
 ${owned?'':whereToGet(r)}<section class=similarCard><h2>Similar fragrances</h2><div id=matches></div></section>${owned?whereToGet(r):''}</section></div>`
}
// `stay` leaves the screen as it is, for adding several in a row.
function toggle(k,id,stay=false){
 const has=state[k].includes(id)
 if(has&&k==='Shelf'&&!confirm('Remove '+map[id][0]+' from your shelf? Your wear history, bottle details and notes will stay.'))return
 if(!setCollection(state,k,id))return
 if(k==='Shelf'&&state.trials?.[id])state.trials[id].stage=has?'Archived':'Purchased'
 if(k==='Samples'&&has&&state.trials?.[id])state.trials[id].stage='Archived'
 if(k==='Wishlist'&&!has&&state.trials?.[id]?.stage==='Passed')state.trials[id].stage='Archived'
 if(k==='Samples'&&!has){
 state.Wishlist=state.Wishlist.filter(x=>x!==id)
 if(state.trials?.[id])state.trials[id].stage='Sampled'
 }
 invalidatePicks()
 const label={Shelf:'shelf',Wishlist:'wishlist',Samples:'samples'}[k]
 // It says so better than a small message. From the list, where people often add several in a
 // row, only the very first bottle gets it. The tick is enough for the rest.
 const moment=k==='Shelf'&&!has&&!(stay&&state.Shelf.length>1)
 save(moment?'':(has?'Removed from ':'Added to ')+label)
 if(k==='Wishlist'&&page!=='Wishlist'){
  document.querySelectorAll('[data-wish="'+id+'"]').forEach(el=>{
   el.setAttribute('aria-pressed',String(!has))
   el.setAttribute('aria-label',wishLabel(id))
   el.classList.toggle('landed',!has)
  })
  return
 }
 deck=null;slide=0;if(!stay)render()
 if(moment)wearMoment(id,true)
}
const wishLabel=id=>(state.Wishlist.includes(id)?'Remove ':'Add ')+map[id][0]+(state.Wishlist.includes(id)?' from wishlist':' to wishlist')
const onShelf=()=>`<span class=onShelf><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10l4 4 8-8"/></svg>On shelf</span>`
// Both looks are drawn at once, so a tap only has to change one into the other.
const heartPath='M12 20.4C11.700 20.400 11.400 20.300 11.150 20.100C6.500 16.500 3 13.300 3 9.150C3 6.350 5.150 4.250 7.800 4.250C9.500 4.250 11.050 5.100 12 6.550C12.950 5.100 14.500 4.250 16.200 4.250C18.850 4.250 21 6.350 21 9.150C21 13.300 17.500 16.500 12.850 20.100C12.600 20.300 12.300 20.400 12 20.400Z'
// Each has its own color. One shared by all would vanish with the first heart that is hidden.
let hearts=0
const heartMark=(n=++hearts)=>`<svg width=23 height=23 viewBox="0 0 24 24" aria-hidden=true><defs><linearGradient id=heartRed${n} x1=0 y1=0 x2=0 y2=1><stop offset=0 stop-color="#ee6076"/><stop offset=1 stop-color="#b3203f"/></linearGradient></defs><circle class=heartRing cx=12 cy=12.500 r=11 /><path class=heartLine d="${heartPath}"/><path class=heartFill fill="url(#heartRed${n})" d="${heartPath}"/></svg>`
const heart=id=>state.Shelf.includes(id)?'':`<button class=wishAction data-wish="${id}" aria-label="${esc(wishLabel(id))}" aria-pressed="${state.Wishlist.includes(id)}" onclick="toggle('Wishlist','${id}')">${heartMark()}</button>`
function art(id,row=map[id]){
 return bottleImage(id,row)
}
function card(id,list=false,why=''){
 const r=map[id]
 if(list)return preview(r)
 return `<div class="card${page==='Shelf'||state.Shelf.includes(id)?'':' hearted'}"><button class="tile bottleTile" onclick="openItem('${id}')">
 <span class=tileImage>${art(id)}${cardMark(r[1])}</span>
 <span class=tileCopy>${scentTitle(r[0],r[1])}<p>${esc(why||r[7].slice(0,2).join(' · '))}</p></span></button>
 ${page==='Shelf'?'':state.Shelf.includes(id)?onShelf():heart(id)}</div>`
}
// What to wear leads once there is a bottle to wear. Below it come at most one
// question or offer, today's picks, and then friends and the Friday drop.
const dayHead=(now=new Date())=>`<h2 class=dayHead>${now.toLocaleDateString('en-US',{weekday:'long'})} <span>${now.toLocaleDateString('en-US',{month:'long',day:'numeric'})}</span></h2>`
function home(){
 const wear=rotationCard(),prompt=homePrompt()
 // A plan that is about to change is worth saying first, even beside another question.
 return `${dayHead()}${premiumPrompt()}${wear}${state.Shelf.length?'':`<button type=button class=toolRow onclick="go('Add')">${icon('Add',22)}<span>Add your first bottle</span>${icon('right',18)}</button>`}${memoryCard()}${wear?prompt:''}<div id=cover>${todaysCover()}</div>${wear?'':prompt}${friendsStrip()}${dropCard()}`
}
function todaysCover(){
const profile=makeProfile(tasteProfile())
const score=r=>evaluateFit(scentVector(r[7],notesOf(r)),profile,false,stageNotes(r))?.score??50
const turn=Math.floor(Date.parse(localDay())/86400000)%4
 const fallback=featured.slice(turn).concat(featured.slice(0,turn)).sort((a,b)=>score(map[b])-score(map[a]))
 const order=availablePicks(deck?.length?deck:dailySet)
 if(!order.length&&!picksFailed){deck=null;return coverHead()+`<section class="campaign pickLoading" role=status aria-label="Finding your picks"><div class=poster></div><div class=caption><h2>Finding your picks</h2></div></section>`}
 deck=order.length?order:availablePicks(fallback)
 return cover(deck)}
const manual=()=>`<button class="chip wide" onclick="customSearch={page,filter:currentFilter()};addCustom(page==='Add'||page==='Discover'?q:'')">+ Add a custom fragrance</button>`
// The rail stays inside the page. Its edges fade only where there is more to see.
let railAt=0
function tuneRail(){
 const rail=$('.filterRail')
 if(!rail)return
 const update=()=>{
  railAt=rail.scrollLeft
  rail.style.setProperty('--before',Math.min(30,Math.max(0,railAt))+'px')
  rail.style.setProperty('--after',Math.min(30,Math.max(0,rail.scrollWidth-rail.clientWidth-railAt-1))+'px')
 }
 rail.scrollLeft=railAt
 const active=rail.querySelector('.active')
 if(active){
  const from=active.offsetLeft-rail.offsetLeft
  if(from<rail.scrollLeft||from+active.offsetWidth>rail.scrollLeft+rail.clientWidth)rail.scrollLeft=from-(rail.clientWidth-active.offsetWidth)/2
 }
 rail.addEventListener('scroll',update,{passive:true})
 rail.querySelectorAll('img').forEach(img=>img.addEventListener('load',update,{once:true}))
 update()
}
function selectFamily(button){
 const rail=button.parentNode
 rail.scrollTo?.({left:button.offsetLeft-rail.offsetLeft-(rail.clientWidth-button.offsetWidth)/2,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})
 for(const chip of button.parentNode.querySelectorAll('[data-family]')){
  chip.classList.toggle('active',chip===button)
  chip.setAttribute('aria-pressed',String(chip===button))
 }
}
function browse(){return `<div class=panel><div class=discoverTitle><h1>${compareId?'Choose a scent':page==='Add'?'Add to '+addTo.toLowerCase():'Discover'}</h1></div>${compareBanner()}<div class=finder>${icon("search",20)}<input type=search placeholder="${exactNote?'Search within '+esc(exactNote):'Fragrance, brand or note'}" aria-label="Search" value="${esc(q)}" oninput="q=this.value;limit=30;results()">${page==='Add'?'':filterButton()}</div>${page==='Add'?`<div class=addWays>${addTo==='Shelf'?scanRow():''}<button type=button class=addWay onclick="customSearch={page,filter:currentFilter()};addCustom(q)">${icon('Add',22)}<span><strong>Custom scent</strong><small>Not in the catalog</small></span></button></div>`:`<div class="chips filterRail">${noteChip()}${['',...(family&&!families.includes(family)?[family]:[]),...families].map(f=>`<button class="chip ${family===f?'active':''}" aria-pressed="${family===f}" data-family="${esc(f)}" onclick="family=this.dataset.family;browseAll=!family;if(!family&&exactNote)return setNote('');limit=30;selectFamily(this);results()">${esc(f||'All')}</button>`).join('')}</div>`}<div id=presets></div><div id=results></div></div>`}
function profile(){return `<div class="panel personalpage">${personalPage()}</div>`}
// Only the name and brand are needed. The rest helps scores and can wait, so it is
// folded away. `create` reads fields by name, so their order here is free to change.
const customFields=[['year','Year','inputmode=numeric pattern="[0-9]{4}" title="Four digits, like 2015"'],['top','Top notes'],['heart','Heart notes'],['base','Base notes'],['perfumer','Perfumer'],['accords','Accords','placeholder="woody, citrus"']]
let customName=''
function custom(){return `<form class="panel customForm" onsubmit="create(event)"><h1>Custom scent</h1>
 <label>Name<input name=title maxlength=140 required pattern=".*\\S.*" autocomplete=off value="${esc(customName)}"></label>
 <label>Brand<input name=house maxlength=140 required pattern=".*\\S.*" autocomplete=off></label>
 <details><summary>Add notes and details</summary><p class=muted>Notes and accords let KOLONE score it. Separate them with commas.</p>
 ${customFields.map(([key,label,extra=''])=>`<label>${label}<input name=${key} maxlength=140 autocomplete=off ${extra}></label>`).join('')}
 <label>Made for<select name=audience><option value="">Not sure</option><option value=unisex>Everyone</option><option value=men>Men</option><option value=women>Women</option></select></label></details>
 <button class="pill wide">Add to ${customList().toLowerCase()}</button></form>`}
// It goes on the list they were adding to. From anywhere else, that is the shelf.
const customList=()=>customFrom==='Add'?addTo:'Shelf'
function addCustom(name=''){customName=name.trim().slice(0,140);go('Custom')}
// Back to where they were. A search that found nothing should not be lost.
let customSearch=null
function leaveCustom(){
 const from=customFrom==='Custom'?'Shelf':customFrom,kept=customSearch
 go(from,addTo)
 if(kept&&from===kept.page){({q,gender,season,family,exactNote}=kept.filter);render()}
}
function create(e){
 e.preventDefault()
 const f=e.target.elements,v=k=>f[k].value.trim()
 const r=[v('title'),v('house'),v('year'),v('top'),v('heart'),v('base'),v('perfumer'),v('accords').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean),String(Date.now()),v('audience')]
 const list=customList()
 register(r);state.custom.unshift(r);state[list].unshift(r[8]);customName=''
 if(list!=='Shelf'){save('Added to '+list.toLowerCase());return go(list)}
 save('');go('Shelf');wearMoment(r[8],true)
}
// Tapping a button on a phone doesn't take the cursor out of a text box, so what someone
// just wrote is kept before the page changes. It always goes to the scent it was written for.
function keepNote(field=$('[data-note]')){
 if(!field)return
 const key='note'+field.dataset.note
 // Only what they typed counts. A note that another device just changed isn't put back.
 if(field.value===(field.defaultValue??(state[key]||'')))return
 state[key]=field.defaultValue=field.value;save('Notes saved')
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)keepNote()})
// The same for a wear test, which has its own Save button. What was typed waits until that
// scent is open again, and is only part of the shelf once it is saved.
let testDraft=null
function keepTest(form=$('[data-test]')){
 if(form?.dataset.edited)testDraft={id:form.dataset.test,values:Object.fromEntries(new FormData(form))}
}
function returnTest(form=$('[data-test]')){
 if(!form||form.dataset.test!==testDraft?.id)return
 for(const [k,v] of Object.entries(testDraft.values))if(form.elements[k])form.elements[k].value=v
 form.dataset.edited='true';form.closest('details').open=true
}
function render(){keepNote();keepTest();tasteKept=new Map();try{drawPage()}finally{tasteKept=null}}
function drawPage(){serial++;clearTimeout(searchTimer);
$('#tools').innerHTML=!detail&&page==='Profile'?`<button class="circle find" id=profileSettings aria-label="Settings" onclick="openSettings()"><svg width=23 height=23 viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden=true><path d="M10 2h4l.6 2.5 2 .9L19 4l2.5 3.8-1.9 1.9.3 2.4 2.1 1.5-1.6 4.1-2.7-.3-1.7 1.5-.2 2.6h-7.6L8 19l-1.7-1.6-2.7.3L2 13.6l2.1-1.5.3-2.4-1.9-1.9L5 4l2.4 1.4 2-.9Z"/><circle cx=12 cy=12 r=3.6 /></svg></button>`:!detail&&['Settings','Friends','Custom','Add'].includes(page)?`<button class="circle return" aria-label="${['Custom','Add'].includes(page)?'Back':'Back to profile'}" onclick="back()">${icon('back')}</button>`:(detail?`<button class="circle return" aria-label="Back" onclick="back()">${icon('back')}</button>`:'')+(detail||!['Discover','Add'].includes(page)?`<button class="circle find" aria-label="Search fragrances" onclick="go('Discover');document.querySelector('.finder input').focus()">${icon('search')}</button>`:'')
window.dock(page==="Settings"||page==="Friends"?"Profile":page==="Samples"?"Shelf":page,icon,go,openLogger);document.querySelector("body > .save")?.remove()
document.body.dataset.page=detail?'detail':page;let shelf=page==='Shelf'
if(detail.startsWith('house:')){showHouse(detail.slice(6));return}
main.innerHTML=detail?details():page==='Home'?home():page==='Profile'?profile():page==='Settings'?settingsPage():page==='Friends'?friendsPage():page==='Custom'?custom():shelf||page==='Wishlist'||page==='Samples'?collection():browse()
if($("#results"))results()
returnTest()
 if(detail&&detailSection==='Explore')related()
markPaged();setAir();wakeSea();overSky();placeCuts();decorateAccords();tuneRail();ratingRows();if(!detail&&page==='Settings'){checkOffline();checkReminders()}if(!detail&&page==='Friends')loadFriends(true)
 if(!detail&&page==='Home')planDaily().catch(()=>{issue('Daily picks');picksUnavailable()})
}
async function start(){
 if(!sessionId){
  main.removeAttribute('aria-busy')
  main.innerHTML='<section class=panel><h1>Reconnect to your shelf</h1><p>Connect to the internet to verify your account.</p><button class=pill onclick="location.reload()">Try again</button></section>'
  document.querySelector('nav')?.remove()
  document.querySelector('header').inert=true
  return
 }
 // Before the first paint, so the app never flashes behind it.
 const closed=requireInstall()
 try{
 const rows=[["Silver Mountain Water","Creed","1995","bergamot, mandarin orange","green tea, black currant","musk, sandalwood, petitgrain, galbanum","Olivier Creed, Pierre Bourdon",["citrus","green","fruity","musky","woody"],"472","unisex","4.18","7538"],["Bal d’Afrique","Byredo","2009","amalfi lemon, tagetes, black currant, bergamot, african orange flower","violet, cyclamen, jasmine","vetiver, musk, amber, virginia cedar","Jérôme Epinette",["aromatic","citrus","woody","floral","fresh spicy"],"6458","unisex","4.14","11988"],["Philosykos","Diptyque","1996","fig leaf, fig","green notes, coconut","fig tree, woody notes, cedar","Olivia Giacobetti",["green","woody","sweet","fresh","fruity"],"3865","unisex","4.17","8334"],["Baccarat Rouge 540","Maison Francis Kurkdjian","2015","saffron, jasmine","amberwood, ambergris","fir resin, cedar","Francis Kurkdjian",["woody","amber","warm spicy","fresh spicy","aromatic"],"33519","unisex","3.86","20435"]]
 ;[...rows,...state.custom,...Object.values(state.saved||{}).filter(Boolean)].forEach(register)
 let missing=[...new Set([...state.Shelf,...state.Wishlist,...state.Samples])].filter(i=>!map[i])
 try{const cached=JSON.parse(local.get('daily'));if(cached?.version===discoveryVersion&&cached.day===Date.parse(localDay())/86400000&&cached.selected?.length){cached.selected.forEach(register);dailySet=availablePicks(cached.selected.map(r=>r[8]))}}catch{}
 render();main.removeAttribute('aria-busy')
 local.put('launchMs',String(Math.round(performance.now())))
 const notice=local.get('notice');if(notice){local.put('notice','');message(notice)}
 syncVault()
 if(!closed){
  if(!arrive())firstVisit()
  startHabits()
 }
 for(let n=0;n<missing.length;n+=6)await Promise.allSettled(missing.slice(n,n+6).map(loadRow))
 if(missing.length&&!detail&&['Home','Shelf','Samples','Wishlist'].includes(page))render()
 if(missing.some(i=>!map[i]))message('Some bottles are offline. Your shelf is intact.')
 }catch(e){main.removeAttribute('aria-busy');console.error(e.stack);main.innerHTML='<button onclick="location.reload()">Retry loading KOLONE</button>'}
}
start()
function enter(){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
 // The browser runs these by itself, so they stay smooth while a new page is still loading.
 arriving?.cancel()
 arriving=main.animate?.([{opacity:.5,transform:`translateY(${detail?18:9}px)`},{opacity:1,transform:'none'}],{duration:320,easing:'cubic-bezier(.165,.84,.44,1)'})
 main.querySelectorAll('.rail .card,.grid:not(.rail) .card:nth-child(-n+4),.panel>h1,.copy h1,.copy p').forEach((el,i)=>el.animate?.([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:420,delay:i*45,easing:'cubic-bezier(.215,.61,.355,1)',fill:'backwards'}))
}

