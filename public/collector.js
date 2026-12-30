function ranking(arr){const counts=new Map()
 for(const a of arr)counts.set(a,(counts.get(a)||0)+1)
 return [...counts].sort((a,b)=>b[1]-a[1])
}
function ratedIds(){return Object.keys(state).filter(k=>/^rating\d+$/.test(k)&&state[k]).sort((a,b)=>state[b]-state[a]).map(k=>k.slice(6))}
let profileSection='Taste'
function viewSection(section){
 profileSection=section
 for(const el of document.querySelectorAll('[data-section]'))el.hidden=el.dataset.section!==section
 for(const el of document.querySelectorAll('.profileTabs button'))el.setAttribute('aria-pressed',String(el.textContent===section))
 if(section==='Activity')ratingRows()
}
function personalPage(){
 const bottles=state.Shelf.map(i=>map[i]).filter(Boolean)
 const top=ranking(bottles.flatMap(r=>r[7])).slice(0,5)
 const rated=ratedIds()
 return `<section class=me><h1>${esc(state.name||'My profile')}</h1><button class="circle pencil" aria-label="Edit profile" onclick="editCollector()"><svg viewBox="0 0 24 24" width="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden=true><path d="M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4"/></svg></button>
 <p>${[['Shelf',bottles.length,bottles.length===1?'bottle':'bottles'],['Rated',rated.length,'rated'],...state.Wishlist.length?[['Wishlist',state.Wishlist.length,'wanted']]:[]].map(([k,n,text])=>`<button onclick="${k==='Rated'?'showRatings()':"go('"+k+"')"}"><b>${n}</b> ${text}</button>`).join('')}</p></section>
 <div class=profileTabs role=group aria-label="Profile sections">${['Taste','Activity'].map(k=>`<button aria-pressed="${profileSection===k}" onclick="viewSection(this.textContent)">${k}</button>`).join('')}</div>
 <div data-section=Taste ${profileSection==='Taste'?'':'hidden'}>${tasteLead()}
 ${bottles.length>1?`<section class=analysis><h2>On your shelf</h2>${top.map(([a,n])=>`<button class=bar onclick="followNote(this.firstElementChild.textContent,true)"><span>${esc(a)}</span><i><b style="width:${100*n/bottles.length}%;--shade:${accordShade(a)}"></b></i><strong>${n===bottles.length?'All':n} of ${bottles.length}</strong></button>`).join('')}</section>`:''}
 ${dna()}${followingHouses()}
 </div><div data-section=Activity ${profileSection==='Activity'?'':'hidden'}>${monthlyReport()}${letterCard()}${journal()}
 <section class=analysis id=rated><h2>My ratings</h2><div id=ratingRows>${rated.length?'Loading…':'<p>Rate a fragrance to see it here.</p><button class=link onclick="go(\'Discover\')">Explore fragrances '+icon('right',18)+'</button>'}</div></section>
 </div>${friendsLink()}<dialog id=settings aria-labelledby=profileTitle><form onsubmit="saveCollector(event)"><div class=row><h2 id=profileTitle>Edit profile</h2><button type=button class=close onclick="this.closest('dialog').close()">Cancel</button></div><label>Display name<input name=display maxlength=40 placeholder="Your name" value="${esc(state.name)}"></label>
 <h3>Favorite accords</h3><div class=familyGrid>${families.map(f=>familyTile(f,state.prefs.includes(f))).join('')}</div>
 <label>Accords to avoid, separated by commas<input name=avoid maxlength=250 value="${esc((state.avoid||[]).join(', '))}"></label><div class=saveFoot><button class="pill wide">Save changes</button></div></form></dialog>`
}
function editCollector(){
 const d=$('#settings')
 d.querySelector('form').reset()
 for(const b of d.querySelectorAll('.joinFamily'))b.setAttribute('aria-pressed',String(state.prefs.includes(b.dataset.label)))
 for(const b of d.querySelectorAll('.joinFamily'))b.onclick=()=>b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true'))
 present(d,'page')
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
 const draw=rows=>{el.innerHTML=rows.map(r=>r?preview(r,'★ '+state['rating'+r[8]]+' / 5'):'<p>Could not load this fragrance.</p>').join('')+(ids.length>ratingLimit?'<button class="chip wide" onclick="ratingLimit+=6;ratingRows()">Show more</button>':'')}
 const shown=ids.slice(0,ratingLimit)
 // Drawn at once when they are all here, so coming back lands on the same row.
 if(shown.every(id=>map[id]))return draw(shown.map(id=>map[id]))
 const rows=await Promise.all(shown.map(id=>loadRow(id).catch(()=>null)))
 if(el.isConnected)draw(rows)
}
