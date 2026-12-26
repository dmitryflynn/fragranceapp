// Home shows one of these at a time. A question about a wear comes first because it
// expires. Closing an offer means nothing else is offered until tomorrow.
function homePrompt(){
 if(wearAsks())return ''
 return checkinCard()||(local.get('promptRest')===localDay()?'':welcome()||reminderPrompt())
}
function restPrompt(button,key){
 local.put(key,'yes');local.put('promptRest',localDay())
 button.parentElement.remove()
}
function welcome(){
 if(local.get('welcomed')||state.name||state.Shelf.length||state.prefs.length)return knownPrompt()
 return `<div class="signal invitation"><button onclick="buildProfile()"><strong>Find your scent profile</strong><br>Choose the accords you love ${icon('right',15)}</button><button class=circle aria-label="Dismiss" onclick="restPrompt(this,'welcomed')">${icon('close',18)}</button></div>`
}
// Settings is five groups in the order people look for them. Rare tools sit inside
// a closed row. Error details only appear when there has been an error.
function settingsPage(){
 const link=(href,text)=>`<a class=gapLink href="${href}"><span>${text}</span>${icon('right',18)}</a>`
 const hidden=historyList('hiddenPicks').length
 return `<div class="panel settingsPage"><h1 tabindex=-1>Settings</h1>
 <section class=analysis><h2>Account</h2>${link('/account','Account &amp; sign-in')}${globalThis.koloneSession?.owner?link('/invites','Invite friends'):''}
 ${vaultPanel()}</section>
 ${premiumPanel()}
 ${reminderPanel()}
 <section class=analysis><h2>Your picks</h2><button class=gapLink onclick="buildProfile()"><span>Update my taste</span>${icon('right',18)}</button>
 <div class=leanPick role=group aria-label="Scents you lean toward"><strong>I lean toward</strong>${leanChips(v=>`onclick="setLean(this,'${v}')"`,v=>state.lean?.includes(v))}</div>
 <label class=seasonPref>Season<select onchange="useSeason(this.value)"><option value="">Automatic · ${calendarSeason()}</option>${seasons.map(n=>`<option ${state.fitSeason===n?'selected':''}>${n}</option>`).join('')}</select></label>
 ${hidden?`<button class="chip wide" onclick="resetHidden()">Restore hidden picks (${hidden})</button>`:''}</section>
 <section class=analysis><h2>Appearance</h2>
 <label>Theme<select onchange="setAppearance(this.value)">${['System','Light','Dark'].map(k=>`<option ${k===(local.get('appearance')||'System')?'selected':''}>${k}</option>`).join('')}</select></label>
 <button type=button class=hapticRow role=switch aria-label="Haptics" aria-checked="${local.get('feedback')==='yes'}" onclick="toggleHaptics(this)"><span>Haptics</span><i aria-hidden=true></i></button>
 <button type=button class=hapticRow role=switch aria-label="Sound" aria-checked="${local.get('sound')!=='no'}" onclick="toggleSound(this)"><span>Sound</span><i aria-hidden=true></i></button></section>
 <section class=analysis><h2>Help</h2>${helpPanel()}</section></div>`
}
function helpPanel(){
 let error;try{error=JSON.parse(local.get('health'))}catch{}
 const recent=error&&Date.now()-error.time<7*86400000
 return `<details><summary>Search offline</summary><p><span id=offlineStatus role=status></span>Saves the catalog to this device. Photos and details still need a connection.</p>
 <button id=offlineAction class="chip wide" onclick="prepareOffline(this)">Save catalog for offline search</button></details>
 <details><summary>Credits &amp; sources</summary><p>Private, noncommercial preview. Original catalog from Martin Carossino’s <a href="https://github.com/MartinCarossino/analisis-perfumes-fragrantica" rel=noreferrer>Fragrantica snapshot</a>. Additional records and note identifiers adapted from <a href="https://www.kaggle.com/datasets/ledecanteur/fragrantica-perfumes" rel=noreferrer>ledecanteur’s September 2026 dataset</a> under <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" rel=noreferrer>CC BY-NC-SA 4.0</a>. Names, tiers and accord lists normalized. Catalog photos via Fragrantica. Botanical photographs from Wikimedia Commons under CC0. Images remain with their respective owners.</p></details>
 <details><summary>Brands &amp; trademarks</summary>${brandTerms}</details>
 ${recent?`<details><summary>Something not working?</summary><p>Last problem · ${esc(error.kind)}, ${dayLabel(localDay(new Date(error.time)))}</p><button class="chip wide" onclick="location.reload()">Reload KOLONE</button></details>`:''}`
}
function toggleHaptics(button){
 const on=button.getAttribute('aria-checked')!=='true'
 local.put('feedback',on?'yes':'no')
 button.setAttribute('aria-checked',String(on))
}
function setAppearance(theme){
 local.put('appearance',theme)
 document.documentElement.dataset.theme=theme==='System'?(matchMedia('(prefers-color-scheme: dark)').matches?'Dark' :'Light'):theme
 tintTop()
}
// The strip behind the clock belongs to the phone, not the page. It takes one color, so it
// gets whatever color the page has at its top edge right now. Black in a full dark room.
const topColors={Light:[[220,236,251],[241,245,249]],Dark:[[20,32,43],[11,15,19]]}
let topTint=''
function tintTop(){
 const [sky,page]=topColors[document.documentElement.dataset.theme]||topColors.Light,far=Math.round(Math.min(1,Math.max(0,(globalThis.scrollY||0)/340))*20)/20
 const color=document.querySelector('dialog:is(.premiumRoom,.moment)[open]')?'#050506':'#'+sky.map((v,i)=>Math.round(v+(page[i]-v)*far).toString(16).padStart(2,'0')).join('')
 if(color===topTint)return
 topTint=color;document.documentElement.style?.setProperty('background-color',color)
 const chrome=document.querySelector('meta[name=theme-color]');if(chrome)chrome.content=color
}
globalThis.addEventListener?.('scroll',tintTop,{passive:true})
// Full screen rooms open and close from many places, so watch for them here once.
if(globalThis.MutationObserver&&document.body)new MutationObserver(tintTop).observe(document.body,{childList:true})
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
 if(e.touches.length!==1||(!detail&&!['Settings','Friends','Custom'].includes(page))||e.target.closest('dialog,textarea,input,select,.chips,nav'))return
 const {clientX:x,clientY:y}=e.touches[0]
 if(x<45)gesture={x,y}
},{passive:true})
document.addEventListener('touchend',e=>{
 const t=e.changedTouches[0]
 if(!document.querySelector('dialog[open]')&&gesture&&(detail||['Settings','Friends','Custom'].includes(page))&&t.clientX-gesture.x>90&&Math.abs(t.clientY-gesture.y)<45)back()
 gesture=null
},{passive:true})
document.addEventListener('touchcancel',()=>gesture=null)
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>issue('Offline storage unavailable'))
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
 state[other]=(state[other]||[]).filter(v=>canonicalNote(v)!==label)
 state[key]=(state[key]||[]).filter(v=>canonicalNote(v)!==label)
 if(active)state[key].push(label)
 const group=button.parentElement
 for(const el of group.querySelectorAll('button'))el.setAttribute('aria-pressed',String(active&&el===button))
 dailySet=[];dailyKey='';dailyPending='';deck=null
 local.put('daily','null')
 save(active?(key==='lovedNotes'?'Favorite note added':'Note excluded from picks'):'Note preference cleared')
}
function noteLens(label){
 label=canonicalNote(label)
 const d=document.createElement('dialog')
 d.className='lens';d.setAttribute('aria-label',label)
 const owned=state.Shelf.filter(id=>map[id]&&notesOf(map[id]).some(n=>canonicalNote(n)===label))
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
  const target=$('.fitExplain')
  if(target)target.outerHTML=fitCard(map[detail])
 }else if(!detail&&page==='Profile')render()
 };d.showModal()
}

