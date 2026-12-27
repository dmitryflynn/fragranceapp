// Today's plans, for What to Wear and Ask KOLONE.
//
// The server reads the calendar and sends back only a kind of plan, a plain word like
// "dinner" and a time. This phone keeps today's list and nothing older. The link or the
// Google sign-in lives in a locked cookie that this page can't read.
// An occasion picked by hand always wins for that day, the same as the weather.
const calendarReady=()=>premiumVisible()&&!!globalThis.koloneSession?.calendar
let calendarNow=stored('calendar'),calendarTried=0
const calendarOn=()=>calendarReady()&&!!calendarNow?.on
const plansToday=()=>calendarOn()&&calendarNow.day===localDay()?calendarNow.events:[]
function minutesNow(d=new Date()){return d.getHours()*60+d.getMinutes()}
const planTime=at=>{const h=Math.floor(at/60)%24,m=at%60;return (h%12||12)+(m?':'+String(m).padStart(2,'0'):'')+(h<12?' AM':' PM')}
// Short enough for the button on Home.
const planName=p=>({'time with friends':'Friends','formal event':'Formal event'})[p.what]||(p.what?p.what[0].toUpperCase()+p.what.slice(1):p.kind)
// The next thing worth dressing for. Something at 8 PM shouldn't choose a morning scent,
// so Home only looks a few hours ahead.
function planAhead(hours=5){
 const now=minutesNow(),left=plansToday().filter(p=>p.end>now)
 return left.find(p=>p.at!==null&&p.at-now<=hours*60)||left.find(p=>p.at===null)||null
}
// The plan a question is about. "Tonight" means the evening, and another day means none.
// When they name somewhere themselves, like lunch, their calendar stays out of it.
function planFor(text,occasion=''){
 const said=text.toLowerCase().replace(/[’']/g,'')
 if(/\b(tomorrow|weekend|next week|yesterday|(mon|tues|wednes|thurs|fri|satur|sun)day)\b/.test(said))return null
 const now=minutesNow(),night=/\b(tonight|tn|this evening|later|after (work|school))\b/.test(said)
 const plan=night?plansToday().find(p=>p.end>now&&(p.at===null||p.at>=1020))||null:planAhead(24)
 if(!plan)return null
 if(plan.what&&said.includes(plan.what))return plan
 if(occasion&&occasion!==plan.kind)return null
 return !night&&/\b(for|to) (a |an |my |the )?(?!(wear|me|today|now|right|this|it|put|be|smell|go\b))[a-z]{3,}/.test(said)?null:plan
}
// "Dinner 7 PM" before it starts, and just "Dinner" once they're there.
const underway=p=>p.at!==null&&p.at<=minutesNow()
const planLabel=p=>planName(p)+(p.at===null||underway(p)?'':' '+planTime(p.at))
// The same thing for the AI, which only ever gets these words.
const planPhrase=p=>p&&p.what?p.what+(p.at===null?' today':underway(p)?' now':' at '+planTime(p.at)):''
const occasionByHand=()=>state.context?.date===localDay()&&'occasion' in state.context
function keepCalendar(r){
 calendarNow=r?.on?{on:r.on,day:r.day,events:r.events||[]}:null
 local.put('calendar',calendarNow?JSON.stringify(calendarNow):'')
}
async function askCalendar(body){
 const r=await fetch('/api/calendar',{method:'POST',headers:apiHeaders,body:JSON.stringify({tz:zone(),...body}),cache:'no-store',signal:AbortSignal.timeout(20000)})
 return await r.json().catch(()=>({error:'down'}))
}
// One at a time, so an answer that was already on its way can't undo a disconnect.
let calendarQueue=Promise.resolve()
const calendarTurn=work=>calendarQueue=calendarQueue.then(work,work)
// Runs when the app opens or comes back, at most every ten minutes. Opening the page asks
// for a fresh look. Returns false when the calendar didn't answer.
function loadCalendar(fresh=false){
 if(!calendarOn()||!fresh&&Date.now()-calendarTried<600000)return Promise.resolve(true)
 calendarTried=Date.now()
 return calendarTurn(async()=>{
  if(!calendarOn())return true
  let r;try{r=await askCalendar({do:'today',fresh})}catch{return false}
  // A moment without a connection keeps what it knew. Only a real no turns it off.
  if(r.on===''){keepCalendar(null);if(r.error)message('Your calendar disconnected. Connect it again in Settings.')}
  else if(r.events)keepCalendar(r)
  else return false
  planMoved();return true
 })
}
// Plans start and end while the app is open, so Home keeps up by itself. It never moves
// while someone is browsing other picks or has something open.
let planShown
function planMoved(){
 const plan=calendarOn()?planAhead():null,key=plan?planLabel(plan):''
 if(key===planShown)return
 if(page!=='Home'||detail||rotationIndex||document.querySelector('dialog[open]'))return
 planShown=key;updateRotation()
}

// ---------- The page ----------
const calendarTrouble={
 public:'That’s the public address. Copy the one called “Secret address in iCal format” instead.',
 link:'That isn’t a private calendar link. It should start with https and end in .ics.',
 gone:'That link doesn’t open. Copy it again, or reset it in your calendar’s settings.',
 file:'That link opened, but there’s no calendar in it.',big:'That calendar is too big for KOLONE to read.',
 busy:'Too many tries. Wait an hour.',down:'That calendar isn’t answering. Try again in a moment.'
}
// What they'd wear to each plan that's left. A bottle is only used once, so the day has
// some variety, until the shelf runs out.
function planBottles(list){
 const used=new Set(),out=new Map(),weather=todayContext().weather
 for(const p of list){
  plannedDay={weather,occasion:p.kind}
  try{const options=rotationOptions().filter(x=>map[x.id]&&x.days!==0),pick=options.find(x=>!used.has(x.id))||options[0];if(pick){used.add(pick.id);out.set(p,pick.id)}}
  finally{plannedDay=null}
 }
 return out
}
function calendarList(){
 // What's over is over. Only what's left is worth dressing for.
 const list=plansToday(),left=list.filter(p=>p.end>minutesNow()),wear=planBottles(left)
 if(!left.length)return `<p class=planNone>Nothing ${list.length?'else ':''}to dress for today.</p>`
 return `<ul class=planList>${left.map(p=>{
  const id=wear.get(p),when=p.at===null?'Today':underway(p)?'Now':planTime(p.at),words=`<span class=planWords><strong>${esc(planName(p))}</strong><span>${when}${id?` · ${esc(map[id][0])}`:""}</span></span>`
  return `<li>${id?`<button type=button data-see="${id}">${words}${bottleImage(id,map[id])}</button>`:`<div>${words}</div>`}</li>`
 }).join('')}</ul>`
}
const calendarHelp=open=>`<details class=planHelp${open?' open':''}><summary>Where to find your link${icon('right',18)}</summary><ol><li>On a computer, open Google Calendar and go to Settings.</li><li>Under “Settings for my calendars”, choose your calendar.</li><li>Scroll to “Integrate calendar” and copy “Secret address in iCal format”.</li></ol><p>Anyone with this link can see your events, so only paste it here.</p></details>`
// `wrong` is said on the page itself, because a message behind a full page can't be seen.
function calendarBody(wrong=''){
 if(calendarOn())return `<p class=planWrong role=alert>${esc(wrong)}</p>${calendarList()}<button type=button class="chip wide" data-off>Disconnect ${calendarNow.on==='google'?'Google Calendar':'calendar'}</button>`
 const google=koloneSession.calendar==='google'
 return `<h3 class=planLead>Dress for what’s ahead.</h3><p class=planNote>KOLONE reads today’s events to tell dinner from work, then keeps only that and the time. Never names, places or guests.</p>
  ${google?`<button type=button class="pill wide" data-google>Connect Google Calendar</button><p class=planWrong role=alert>${esc(wrong)}</p>`:''}
  <form class=planLink novalidate><label>${google?'Or use a private link':'Private calendar link'}<input type=url inputmode=url enterkeyhint=go autocomplete=off autocapitalize=none autocorrect=off spellcheck=false maxlength=700 placeholder="Paste your link"></label>
  <p class=planWrong role=alert>${google?'':esc(wrong)}</p><button class="${google?'chip':'pill'} wide" disabled>Connect</button></form>${calendarHelp(!google)}`
}
function openCalendar(wrong=''){
 for(const open of document.querySelectorAll('dialog[open]'))open.close()
 wrong=typeof wrong==='string'?wrong:''
 const d=sheet('Calendar',`<div class=planBody>${calendarBody(wrong)}</div>`,'page'),body=d.querySelector('.planBody')
 d.classList.add('calendarPage')
 const again=why=>{body.innerHTML=calendarBody(why)}
 // What it knows shows at once, then a fresh look catches anything they just added.
 if(calendarOn()&&!wrong)loadCalendar(true).then(ok=>{if(d.isConnected&&!body.querySelector('[data-sure]'))again(ok?'':'Your calendar isn’t answering, so this may be a little old.')})
 // Coming back with the browser's own back button brings the page as it was left.
 const shown=e=>{if(e.persisted)again()}
 addEventListener('pageshow',shown);d.addEventListener('close',()=>{removeEventListener('pageshow',shown);planMoved()})
 d.addEventListener('click',async e=>{
  const b=e.target.closest('button')
  if(!b)return
  if('see' in b.dataset){d.close();return openItem(b.dataset.see)}
  // The whole app leaves for Google and comes back, so no pop-up can be blocked.
  if('google' in b.dataset){
   if(navigator.onLine===false)return again('You’re offline. Try again when you’re connected.')
   b.disabled=true;b.textContent='Opening Google';location.href='/api/calendar/google'
  }
  if('off' in b.dataset){
   // Finding that link again takes a computer, so one stray tap shouldn't lose it.
   if(!('sure' in b.dataset)){const words=b.textContent;b.dataset.sure='';b.textContent='Tap again to disconnect';setTimeout(()=>{if(b.isConnected&&!b.disabled){delete b.dataset.sure;b.textContent=words}},4000);return}
   b.disabled=true;b.textContent='Disconnecting'
   const ok=await calendarTurn(async()=>{try{const r=await askCalendar({do:'off'});if(r.on!=='')return false;keepCalendar(null);return true}catch{return false}})
   again(ok?'':'That didn’t go through. Try again.');if(ok)calendarChanged()
  }
 })
 const ready=form=>{const b=form.querySelector('button');b.disabled=!form.querySelector('input').value.trim()}
 d.addEventListener('input',e=>{const form=e.target.closest('.planLink');if(form){ready(form);form.querySelector('.planWrong').textContent=''}})
 // Pasting a whole link is the whole job, so there's nothing left to tap.
 d.addEventListener('paste',e=>{const form=e.target.closest('.planLink');if(form)setTimeout(()=>{ready(form);if(/^(https|webcals?):\/\/\S+$/i.test(form.querySelector('input').value.trim()))form.requestSubmit()})})
 d.addEventListener('submit',async e=>{
  e.preventDefault()
  const form=e.target,field=form.querySelector('input'),button=form.querySelector('button'),problem=form.querySelector('.planWrong'),url=field.value.trim()
  if(!url||form.dataset.busy)return
  form.dataset.busy='1';button.disabled=true;button.textContent='Reading your calendar';problem.textContent='';field.blur()
  const r=await calendarTurn(()=>askCalendar({do:'link',url}).catch(()=>({error:'down'})))
  if(r.on){keepCalendar(r);calendarTried=Date.now();if(d.isConnected)again();return calendarChanged()}
  if(!d.isConnected)return
  delete form.dataset.busy;button.disabled=false;button.textContent='Connect';problem.textContent=calendarTrouble[r.error]||calendarTrouble.down
 })
}
// Home and Settings behind the page catch up right away.
function calendarChanged(){if(!detail&&['Home','Settings'].includes(page)){const y=scrollY;render();scrollTo(0,y)}}
const calendarRow=()=>calendarReady()?`<button type=button class=gapLink onclick="openCalendar()"><span>Calendar</span><span class=rowEnd>${calendarOn()?'On':'Off'}${icon('right',18)}</span></button>`:''
// Coming back from Google. The server has the last word on whether it worked.
async function calendarReturned(how){
 if(!calendarReady())return
 if(how!=='on')return openCalendar(how==='no'?'Google Calendar wasn’t connected. Leave the calendar box ticked on Google’s page.':'That didn’t finish. Try connecting again.')
 const r=await calendarTurn(()=>askCalendar({do:'today'}).catch(()=>({error:'down'})))
 if(r.on===''||!r.on&&!calendarOn())return openCalendar('That didn’t finish. Try connecting again.')
 if(r.on)keepCalendar(r.events?r:{on:r.on,day:localDay(),events:[]})
 calendarTried=Date.now();calendarChanged();openCalendar(r.events?'':'Connected, but Google isn’t answering yet. Check back in a minute.')
}
addEventListener('visibilitychange',()=>{if(!document.hidden){loadCalendar();planMoved()}})
setInterval(()=>{if(!document.hidden)planMoved()},30000)
