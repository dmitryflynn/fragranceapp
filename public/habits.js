// The daily loop: morning reminder, nightly check-in, Friday drop and what KOLONE has learned.
// Nothing here punishes a missed day. There are no streaks to lose.
// HABITS.md explains the whole system, what is stored where, and how to debug it.

// ---------- Nightly check-in ----------
// An answer lives on the wear itself (`feel`: 1 love, 0 fine, -1 not today), so
// backup, export and undo already cover it. See wearMoods() for how it is used.
const feelings=[[1,'Love it'],[0,'It’s fine'],[-1,'Not today']]
let askNow=false // Set when someone opens the evening reminder.
// What today was like, saved with a wear so an answer can be tied to the weather.
function wearConditions(){
 const ctx=todayContext()
 return {...(['Warm','Cool','Rain'].includes(ctx.weather)?{weather:ctx.weather}:{}),...(['Work','Casual','Evening','Formal'].includes(ctx.occasion)?{occasion:ctx.occasion}:{})}
}
const dayBefore=(day,n=1)=>new Date(Date.parse(day)-n*86400000).toISOString().slice(0,10)
// Today's wear from 5 PM on, or yesterday's if it was missed. Older ones are let go.
function openCheckin(now=new Date()){
 const today=localDay(now),yesterday=dayBefore(today)
 return state.wears.find(w=>w.feel===undefined&&map[w.id]&&(w.day===today&&(askNow||now.getHours()>=17)||w.day===yesterday))
}
// True while the "On you now" card is asking.
const wearAsks=()=>{const w=openCheckin();return !!w&&w.day===localDay()&&wearingNow()?.id===w.id}
const feelingButtons=w=>`<div class=responses>${feelings.map(([v,text])=>`<button onclick="answerWear('${w.id}','${w.day}',${v})">${text}</button>`).join('')}</div>`
function checkinCard(){
 const w=openCheckin()
 // The "On you now" card already asks about the bottle it shows.
 if(!w||wearingNow()?.id===w.id)return ''
 return `<section class="signal checkin" id=checkin aria-label="How was it?"><button class=checkinScent onclick="openItem('${w.id}')">${bottleImage(w.id,map[w.id])}<span><small>${w.day===localDay()?'Today':'Yesterday'}</small><strong>How was ${esc(map[w.id][0])}?</strong></span></button>
 <div role=group aria-label="Your answer">${feelingButtons(w)}</div></section>`
}
function answerWear(id,day,feel){
 const w=state.wears.find(x=>x.id===id&&x.day===day)
 if(!w||!feelings.some(x=>x[0]===feel))return
 w.feel=feel;invalidatePicks()
 save(feel>0?'Noted. More like this.':feel<0?'Noted. We’ll ease off this one.':'Noted')
 const card=$('#checkin'),next=checkinCard()
 if(card)next?card.outerHTML=next:card.remove()
 if($('#rotation'))updateRotation()
 planDaily().catch(()=>issue('Daily picks'))
}