// People who already set up can still answer the same five questions from Home.
function knownPrompt(){
 const left=ratingsLeft()
 if(!left||local.get('knownLater'))return ''
 return `<div class="signal invitation"><button onclick="rateKnown()"><strong>Rate scents you know</strong><br>${left} more to unlock your scores ${icon('right',15)}</button><button class=circle aria-label="Dismiss" onclick="restPrompt(this,'knownLater')">${icon('close',18)}</button></div>`
}
// The three answers are ordinary star ratings, so everything else already
// understands them and people can fine-tune one later on its page.
const knownAnswers=[[5,'Love'],[4,'Like'],[2,'Not for me']]
const answerFor=stars=>stars===5?5:stars===4?4:stars&&stars<3?2:0
// A picker of well-known bottles plus search. `votes` maps id to stars and is only
// a draft. Nothing is saved until saveKnown().
// `lean` puts scents for the audience someone chose first.
function knownPicker(host,votes,lean=state.lean){
 const added=votes.added??=[]
 host.innerHTML=`<div class=knownSearch><input type=search placeholder="Search any fragrance" aria-label="Search fragrances to rate"></div><p class=knownCount role=status></p><div class=knownGrid></div>`
 const search=host.querySelector('input'),grid=host.querySelector('.knownGrid'),count=host.querySelector('.knownCount')
 let timer,asked=0
 const total=()=>[...votes.values()].filter(Boolean).length
 const tally=()=>{const left=steadyRatings-total();count.textContent=left>0?`Rate ${left} more if you can. Skip any you have not smelled.`:`${total()} rated. Add more or continue.`}
 const tile=([id,name,house])=>{
  const row=map[id]||[name,house]
  return `<div class="joinNote knownScent" role=group aria-label="${esc(row[0])} by ${esc(row[1])}">${bottleImage(id,row)}<strong>${esc(row[0])}</strong><small>${esc(row[1])}</small>
  <div class=noteVotes>${knownAnswers.map(([stars,label])=>`<button type=button data-id="${id}" data-stars=${stars} aria-label="${label} ${esc(row[0])}" aria-pressed="${votes.get(id)===stars}">${label}</button>`).join('')}</div></div>`
 }
 const draw=(list,q='')=>{
  grid.innerHTML=(list.map(tile).join('')||'<p class=knownNone>No matches. Try a shorter name.</p>')+(q?'<button type=button class="chip wide knownAdd">Not listed? Add it</button>':'')
  // New results start at the top, not wherever the last list was scrolled to.
  if(q)grid.parentElement?.scrollIntoView?.({block:'start'})
  const add=grid.querySelector('.knownAdd');if(add)add.onclick=()=>addMissing(q)
 }
 // Our catalog will never have everything, so a favorite can be added by name.
 const addMissing=q=>{
  grid.innerHTML=`<div class=knownForm><label>Name<input name=missingName maxlength=140 autocomplete=off value="${esc(q)}"></label><label>Brand<input name=missingBrand maxlength=140 autocomplete=off></label><button type=button class="pill wide">Add fragrance</button></div>`
  const [name,brand]=grid.querySelectorAll('input'),button=grid.querySelector('.pill')
  const finish=()=>{
   const empty=[name,brand].find(x=>!x.value.trim());if(empty)return empty.focus()
   const id=String(Date.now())
   register([name.value.trim(),brand.value.trim(),'','','','','',[],id,''])
   added.unshift(id);votes.set(id,5);search.value='';draw(usual());tally();host.closest('.joinBody')?.scrollTo?.(0,0)
  }
  button.onclick=finish;brand.focus()
  for(const x of [name,brand])x.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();finish()}}
 }
 // Rated scents found through search stay visible above the usual list.
 const usual=()=>{
  const known=new Set(familiarScents.map(x=>x[0]))
  const mine=new Set(added)
  return [...added.map(id=>[id]),...[...votes].filter(([id,v])=>v&&!known.has(id)&&!mine.has(id)&&map[id]).map(([id])=>[id]),
   ...[...familiarScents].sort((a,b)=>leanPenalty(lean,a[3])-leanPenalty(lean,b[3]))]
 }
 grid.onclick=e=>{
  const b=e.target.closest('[data-stars]');if(!b)return
  const {id}=b.dataset,stars=Number(b.dataset.stars)
  votes.set(id,votes.get(id)===stars?0:stars)
  for(const x of b.parentElement.children)x.setAttribute('aria-pressed',String(votes.get(id)===Number(x.dataset.stars)))
  tally()
 }
 // Enter should search, not submit the setup form.
 search.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()}
 search.oninput=()=>{
  clearTimeout(timer)
  const q=search.value.trim(),mine=++asked
  if(!q)return draw(usual())
  timer=setTimeout(async()=>{
   const d=await requestCatalog({mode:'search',q,start:0,custom:[]})
   if(mine!==asked||!grid.isConnected)return
   if(d.error){grid.innerHTML='<p>Search is unavailable. Try again.</p>';return}
   const found=d.out.slice(0,12);found.forEach(register);draw(found.map(r=>[r[8]]),q)
  },180)
 }
 draw(usual());tally()
}
const knownDraft=()=>new Map(ratedIds().map(id=>[id,answerFor(state['rating'+id])]))
// Only answers that changed are written, so an exact 1 or 3 star rating survives.
async function saveKnown(votes){
 for(const id of votes.added||[])if(votes.get(id)&&!state.custom.some(r=>r[8]===id))state.custom.unshift(map[id])
 const before=knownDraft(),edits=[...votes].filter(([id,stars])=>stars!==(before.get(id)||0))
 // Full records are needed to learn from a scent, so skip any that fail to load.
 const rows=await Promise.allSettled(edits.map(([id])=>loadRow(id)))
 let missed=0
 edits.forEach(([id,stars],i)=>{
  if(rows[i].status==='rejected'){missed++;return}
  // Tapping the same star again clears it, which is what changeRating expects.
  changeRating(id,stars||state['rating'+id])
 })
 return missed
}
function rateKnown(){
 if(document.querySelector('dialog[open]'))return
 const dialog=document.createElement('dialog'),votes=knownDraft()
 dialog.className='joinFlow';dialog.setAttribute('aria-labelledby','knownTitle')
 dialog.innerHTML=`<form><div class=row><h2 id=knownTitle tabindex=-1>Scents you know</h2><button type=button class=link data-exit>Cancel</button></div><div class=joinBody></div><footer><button class=pill>Save ratings</button></footer></form>`
 knownPicker(dialog.querySelector('.joinBody'),votes)
 dialog.querySelector('[data-exit]').onclick=()=>dialog.close()
 dialog.querySelector('form').onsubmit=async e=>{
  e.preventDefault()
  if(staleTab()){dialog.close();return staleWarning()}
  const button=dialog.querySelector('.pill');button.disabled=true
  const missed=await saveKnown(votes)
  dialog.close();deck=null;slide=0
  save(missed?missed+' could not be saved. Try again.':'Ratings saved');render()
  planDrop().catch(()=>issue('Friday drop'))
 }
 dialog.onclose=()=>dialog.remove()
 document.body.append(dialog);dialog.showModal();dialog.querySelector('h2').focus()
}

