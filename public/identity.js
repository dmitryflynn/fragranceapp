const moods=['#dceafa','#faeed9','#ebf0de','#f9e4da']
const notes=['Bergamot · Green tea · Musk','Bergamot · Violet · Vetiver','Fig leaf · Coconut · Cedar','Saffron · Jasmine · Amberwood']
const accordPaths={
 woody:'M12 2 5 11h3l-5 7h18l-5-7h3L12 2Zm0 16v4',
 citrus:'M2 7a10 10 0 0 0 20 0H2Zm3 0a7 7 0 0 0 14 0M12 7v7m0-7-5 5m5-5 5 5',
 floral:'M9 9C3 1 1 12 7 12c-8 4 0 11 3 5 1 7 10 3 6-3 8 1 6-9-1-6 2-7-7-8-6 1Zm5 3a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
 sweet:'M8 7 3 4v5l-2 3 5 1M16 17l5 3v-5l2-3-5-1M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0Zm-9 5 4-11m-1 12 4-10',
 fresh:'M2 8h11a3 3 0 1 0-3-3M3 12h16a2.5 2.5 0 1 0-2.5-2.5M5 16h9a3 3 0 1 1-3 3',
 amber:'m12 2 8 6-2 11-9 3-6-9 9-11Zm0 0 3 9-6 11m-6-9 12-2 5-3m-5 3 3 8',
 aromatic:'M5 21 17 4M9 15Q2 14 4 7q6 1 5 8Zm4-6Q10 3 17 2q1 5-4 7Zm-3 6q5-6 11-3-4 7-11 3Z',
 green:'M4 20 15 9M6 18C1 6 14 7 20 3c1 10-2 19-14 15Z',
 vanilla:'M4 20Q11 17 17 4l3-1Q15 18 4 20ZM9 21q9-2 12-12M4 4l5 6M4 10l5-6M3 7h7',
 leather:'M8 3q4 5 8 0l5 5q-5 4 0 9l-5 4q-4-4-8 0l-5-4q5-5 0-9l5-5Zm1 6-1 3m3 3h2m3-3-1-3',
 musky:'M3 20 16 7M6 17C4 8 13 2 21 3q0 6-4 9l-5 1 2 2q-3 3-8 2Z',
 fruity:'M12 9Q5 4 3 11q0 8 6 10l3-1 3 1q6-2 6-10-2-7-9-2Zm0 0-2-6m3 3q0-5 6-4-1 5-6 4Z',
 powdery:'M5 12q-5-6 3-7 4-6 8 0 8-1 5 6 3 6-4 6H7q-7 0-2-5Zm2 8h.1m5 1h.1m5-1h.1',
 aquatic:'M12 2Q5 11 5 14a7 7 0 0 0 14 0q0-3-7-12Zm-3 12q0 3 3 3',
 oud:'M4 16 16 4l4 4L8 20H4v-4Zm2-2 4 4M8 3q3 2 0 4M15 15q6 2 2 6'
}
function decorateAccords(){
 document.querySelectorAll('.chips button.chip').forEach(b=>{
  const name=b.textContent.trim().toLowerCase()
  if(!name||name==='all'||b.querySelector('svg'))return
  const path=Object.hasOwn(accordPaths,name)?accordPaths[name]:/floral|rose|lavender|iris|violet/.test(name)?accordPaths.floral:/spic|herbal/.test(name)?accordPaths.aromatic:'M12 2q0 10-10 10 10 0 10 10 0-10 10-10Q12 12 12 2Z'
  b.insertAdjacentHTML('afterbegin',`<svg class=noteIcon width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`)
 })
}
let deck=null,slide=0,touchX,touchY
function cover(order){
 if(!order.length)return `${rotationCard()}<section class="signal noPick"><h2>Discover something new</h2><button class="pill wide" onclick="go('Discover')">Explore the catalog</button></section><div id=matches></div>`
 slide%=order.length
 const id=order[slide],r=map[id],n=featured.includes(id)?featured.indexOf(id):Number(id)%moods.length,match=fit(r)
 return `<section class="campaign c${n}" aria-label="Featured fragrances" style="--wash:${moods[n]}">
 <button class=poster aria-label="Open ${esc(r[0])}" onclick="openItem('${id}')">${bottleImage(id,r,true)}</button>
 <small class=pick>${icon('star',16)} ${match?match.score+'/100 scent fit':'Discover today'}</small>${state.Shelf.includes(id)?onShelf():''}
 <div class=caption><button class=heroBrand aria-label="Visit ${esc(r[1])}" onclick="visitHouse(map['${id}'][1])">${brandRef(r[1],'display')}</button>${scentTitle(r[0],r[1],'h1')}<p>${esc(notesOf(r).slice(0,3).join(' · ')||r[7].join(' · '))}</p>
 <div class=heroActions><button class=pill onclick="openItem('${id}')">View fragrance ${icon('right',18)}</button>${heart(id)}</div></div>
 </section><div class=steps>${order.map((i,j)=>`<button aria-label="Show ${esc(map[i][0])}" aria-pressed="${j===slide}" onclick="advance(${j})"><i></i></button>`).join('')}</div>
 ${welcome()}${rotationCard()}${order.length>1?`<div class="row section recommendations"><h2>More for you</h2><button class=link onclick="go('Discover')">Explore all ${icon('right',16)}</button></div>
 <div class="grid rail">${order.filter(i=>i!==id).map(i=>card(i)).join('')}</div>`:''}
 <h2 class=section>${state.Shelf.length||state.prefs.length||state.Wishlist.length||state.Samples.length?'Based on your taste':'Your scent profile'}</h2><div id=matches></div>`
}
function advance(i){
 const restoreStep=document.activeElement?.closest?.('.steps')
 const count=deck?.length||dailySet.length||4;slide=(i+count)%count
 const old=$('#matches')
 main.innerHTML=home()
 if(old)$('#matches').replaceWith(old)
 if(restoreStep)document.querySelector('.steps [aria-pressed=true]')?.focus({preventScroll:true})
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)gsap.from('.campaign .caption',{opacity:0,y:7,duration:.28})
}
document.addEventListener('touchstart',e=>{
 touchX=null
 if(e.target.closest('.campaign')&&e.touches.length===1){touchX=e.touches[0].clientX;touchY=e.touches[0].clientY}
},{passive:true})
document.addEventListener('touchend',e=>{
 if(touchX===null||!$('.campaign'))return
 const dx=e.changedTouches[0].clientX-touchX,dy=e.changedTouches[0].clientY-touchY
 if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.4)advance(slide-Math.sign(dx))
 touchX=null
},{passive:true})
function collection(){
 const owned=page==='Shelf',ids=state[page]
 return `<div class=collection><h1>${owned?(state.name?esc(state.name)+'’s shelf':'My shelf'):page==='Samples'?'My samples':'Wishlist'}</h1>
 <div class=segment>${['Shelf','Samples','Wishlist'].map(p=>`<button aria-pressed="${page===p}" onclick="go('${p}')">${p} <b>${state[p].length}</b></button>`).join('')}</div>
 ${ids.length?storeGrid():`<section class=bare><svg viewBox="0 0 190 106" width="178" fill="none" stroke="#63819b" stroke-width="1.4"><ellipse cx="95" cy="89" rx="90" ry="8" fill="#dbeafa" stroke="none"/><rect x="23" y="44" width="39" height="43" rx="7"/><path d="M35 44V34H50V44M33 62H52M33 67H52"/><rect x="69" y="27" width="53" height="61" rx="15" fill="#c9e5fb" stroke="#142a3b" stroke-width="3"/><path d="M83 12H108L103 22H88Z" fill="#142a3b" stroke="none"/><circle cx="95" cy="58" r="11" fill="#fff"/><path d="M144 49V39H158V49M130 75Q130 53 144 49H158Q172 53 172 75Q172 87 163 87H139Q130 87 130 75Z"/></svg>
 <h2>${owned?'Your first bottle':page==='Samples'?'Try before you buy':'Save a scent for later'}</h2><p>${owned?'Add a fragrance you own to start your collection.':page==='Samples'?'Open a fragrance and tap Track sample. Log wears before committing to a bottle.':'Tap the heart on a fragrance to keep it here.'}</p>
 <button class=pill onclick="go('${owned?'Add':'Discover'}')">${owned?'Add a fragrance':'Explore fragrances'} ${icon('right',18)}</button></section>`}
 </div>`
}