// ---------- Friday drop ----------
// Five picks that stay put from one Friday to the next, kept on this device.
const lastFriday=(day=localDay())=>dayBefore(day,(new Date(day+'T12:00:00Z').getUTCDay()+2)%7)
function savedDrop(){
 try{
  const d=JSON.parse(local.get('drop'))
  if(d?.week===lastFriday()&&d.version===discoveryVersion&&Array.isArray(d.rows)&&d.rows.length&&d.rows.every(r=>Array.isArray(r)&&/^\d{1,14}$/.test(r[8])))return d
 }catch{}
 return null
}
let dropBusy=false
// The drop says it was chosen for someone's taste, so it waits until there is one.
// It used to be picked before setup and then stayed generic all week. Changing the
// men's, women's or unisex answer picks again too. Otherwise the week stands.
const dropFor=()=>[...(state.lean||[])].sort().join()
async function planDrop(){
 const taste=tasteProfile(),kept=savedDrop()
 if(dropBusy||!hasTaste(taste)||kept&&kept.lean===dropFor())return
 dropBusy=true
 try{
  // Today's picks go first, so the drop can leave them out.
  for(let i=0;i<40&&!dailySet.length&&!picksFailed&&page==='Home'&&!detail;i++)await new Promise(done=>setTimeout(done,200))
  const lean=dropFor(),week=lastFriday(),old=new Set((kept?.rows||[]).map(r=>r[8])),past=historyList('dropHistory').filter(id=>!old.has(id))
  // Leave out this week's daily picks and the last two months of drops.
  const d=await requestCatalog({mode:'drop',day:Date.parse(week)/86400000,taste,custom:[],hidden:historyList('hiddenPicks'),exclude:[...new Set([...excludedPicks(),...dailySet,...past])],context:contextKeys(),shelf:state.Shelf.slice(0,150)})
  const rows=(await Promise.allSettled((d.out||[]).map(loadRow))).filter(x=>x.status==='fulfilled').map(x=>x.value)
  if(rows.length<3)return // A failed lookup should try again, not freeze a thin week.
  local.put('drop',JSON.stringify({week,version:discoveryVersion,lean,rows,seen:false}))
  local.put('dropHistory',JSON.stringify([...rows.map(r=>r[8]),...past].slice(0,40)))
  const host=$('#dropCard');if(host)host.outerHTML=dropCard()
 }finally{dropBusy=false}
}
function dropCard(){
 const d=savedDrop()
 if(!d)return '<div id=dropCard hidden></div>'
 d.rows.forEach(register)
 const left=7-Math.round((Date.parse(localDay())-Date.parse(d.week))/86400000)
 return `<section class="signal dropCard" id=dropCard><button onclick="openDrop()"><span class=dropBottles aria-hidden=true>${d.rows.slice(0,3).map(r=>bottleImage(r[8],r)).join('')}</span><span><small>${d.seen?'Friday drop':'New this week'}</small><strong>${d.rows.length} picks for you</strong><span class=dropNext>Next drop in ${left} ${left===1?'day':'days'}</span></span>${icon('right',18)}</button></section>`
}
function openDrop(){
 const d=savedDrop()
 if(!d||document.querySelector('dialog[open]'))return
 d.rows.forEach(register);local.put('drop',JSON.stringify({...d,seen:true}))
 const dialog=sheet('Friday drop',`<p>Chosen for your taste. They stay here until next Friday.</p>${d.rows.map(r=>preview(r,(shopEase(r)?'Easy to find':'Discovery')+' · '+r[7].slice(0,2).join(' · '))).join('')}`,'page')
 dialog.addEventListener('click',e=>{if(e.target.closest('.scentRow'))dialog.close()})
 const host=$('#dropCard');if(host)host.outerHTML=dropCard()
}
// ---------- What KOLONE has learned ----------
// About one bottle, from the nightly answers. It stays quiet until there are enough
// answers on both sides and a clear difference, so it never reads meaning into luck.
const learnedMin=5,learnedGap=1.2
const learnedWhen=[
 ['on warm days',w=>w.weather&&w.weather==='Warm'],['on cool days',w=>w.weather&&w.weather==='Cool'],['in the rain',w=>w.weather&&w.weather==='Rain'],
 ['at work',w=>w.occasion&&w.occasion==='Work'],['in the evening',w=>w.occasion&&w.occasion==='Evening'],
 ['on weekends',w=>[0,6].includes(new Date(w.day+'T12:00:00Z').getUTCDay())]
]
function learned(id){
 const answers=state.wears.filter(w=>w.id===id&&w.feel!==undefined)
 if(answers.length<learnedMin)return null
 const loved=list=>list.filter(w=>w.feel===1).length,mean=list=>list.reduce((n,w)=>n+w.feel,0)/list.length
 const best=learnedWhen.map(([when,test])=>{
  // An unknown day (undefined or '') belongs to neither side.
  const known=answers.filter(w=>![undefined,''].includes(test(w))),yes=known.filter(test),no=known.filter(w=>!test(w))
  return {when,yes,no,gap:yes.length>=learnedMin&&no.length>=learnedMin?mean(yes)-mean(no):0}
 // On a tie, say the good half.
 }).sort((a,b)=>Math.abs(b.gap)-Math.abs(a.gap)||b.gap-a.gap)[0]
 if(Math.abs(best.gap)>=learnedGap)return {line:`You enjoy this ${best.gap>0?'more':'less'} ${best.when}`,proof:`Loved ${loved(best.yes)} of ${best.yes.length} times, and ${loved(best.no)} of ${best.no.length} otherwise`}
 const n=loved(answers),bad=answers.filter(w=>w.feel===-1).length,all=answers.length
 if(n/all>=.7)return {line:'You love this almost every time',proof:`${n} of ${all} wears`}
 if(bad/all>=.6)return {line:'This one rarely feels right',proof:`${bad} of ${all} wears`}
 return null
}
function learnedCard(id){
 const found=learned(id)
 return found?`<section class="signal learnedCard"><strong>${found.line}</strong><p>${found.proof}</p></section>`:''
}
// About someone's taste, said in words. It opens Profile, on the page and in large type.
// Each part waits for enough ratings of its own. No levels and no percent, because taste
// is not a score to finish.
function tasteWords(){
 const words=[...tasteWeights()].sort((a,b)=>b[1]-a[1]),seen=new Set()
 // "Amber" can be a note and an accord. Say it once.
 const first=list=>list.filter(([k])=>!seen.has(k.slice(1))&&seen.add(k.slice(1))).slice(0,3).map(([k])=>({name:k.slice(1),accord:k[0]==='a'}))
 return {love:first(words.filter(x=>x[1]>.2)),skip:first(words.filter(x=>x[1]<-.2).reverse())}
}
function bestHouse(){
 const rated=ratedIds().filter(id=>map[id]),houses=new Map()
 if(rated.length<8)return ''
 for(const id of rated){const [n,sum]=houses.get(map[id][1])||[0,0];houses.set(map[id][1],[n+1,sum+state['rating'+id]])}
 const best=[...houses].filter(([,[n]])=>n>=2).map(([name,[n,sum]])=>[name,sum/n]).sort((a,b)=>b[1]-a[1])[0]
 return best&&best[1]>=3.5?best[0]:''
}
// The bottle that stands for them: worn most, then rated highest, then newest.
function signatureBottle(){
 const mine=state.Shelf.filter(id=>map[id]),counts=new Map(ranking(state.wears.map(x=>x.id)))
 return mine.reduce((best,id)=>{const points=(counts.get(id)||0)*10+(state['rating'+id]||0);return points>best.points?{id,points,worn:counts.get(id)||0}:best},{id:'',points:-1}) 
}
function tasteLead(){
 const left=ratingsLeft(),{love,skip}=left?{love:[],skip:[]}:tasteWords(),house=left?'':bestHouse()
 const names=list=>listed(list.map(x=>x.name)),chosen=state.prefs.slice(0,3)
 const say=love.length?'You go for '+names(love)+'.':left?(chosen.length?'You like '+listed(chosen)+'.':'Your taste starts here.'):'You keep an open mind.'
 const more=left?`Rate ${left} ${left===1?'scent':'scents'} you know and this page fills in.`:[skip.length?'You usually skip '+names(skip)+'.':'',house?tidyName(house)+' is your best house.':''].filter(Boolean).join(' ')
 const art=love.length?love:chosen.map(name=>({name,accord:true}))
 const lead=signatureBottle()
 return `<section class="tasteLead${lead.id?' onWater':''}" aria-label="Your taste">${lead.id?wearPhoto(lead.id)+(lead.worn>1?'<h3 class=leadLabel>Most worn</h3>':''):''}${art.length?`<div class=tasteArt>${art.map(x=>`<button type=button data-word="${esc(x.name)}" aria-label="${esc(x.name)}" onclick="${x.accord?'followNote(this.dataset.word,true)':'browseIngredient(this.dataset.word)'}">${x.accord?familyArt(x.name):noteArt(x.name,44)}</button>`).join('')}</div>`:''}
 <h2>${esc(say)}</h2>${more?`<p>${esc(more)}</p>`:''}<button type=button class=chip onclick="rateKnown()">Rate scents you know</button></section>`
}