// Keep the draft separate until the collector explicitly saves it.
const starterNotes=['bergamot','jasmine','vetiver','vanilla','rose','oud','amber','coffee','pineapple','lily','musk','patchouli','sandalwood','lavender','leather','tobacco']
function familyTile(f,selected){
 return `<button type=button class=joinFamily data-choice=prefs data-label="${f}" aria-pressed="${selected}">${familyArt(f)}<strong>${esc(f)}</strong></button>`
}
function noteCard(n,draft){
 const action=(key,text)=>`<button type=button data-choice="${key}" data-label="${n}" aria-label="${text} ${n}" aria-pressed="${draft[key].has(n)}">${text}</button>`
 return `<div class=joinNote role=group aria-label="${n}"><button type=button class=notePick data-choice=lovedNotes data-label="${n}" aria-label="Favorite ${n}" aria-pressed="${draft.lovedNotes.has(n)}">${noteArt(n)}<strong>${esc(n)}</strong></button>
 <div class=noteVotes>${action('lovedNotes','Love')}${action('avoidedNotes','Avoid')}</div></div>`
}
const leanChips=(attrs,on)=>`<div class=leanChips>${[['women','Women’s'],['men','Men’s'],['unisex','Unisex']].map(([v,text])=>`<button type=button class=chip ${attrs(v)} aria-pressed="${!!on(v)}">${text}</button>`).join('')}</div>`
function buildProfile(){
 if(document.querySelector('dialog[open]'))return
 const dialog=document.createElement('dialog')
 dialog.className='joinFlow'
 dialog.setAttribute('aria-labelledby','joinTitle')
 const draft={name:state.name,prefs:new Set(state.prefs),lovedNotes:new Set((state.lovedNotes||[]).map(canonicalNote)),avoidedNotes:new Set((state.avoidedNotes||[]).map(canonicalNote)),fitSeason:state.fitSeason||'',lean:new Set(state.lean||[])}
 const votes=knownDraft()
 const titles=['Welcome to KOLONE','What draws you in?','Scents you know','Fine-tune your picks']
 let step=0
 const toggle=(key,label)=>{
  const set=draft[key]
  if(set.has(label))set.delete(label)
  else{
   if(key==='lovedNotes'||key==='avoidedNotes')draft[key==='lovedNotes'?'avoidedNotes':'lovedNotes'].delete(label)
   set.add(label)
  }
 }
 function paint(){
  const pages=[
   `<p>Choose a few favorites to personalize your first recommendations.</p>
   <label>Display name<input name=display autocomplete=nickname maxlength=40 required placeholder="Your name" value="${esc(draft.name)}"></label>
   <div class=leanPick role=group aria-labelledby=leanTitle><strong id=leanTitle>Which scents do you lean toward?</strong>${leanChips(v=>`data-choice=lean data-label=${v}`,v=>draft.lean.has(v))}<small>Choose any. Leave blank for everything.</small></div>
   <label>Season for recommendations<select name=season><option value="">Automatic · ${calendarSeason()}</option>${seasons.map(s=>`<option ${draft.fitSeason===s?'selected':''}>${s}</option>`).join('')}</select></label>`,
   `<div class=familyGrid>${families.map(f=>familyTile(f,draft.prefs.has(f))).join('')}</div>`,
   '<div class=knownHost></div>',
   `<p>Tap a photo to love a note. Choose Avoid to keep it out of daily picks.</p><div class=noteGrid>${starterNotes.map(n=>noteCard(n,draft)).join('')}</div>
   <p>${backupOn()?'Saved to your account, so it follows you to other devices.':'Saved on this device only. Turn on backup in Settings.'}</p>`
  ]
  dialog.innerHTML=`<form><div class=row><small>Step ${step+1} of 4</small><button type=button class=link data-exit>Later</button></div>
  <div class=joinSteps aria-hidden=true>${titles.map((_,i)=>`<i class="${i<=step?'done':''}"></i>`).join('')}</div>
  <div class=joinBody><h2 tabindex=-1 id=joinTitle>${titles[step]}</h2>${pages[step]}</div>
  <footer>${step?`<button type=button class=circle data-back aria-label=Back>${icon('back')}</button>`:''}<button class=pill>${step===3?'Save my profile':'Continue'} ${icon('right',17)}</button></footer></form>`
  const form=dialog.querySelector('form')
  form.querySelector('[data-exit]').onclick=()=>dialog.close()
  const back=form.querySelector('[data-back]')
  if(back)back.onclick=()=>{step--;paint()}
  const buttons=form.querySelectorAll('[data-choice]')
  for(const b of buttons)b.onclick=()=>{
   toggle(b.dataset.choice,b.dataset.label)
   for(const el of buttons)el.setAttribute('aria-pressed',String(draft[el.dataset.choice].has(el.dataset.label)))
  }
  if(step===2)knownPicker(form.querySelector('.knownHost'),votes,[...draft.lean])
  form.onsubmit=async e=>{
   e.preventDefault()
   if(!step){
    draft.name=form.elements.display.value.trim()
    draft.fitSeason=form.elements.season.value
    if(!draft.name){form.elements.display.value='';form.reportValidity();return}
   }
   if(step<3){step++;paint();return}
   if(staleTab()){dialog.close();return staleWarning()}
   Object.assign(state,{name:draft.name,lean:[...draft.lean],fitSeason:draft.fitSeason,prefs:[...draft.prefs],avoid:(state.avoid||[]).filter(v=>!draft.prefs.has(v)),lovedNotes:[...draft.lovedNotes],avoidedNotes:[...draft.avoidedNotes]})
   form.querySelector('.pill').disabled=true
   const missed=await saveKnown(votes)
   local.put('daily','null');dailySet=[];dailyKey='';dailyPending='';deck=null;slide=0
   dialog.close();save(missed?'Profile saved. '+missed+' ratings could not be saved.':'Profile saved');if(!unsaved)local.put('welcomed','yes')
   render()
   planDrop().catch(()=>issue('Friday drop'))
  }
  form.querySelector('h2').focus()
 }
 dialog.onclose=()=>{
  local.put('offered','yes');dialog.remove()
  if(!detail&&page==='Home'&&dailySet.length&&!slide&&scrollY<30){deck=null;advance(0)}
 }
 document.body.append(dialog);paint();dialog.showModal()
 // Start warming the small photo set while the collector enters a name.
 const sources=new Set([...families.map(familyArt),...starterNotes.map(n=>noteArt(n))].map(html=>html.match(/src="([^"]+)"/)?.[1]).filter(Boolean))
 for(const src of sources){const image=new Image();image.fetchPriority='low';image.src=src}
}
