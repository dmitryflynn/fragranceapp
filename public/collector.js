function ranking(arr){const counts=new Map()
 for(const a of arr)counts.set(a,(counts.get(a)||0)+1)
 return [...counts].sort((a,b)=>b[1]-a[1])
}
function ratedIds(){return Object.keys(state).filter(k=>/^rating\d+$/.test(k)&&state[k]).sort((a,b)=>state[b]-state[a]).map(k=>k.slice(6))}
let profileSection='Overview'
function viewSection(section){
 profileSection=section
 for(const el of document.querySelectorAll('[data-section]'))el.hidden=el.dataset.section!==section
 for(const el of document.querySelectorAll('.profileTabs button'))el.setAttribute('aria-pressed',String(el.textContent===section))
 if(section==='Activity')ratingRows()
}
function personalPage(){
 const bottles=state.Shelf.map(i=>map[i]).filter(Boolean)
 const top=ranking(bottles.flatMap(r=>r[7])).slice(0,5)
 const favorites=ranking(bottles.flatMap(distinctNotes)).slice(0,4)
 const rated=ratedIds()
 const prefs=state.prefs
 return `<section class=collector>
 <div class=coverphoto><button class=pencil aria-label="Edit profile" onclick="editCollector()"><svg viewBox="0 0 24 24" width="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4"/></svg></button>
 <div class=monogram>${state.name?esc(state.name.trim().split(/\s+/).slice(0,2).map(v=>v[0]).join('').toUpperCase()):'<img src="icon.svg" alt="" width=64>'}</div>
 <small>Collector profile</small><h1>${esc(state.name||'My profile')}</h1></div>
 <div class=metrics>${[['Shelf',bottles.length],['Wishlist',state.Wishlist.length],['Rated',rated.length]].map(([k,n])=>`<button onclick="${k==='Rated'?'showRatings()':"go('"+k+"')"}"><strong>${n}</strong>${k}</button>`).join('')}</div>
 </section>
 <div class=profileTabs role=group aria-label="Profile sections">${['Overview','Taste','Activity'].map(k=>`<button aria-pressed="${profileSection===k}" onclick="viewSection(this.textContent)">${k}</button>`).join('')}</div>
 <div data-section=Overview ${profileSection==='Overview'?'':'hidden'}>${monthlyReport()}${followingHouses()}</div>
 <div data-section=Taste ${profileSection==='Taste'?'':'hidden'}>${dna()}
 ${bottles.length===1?`<section class=analysis><h2>Scent signature</h2><p>Accords in ${inlineScent(bottles[0])}</p><div class="chips wrap">${top.map(([a])=>`<button class=chip onclick="followNote(this.textContent,true)">${esc(a)}</button>`).join('')}</div></section>`:top.length?`<section class=analysis><h2>Scent signature</h2><p>Share of your ${bottles.length} bottles with each accord.</p>
 ${top.map(([a,n])=>`<button class=bar onclick="followNote(this.firstElementChild.textContent,true)"><span>${esc(a)}</span><i><b style="width:${100*n/bottles.length}%"></b></i><strong>${Math.round(n/bottles.length*100)}%</strong></button>`).join('')}</section>`:''}
 <section class=analysis><div class=row><h2>${favorites.length?(bottles.length===1?'On your shelf':'Most collected notes'):'Explore notes'}</h2></div><p>${favorites.length?'Tap a note to explore more fragrances with it.':'Tap an ingredient to find fragrances that use it.'}</p>
 <div class=ingredients>${(favorites.length?favorites.map(x=>x[0]):['bergamot','jasmine','sandalwood','vanilla']).map(noteTile).join('')}</div></section>
 <section class=analysis><div class=row><h2>Preferences</h2><button class=link onclick="editCollector()">Edit ${icon('right',16)}</button></div>
 ${prefs.length?`<div class="chips wrap">${prefs.map(f=>`<button class=chip onclick="followNote(this.textContent,true)">${esc(f)}</button>`).join('')}</div>`:'<button class="wide pill" onclick="editCollector()">Choose your accords</button>'}</section>
 </div><div data-section=Activity ${profileSection==='Activity'?'':'hidden'}>${journal()}
 <section class=analysis id=rated><h2>My ratings</h2><div id=ratingRows>${rated.length?'Loading…':'<p>Rate a fragrance to see it here.</p><button class=link onclick="go(\'Discover\')">Explore fragrances →</button>'}</div></section>
 </div><dialog id=settings aria-labelledby=profileTitle><form onsubmit="saveCollector(event)"><div class=row><h2 id=profileTitle>Edit profile</h2><button type=button class=close onclick="this.closest('dialog').close()">Cancel</button></div><label>Display name<input name=display maxlength=40 placeholder="Your name" value="${esc(state.name)}"></label>
 <h3>Favorite accords</h3><p>Choose the scents you want to see on Home.</p><div class=familyGrid>${families.map(f=>familyTile(f,prefs.includes(f))).join('')}</div>
 <label>Accords to avoid, separated by commas<input name=avoid maxlength=250 value="${esc((state.avoid||[]).join(', '))}"></label><button class="pill wide">Save changes</button></form></dialog>`
}
function editCollector(){
 const d=$('#settings')
 d.querySelector('form').reset()
 for(const b of d.querySelectorAll('.joinFamily'))b.setAttribute('aria-pressed',String(state.prefs.includes(b.dataset.label)))
 for(const b of d.querySelectorAll('.joinFamily'))b.onclick=()=>b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true'))
 d.showModal()
}
function saveCollector(e){
 e.preventDefault()
 state.name=e.target.elements.display.value.trim()
 state.prefs=[...e.target.querySelectorAll('.joinFamily[aria-pressed=true]')].map(b=>b.dataset.label)
 state.avoid=e.target.elements.avoid.value.toLowerCase().split(',').map(x=>x.trim()).filter(x=>x&&!state.prefs.includes(x))
 local.put('welcomed','yes');local.put('daily','null');dailySet=[];dailyKey='';dailyPending='';deck=null
 save('Profile saved');$('#settings').close();render()
}
function showRatings(){viewSection('Activity');$('#rated').scrollIntoView({block:'start'})}
let ratingLimit=6
async function ratingRows(){
 const el=$('#ratingRows'),ids=ratedIds()
 if(!el||!ids.length||profileSection!=='Activity')return
 const rows=await Promise.all(ids.slice(0,ratingLimit).map(id=>loadRow(id).catch(()=>null)))
 if(!el.isConnected)return
 el.innerHTML=rows.map(r=>r?preview(r,'★ '+state['rating'+r[8]]+' / 5'):'<p>Could not load this fragrance.</p>').join('')+(ids.length>ratingLimit?'<button class="chip wide" onclick="ratingLimit+=6;ratingRows()">Show more</button>':'')
}
