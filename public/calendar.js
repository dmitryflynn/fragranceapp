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
const planName=p=>p.what?p.what[0].toUpperCase()+p.what.slice(1):p.kind
// The next thing worth dressing for. Something at 8 PM shouldn't choose a morning scent,
// so Home only looks a few hours ahead.
function planAhead(hours=5){
 const now=minutesNow(),left=plansToday().filter(p=>p.end>now)
 return left.find(p=>p.at!==null&&p.at-now<=hours*60)||left.find(p=>p.at===null)||null
}
// The plan a question is about. "Tonight" means the evening, and another day means none.
function planFor(text){
 if(/\b(tomorrow|weekend|next week|yesterday|(mon|tues|wednes|thurs|fri|satur|sun)day)\b/i.test(text))return null
 if(!/\b(tonight|tn|this evening|later|after (work|school))\b/i.test(text))return planAhead(24)
 const now=minutesNow();return plansToday().find(p=>p.end>now&&(p.at===null||p.at>=1020))||null
}
const planPhrase=p=>p&&p.what?p.what+(p.at===null?' today':' at '+planTime(p.at)):''
const occasionByHand=()=>state.context?.date===localDay()&&'occasion' in state.context
function keepCalendar(r){
 calendarNow=r?.on?{on:r.on,day:r.day||calendarNow?.day,events:r.events||calendarNow?.events||[],at:Date.now()}:null
 local.put('calendar',calendarNow?JSON.stringify(calendarNow):'')
}
async function askCalendar(body){
 const r=await fetch('/api/calendar',{method:'POST',headers:apiHeaders,body:JSON.stringify({tz:zone(),...body}),cache:'no-store',signal:AbortSignal.timeout(20000)})
 return await r.json().catch(()=>({error:'down'}))
}
// Runs when the app opens or comes back, at most every ten minutes.
async function loadCalendar(now=false){
 if(!calendarOn()||!now&&Date.now()-calendarTried<600000)return
 calendarTried=Date.now()
 try{
  const r=await askCalendar({do:'today'})
  // A moment without a connection keeps what it knew. Only a real no turns it off.
  if(r.on===''){const lost=r.error;keepCalendar(null);if(lost)message('Your calendar disconnected. Connect it again in Settings.')}
  else if(r.events)keepCalendar(r)
  else return
 }catch{return}
 if(!rotationIndex&&page==='Home'&&!detail&&!document.querySelector('dialog[open]'))updateRotation()
}

// ---------- The page ----------
const calendarTrouble={
 link:'That isn’t a private calendar link. It should start with https and end in .ics.',
 gone:'That link doesn’t open. Copy it again, or reset it in your calendar’s settings.',
 file:'That link opened, but there’s no calendar in it.',big:'That calendar is too big for KOLONE to read.',
 busy:'Too many tries. Wait an hour.',down:'That calendar isn’t answering. Try again in a moment.'
}
const calendarList=()=>{
 const list=plansToday(),now=minutesNow()
 return list.length?`<ul class=planList>${list.map(p=>`<li${p.end<=now?' class=over':''}><span>${p.at===null?'Today':planTime(p.at)}</span><strong>${esc(planName(p))}</strong></li>`).join('')}</ul>`:'<p class=planNone>Nothing to dress for today.</p>'
}
function calendarBody(){
 if(calendarOn())return `<h3 class=planLead>Today</h3>${calendarList()}
  <button type=button class="chip wide" data-off>Disconnect ${calendarNow.on==='google'?'Google Calendar':'calendar'}</button>`
 const google=koloneSession.calendar==='google'
 return `<h3 class=planLead>Dress for what’s ahead.</h3><p class=planNote>KOLONE reads today’s events to tell dinner from work, then keeps only that and the time. Never names, places or guests.</p>
  ${google?'<button type=button class="pill wide" data-google>Connect Google Calendar</button>':''}
  <form class=planLink novalidate><label>${google?'Or use a private link':'Private calendar link'}<input type=url inputmode=url autocomplete=off autocapitalize=none autocorrect=off spellcheck=false maxlength=700 placeholder="Paste your link"></label>
  <p class=planWrong role=alert></p><button class="${google?'chip':'pill'} wide">Connect</button></form>
  <details class=planHelp><summary>Where to find your link</summary><ol><li>On a computer, open Google Calendar and go to Settings.</li><li>Under “Settings for my calendars”, choose your calendar.</li><li>Scroll to “Integrate calendar” and copy “Secret address in iCal format”.</li></ol><p>Anyone with this link can see your events, so only paste it here.</p></details>`
}
function openCalendar(){
 for(const open of document.querySelectorAll('dialog[open]'))open.close()
 const d=sheet('Calendar',`<div class=planBody>${calendarBody()}</div>`,'page'),body=d.querySelector('.planBody')
 d.classList.add('calendarPage')
 const again=()=>{body.innerHTML=calendarBody()}
 d.addEventListener('click',async e=>{
  const b=e.target.closest('button')
  // The whole app leaves for Google and comes back, so no pop-up can be blocked.
  if(b&&'google' in b.dataset){b.disabled=true;b.textContent='Opening Google';location.href='/api/calendar/google'}
  if(b&&'off' in b.dataset){
   b.disabled=true
   try{const r=await askCalendar({do:'off'});if(r.on!=='')throw Error();keepCalendar(null);again();calendarChanged()}
   catch{b.disabled=false;message('That didn’t go through. Try again.')}
  }
 })
 d.addEventListener('submit',async e=>{
  e.preventDefault()
  const form=e.target,field=form.querySelector('input'),button=form.querySelector('button'),wrong=form.querySelector('.planWrong')
  if(!field.value.trim())return field.focus()
  button.disabled=true;button.textContent='Reading your calendar';wrong.textContent=''
  let r;try{r=await askCalendar({do:'link',url:field.value.trim()})}catch{r={error:'down'}}
  if(!d.isConnected)return r.on&&keepCalendar(r)
  if(r.on){keepCalendar(r);again();return calendarChanged()}
  button.disabled=false;button.textContent='Connect';wrong.textContent=calendarTrouble[r.error]||calendarTrouble.down
 })
}
// Home and Settings behind the page catch up right away.
function calendarChanged(){if(!detail&&['Home','Settings'].includes(page)){const y=scrollY;render();scrollTo(0,y)}}
const calendarRow=()=>calendarReady()?`<button type=button class=gapLink onclick="openCalendar()"><span>Calendar</span><span class=rowEnd>${calendarOn()?'On':'Off'}${icon('right',18)}</span></button>`:''
// Coming back from Google. True when the address was about the calendar.
function calendarReturned(how){
 if(!calendarReady())return
 if(how==='on')askCalendar({do:'today'}).then(r=>{keepCalendar(r.on?r:{on:'google',day:localDay(),events:[]});calendarChanged();openCalendar()}).catch(()=>{keepCalendar({on:'google',day:localDay(),events:[]});openCalendar()})
 else{openCalendar();message(how==='no'?'Google Calendar wasn’t connected.':'That didn’t finish. Try connecting again.')}
}
addEventListener('visibilitychange',()=>{if(!document.hidden)loadCalendar()})