// ---------- Reminders ----------
// The phone ranks the shelf for each kind of weather and sends only those short
// lists. The server never needs the collection, and backup can stay off.
const pushReady=()=>!!globalThis.koloneSession?.pushKey&&'serviceWorker' in navigator&&'PushManager' in globalThis&&'Notification' in globalThis
const homeScreen=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true
const applePhone=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1
let reminderState=null // The last answer from the server: {on,settings}.
function reminderPlan(){
 const picks={},usual={Summer:82,Winter:42}[calendarSeason()]||62
 for(const kind of ['Any','Warm','Cool','Rain']){
  // Rain says nothing about warmth, so the time of year does.
  plannedDay=kind==='Any'?{}:{weather:kind,...(kind==='Rain'?{high:usual}:{})}
  try{picks[kind]=rotationOptions(localDay(),false).filter(x=>!String(x.id).startsWith('-')).slice(0,4).map(x=>[x.id,map[x.id][0]])}finally{plannedDay=null}
 }
 const w=state.wears.find(x=>x.day===localDay()&&x.feel===undefined)
 return {picks,worn:w?{day:w.day,id:w.id,name:w.name}:null}
}
const callReminders=async body=>{
 const r=await fetch('/api/reminders',{...(body?{method:'POST',body:JSON.stringify(body)}:{}),headers:apiHeaders,cache:'no-store',signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error('Reminders '+r.status)
 return r.json()
}
const thisDevice=async()=>pushReady()?(await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription():null
// Called after every save. Waits for a pause, and sends nothing
// when nothing in them has changed. A bottle or a wear that is removed has to reach the
// server too, or a reminder would still name it.
let habitTimer
function habitsChanged(){
 clearTimeout(habitTimer)
 habitTimer=setTimeout(()=>{refreshReminders().catch(()=>issue('Reminders'));shareCard().catch(()=>issue('Friends'))},4000)
}
async function refreshReminders(){
 if(local.get('reminders')!=='on')return
 const device=await thisDevice()
 if(!device)return local.put('reminders','off')
 const plan=reminderPlan(),stamp=localDay().slice(0,7)+JSON.stringify(plan)
 if(stamp===local.get('reminderPlan'))return
 const {on}=await callReminders({action:'refresh',endpoint:device.endpoint,plan})
 local.put('reminderPlan',stamp)
 if(!on)local.put('reminders','off') // Turned off elsewhere, or the account changed.
}
const keyBytes=text=>Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-text.length%4)%4)),c=>c.charCodeAt(0))
// Must start from a tap. Phones refuse the permission question otherwise.
async function saveReminders(settings){
 if(await Notification.requestPermission()!=='granted')throw Error('denied')
 const registration=await navigator.serviceWorker.ready,wanted=globalThis.koloneSession.pushKey
 let device=await registration.pushManager.getSubscription()
 // A new server secret means new keys, and the old subscription stops working.
 const current=device?.options?.applicationServerKey
 if(current&&String(new Uint8Array(current))!==String(keyBytes(wanted))){await device.unsubscribe();device=null}
 device||=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(wanted)})
 const plan=reminderPlan()
 reminderState=await callReminders({action:'save',settings,plan,subscription:device.toJSON()})
 local.put('reminders','on');local.put('reminderPlan',localDay().slice(0,7)+JSON.stringify(plan))
}
async function stopReminders(){
 const device=await thisDevice()
 if(device){
  // Either one is enough. Without a connection the phone still stops listening, and the
  // server drops it the next time a reminder is refused.
  const [told,ended]=await Promise.allSettled([callReminders({action:'off',endpoint:device.endpoint}),device.unsubscribe()])
  if(told.status==='rejected'&&!ended.value)throw Error('off')
 }
 local.put('reminders','off')
 reminderState={on:false}
}
const hourName=h=>(h%12||12)+(h<12?' AM':' PM')
const defaultReminders=()=>({tz:Intl.DateTimeFormat().resolvedOptions().timeZone,unit:/^en-US|-US$/.test(navigator.language||'')?'F':'C',morning:8,evening:20,drop:true,place:null})
function reminderPanel(){
 return `<section class=analysis id=reminders><h2>Reminders</h2>${reminderBody()}</section>`
}
// The sheet on Home already has its own title.
const reminderTitle=host=>'sheet' in host.dataset?'':'<h2>Reminders</h2>'
function reminderBody(note=''){
 const say=text=>`<p>${text}</p>`,alert=note?`<p role=alert>${esc(note)}</p>`:''
 if(!globalThis.koloneSession?.pushKey)return say('Reminders are not available on this site yet.')
 if(applePhone()&&!homeScreen())return say('On iPhone, reminders need KOLONE on your Home Screen. Tap Share, then Add to Home Screen, and open it from there. Keep your sign-in code or link handy, because you sign in once more.')
 if(!pushReady())return say('This browser does not support reminders.')
 if(Notification.permission==='denied')return say('Notifications are blocked for KOLONE. Allow them in your phone or browser settings, then come back.')
 const on=local.get('reminders')==='on',s=reminderState?.settings||defaultReminders()
 if(!on)return alert+say('A morning pick from your shelf, a quick question at night and new picks on Fridays.')+'<button class="chip wide" onclick="changeReminders(this,{})">Turn on reminders</button>'
 const hours=(key,from,to,text)=>`<label class=seasonPref>${text}<select onchange="changeReminders(this,{${key}:this.value?Number(this.value):null})"><option value="">Off</option>${Array.from({length:to-from+1},(_,i)=>from+i).map(h=>`<option value=${h} ${s[key]===h?'selected':''}>Around ${hourName(h)}</option>`).join('')}</select></label>`
 const row=(key,text,help,active)=>`<button type=button class=hapticRow role=switch aria-label="${text}" aria-checked="${active}" onclick="changeReminders(this,{${key}:${key==='place'?active?null:"'ask'":!active}})"><span>${text}<small>${help}</small></span><i aria-hidden=true></i></button>`
 return alert+hours('morning',5,11,'Morning pick')+hours('evening',18,23,'Nightly check-in')+row('drop','Friday drop','Five new picks each week',s.drop)+row('place','Match my weather','Uses your general area. Weather by Open-Meteo.',!!s.place)+'<button class=link onclick="changeReminders(this,null)">Turn off on this device</button>'
}
// Every control ends up here, so there is one place that talks to the server and
// one place that explains a failure.
async function changeReminders(control,change){
 const host=$('#reminders');if(!host)return
 control.disabled=true
 let note=''
 try{
  if(change===null)await stopReminders()
  else{
   // On a slow connection the switches still show the usual times. Theirs come first.
   if(!reminderState&&local.get('reminders')==='on')reminderState=await callReminders()
   if(change.place==='ask'){change={place:await roughPlace()};rememberPlace(change.place);loadWeather(true)}
   // Time zone and units follow the phone, in case someone moved.
   const {tz,unit}=defaultReminders()
   await saveReminders({...(reminderState?.settings||defaultReminders()),...change,tz,unit})
  }
  message(change===null?'Reminders off':'Reminders saved')
 }catch(e){note=e.message==='denied'?'Notifications were not allowed, so reminders are still off.':e.message==='place'?'Could not get your area. Check location access and try again.':'Could not save. Check your connection and try again.'}
 if(host.isConnected)host.innerHTML=reminderTitle(host)+reminderBody(note)
}
// Rounded to one decimal, about 11 km, before it leaves the phone.
const roughPlace=()=>new Promise((resolve,reject)=>{
 if(!navigator.geolocation)return reject(Error('place'))
 navigator.geolocation.getCurrentPosition(p=>resolve([p.coords.latitude,p.coords.longitude].map(v=>Math.round(v*10)/10)),()=>reject(Error('place')),{enableHighAccuracy:false,timeout:10000,maximumAge:3600000})
})
// Settings opens with defaults, then shows what the server really has.
async function checkReminders(){
 if(local.get('reminders')!=='on'||reminderState||!pushReady())return
 try{
  const answer=await callReminders(),device=await thisDevice()
  if(reminderState)return
  reminderState=answer
  if(!answer.on||!device)local.put('reminders','off')
  const host=$('#reminders');if(host)host.innerHTML=reminderTitle(host)+reminderBody()
 }catch{}
}
// The bell on What to Wear. Reminders belong to the pick, so they are set up from it.
const bellPath='M6 9.5a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4s2-1.5 2-6.5ZM10 19.5a2.2 2.2 0 0 0 4 0'
function reminderBell(){
 if(!globalThis.koloneSession?.pushKey||!pushReady()&&!(applePhone()&&!homeScreen()))return ''
 const on=local.get('reminders')==='on'
 return `<button type=button class=bell data-on="${on}" aria-label="${on?'Reminders are on':'Get a morning pick'}" onclick="openReminders()"><svg width=20 height=20 viewBox="0 0 24 24" fill="${on?'currentColor':'none'}" stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round aria-hidden=true><path d="${bellPath}"/></svg></button>`
}
function openReminders(){
 if(document.querySelector('dialog[open]'))return
 const d=sheet('Reminders','<div id=reminders data-sheet></div>')
 $('#reminders').innerHTML=reminderBody()
 checkReminders()
 d.addEventListener('close',()=>{if(page==='Home'&&!detail)updateRotation()})
}

// ---------- Opening from a reminder or link ----------
// Handles /?wear=ID, /?checkin=1, /?drop=1 and /#friend=CODE. Links only ever open
// a screen. Nothing is saved or shared until the person taps a button there.
function arrive(href=location.href){
 const url=new URL(href),q=url.searchParams,friend=/^#friend=([0-9A-Za-z-]{16,24})$/.exec(url.hash)?.[1]
 const wear=/^\d{1,14}$/.test(q.get('wear')||'')?q.get('wear'):''
 if(!friend&&!wear&&!q.has('checkin')&&!q.has('drop')&&!q.has('calendar'))return false
 // On a computer the app lives at /app, and / is the page about it.
 history.replaceState(null,'',location.pathname)
 document.querySelector('dialog[open]')?.close()
 if(q.has('calendar')){calendarReturned(q.get('calendar'));return true}
 if(q.has('checkin'))askNow=true
 if(page!=='Home'||detail||q.has('checkin'))go('Home')
 if(friend)confirmFriend(friend)
 else if(wear)confirmWear(wear)
 else if(q.has('checkin'))$('#checkin,.wearAsk')?.scrollIntoView({block:'center'})
 else planDrop().then(openDrop).catch(()=>issue('Friday drop'))
 return true
}
async function confirmWear(id){
 try{await loadRow(id)}catch{return message('Could not load that scent')}
 const worn=state.wears.some(w=>w.id===id&&w.day===localDay())
 const d=sheet('What to wear',`<div class=sheetScent>${bottleImage(id,map[id])}${scentRef(map[id])}</div><button class="pill wide" data-wear ${worn?'disabled':''}>${worn?'Already logged today':'Wear today'}</button><button class="chip wide" data-other>Pick something else</button>`)
 d.querySelector('[data-wear]').onclick=()=>{d.close();logWear(id)}
 d.querySelector('[data-other]').onclick=()=>{d.close();$('#rotation')?.scrollIntoView({block:'center'})}
}
// An app on the Home Screen can stay open for days. When the date changes, whatever says
// "today" is drawn again, so yesterday's wear isn't still on them and Undo can't log a new one.
let dayShown=''
function newDay(){
 if(!dayShown||document.hidden||dayShown===localDay())return
 if(document.querySelector('dialog[open],.quickLayer,form[data-edited],textarea:focus,input:focus,select:focus'))return
 dayShown=localDay();askNow=false
 // A new day has its own weather and plans, however recently yesterday's were read.
 if(localDay(new Date(weatherTried))!==dayShown)weatherTried=0
 if(localDay(new Date(calendarTried))!==dayShown)calendarTried=0
 loadWeather();loadCalendar()
 if(map[detail]||!detail&&['Home','Profile'].includes(page)){const y=scrollY;deck=null;slide=0;rotationIndex=0;render();scrollTo(0,y)}
 planDrop().catch(()=>issue('Friday drop'));habitsChanged()
}
document.addEventListener('visibilitychange',newDay)
setInterval(newDay,30000)
function startHabits(){
 dayShown=localDay()
 loadWeather();loadCalendar();planDrop().catch(()=>issue('Friday drop'));habitsChanged();loadFriends().catch(()=>issue('Friends'))
}
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener?.('message',e=>{if(e.data?.kolone==='open'&&new URL(e.data.url).origin===location.origin)arrive(e.data.url)})

// Today's picks wait while any dialog is open. Show them once it closes, or Home
// would keep the generic "Featured" scents until the next visit.
document.addEventListener('close',()=>{
 showPicks()
},true)
