// Today's weather for What to Wear, so nobody has to pick it by hand.
//
// It is off until someone taps "Use my location" in the weather sheet. The phone rounds the place to about
// 11 km first, and keeps it on this device only. It is not part of the collection, so it
// is never backed up. The server looks up one forecast a day and stores nothing.
// A choice made by hand always wins for that day.
const weatherKinds=['Warm','Cool','Rain']
const stored=key=>{try{return JSON.parse(local.get(key))||null}catch{return null}}
const zone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone
let weatherNow=stored('weather'),weatherTried=0,weatherComing=!!weatherNow
const canLocate=()=>!!globalThis.navigator?.geolocation
// A new time zone means someone traveled, so the old place no longer counts.
function weatherPlace(){
 const saved=stored('weatherPlace')
 return saved?.tz===zone()&&Array.isArray(saved.place)?saved.place:null
}
const rememberPlace=place=>local.put('weatherPlace',place?JSON.stringify({place,tz:zone()}):'')
const hoursOf=list=>Array.isArray(list)&&list.length>=23&&list.every(Number.isFinite)
// Each forecast brings tomorrow's with it, so the first opening of a day starts with the right
// weather, instead of changing the pick and the picture a moment later.
const autoWeather=()=>[weatherNow,weatherNow?.next].find(w=>w?.day===localDay())||null
// Rain that has passed for the day no longer counts, so the pick and the sky agree.
function dayKind(w,now=new Date()){
 if(w?.kind!=='Rain'||!w.sky)return w?.kind
 const last=w.sky.findLastIndex(isWet)
 return last<0||last>=now.getHours()?'Rain':w.high>=70?'Warm':w.high<=55?'Cool':'Any'
}
const isWet=code=>['rain','storm'].includes(skyOf(code))
// For the picture only: while today's forecast is on its way, yesterday's is a better guess
// than an empty sky.
const skyWeather=()=>autoWeather()||(weatherComing&&weatherPlace()?weatherNow:null)
// What today is like. Picking the blank "Weather" option by hand also counts as a choice.
function todayContext(){
 const chosen=state.context?.date===localDay()?state.context:{},kind=dayKind(autoWeather())
 const plan='occasion' in chosen?null:planAhead()
 return {...(!('weather' in chosen)&&weatherKinds.includes(kind)?{weather:kind}:{}),...(plan?{occasion:plan.kind}:{}),...chosen}
}
const degrees=high=>(defaultReminders().unit==='C'?Math.round((high-32)/1.8):Math.round(high))+'°'
const byHand=()=>state.context?.date===localDay()&&'weather' in state.context
const skyPaths={
 Warm:'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4',
 Cool:'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.6 4.6 12 7l2.4-2.4M9.6 19.4 12 17l2.4 2.4',
 Rain:'M7 14.5a4 4 0 0 1 .6-7.9 5 5 0 0 1 9.5 1.3 3.4 3.4 0 0 1-.4 6.6M9 17l-1 3M13 17l-1 3M17 17l-1 3',
 Any:'M7 18a4.2 4.2 0 0 1 .6-8.3 5.2 5.2 0 0 1 9.9 1.4A3.5 3.5 0 0 1 17 18Z',
 place:'M20 4 4 10.7l7 2.3 2.3 7Z'
}
const skyIcon=(name,size=18)=>`<svg width=${size} height=${size} viewBox="0 0 24 24" fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round aria-hidden=true><path d="${skyPaths[name]}"/></svg>`
// The two buttons above a pick. The weather one always says the most it knows.
function contextPicker(){
 const ctx=todayContext(),auto=autoWeather(),chosen=weatherKinds.includes(ctx.weather)?ctx.weather:''
 const local=!byHand()&&auto,mild=local&&dayKind(auto)==='Any'
 // What is falling right now comes first, because the picture behind the bottle shows it too.
 const now=local?.sky&&{snow:'Snow',fog:'Fog',storm:'Storm',rain:'Rain'}[skyOf(local.sky[new Date().getHours()])]
 const look=now?[now==='Snow'?'Cool':now==='Storm'||now==='Rain'?'Rain':'Any',degrees(auto.high)+' '+now]:chosen?[chosen,(local?degrees(auto.high)+' ':'')+chosen+(local?.sky&&chosen==='Rain'?local.sky.some(isWet)?' later':' likely':'')]:mild?['Any',degrees(auto.high)+' Mild']:canLocate()&&!weatherPlace()?['place','Local weather']:['Any','Weather']
 // A plan from their calendar says what it is, like "Dinner at 7 PM".
 const plan=occasionByHand()?null:planAhead(),occasion=plan?planLabel(plan):occasionFit[ctx.occasion]?ctx.occasion:''
 return `<div class="duo conditions"><button type=button data-set="${!!(chosen||mild)}" aria-label="Weather, ${look[1]}" onclick="openWeather()">${skyIcon(look[0])}<span>${look[1]}</span></button><button type=button data-set="${!!occasion}" aria-label="Occasion, ${occasion||'not set'}" onclick="openOccasion()"><span>${occasion||'Occasion'}</span></button></div>`
}
const choices=(list,on,draw=()=>'')=>`<div class=dayChoices role=group>${list.map(k=>`<button type=button data-pick="${k}" aria-pressed="${on===k}">${draw(k)}<span>${k}</span></button>`).join('')}</div>`
// Tapping the chosen one again clears it.
function openOccasion(){
 if(document.querySelector('dialog[open]'))return
 const on=todayContext().occasion,plan=occasionByHand()?null:planAhead()
 const top=plan?`<button type=button class="skyNow planNow" data-calendar><strong>${esc(planName(plan))}</strong><span>${plan.at===null?'Today':underway(plan)?'Now':planTime(plan.at)}</span>${icon('right',18)}</button>`:calendarReady()&&!calendarOn()?'<button type=button class="pill wide" data-calendar>Use my calendar</button>':calendarOn()&&occasionByHand()&&planAhead()?'<button type=button class="chip wide" data-back>Use my calendar</button>':''
 const d=sheet('Where are you going?',top+choices(Object.keys(occasionFit),on))
 d.classList.add('whereSheet')
 d.querySelector('[data-calendar]')?.addEventListener('click',()=>openCalendar())
 // Back to the calendar after choosing by hand.
 d.querySelector('[data-back]')?.addEventListener('click',()=>{d.close();const {occasion,...rest}=state.context;state.context=rest;save('Today’s pick updated');rotationIndex=0;updateRotation()})
 d.querySelector('.dayChoices').onclick=e=>{const k=e.target.closest('button')?.dataset.pick;if(k){d.close();setContext('occasion',k===on?'Occasion':k)}}
}
function openWeather(){
 if(document.querySelector('dialog[open]'))return
 const on=todayContext().weather,auto=autoWeather(),place=weatherPlace()
 const top=auto&&!byHand()?`<p class=skyNow>${skyIcon(dayKind(auto),34)}<strong>${degrees(auto.high)}</strong><span>${dayKind(auto)==='Any'?'Mild':dayKind(auto)} where you are</span></p>`
  :canLocate()?`<button type=button class="pill wide" data-local>${skyIcon('place')}${place?'Use my local weather':'Use my location'}</button><p class=skyNote role=status>${place?'':'KOLONE only sees your general area.'}</p>`:''
 const d=sheet('Today’s weather',top+choices(weatherKinds,byHand()||!auto?on:'',k=>skyIcon(k,26)))
 d.classList.add('skySheet')
 d.querySelector('.dayChoices').onclick=e=>{const k=e.target.closest('button')?.dataset.pick;if(!k)return;d.close()
  // Letting go of a choice goes back to the real weather, when there is any.
  if(k!==on||!byHand())return setContext('weather',k)
  if(!autoWeather())return setContext('weather','Weather')
  dropWeather();save('Today’s pick updated');rotationIndex=0;updateRotation();planPicks()}
 const local=d.querySelector('[data-local]')
 if(local)local.onclick=async()=>{
  local.disabled=true;local.lastChild.textContent='Finding your weather'
  const result=await useLocalWeather()
  if(!d.open)return
  if(result==='ok')return d.close()
  local.disabled=false;local.lastChild.textContent='Try again'
  d.querySelector('.skyNote').textContent=result==='place'?'Location is off for KOLONE. Allow it in your phone settings, or pick one below.':'The weather isn’t loading. Pick one below for now.'
 }
}
const dropWeather=()=>{const {weather,...rest}=state.context;state.context=rest}
const planPicks=()=>{if(!detail&&page==='Home')planDaily().catch(()=>issue('Daily picks'))}
// Runs when the app opens or comes back. One good answer lasts the day.
async function loadWeather(now=false){
 try{return await askWeather(now)}finally{if(weatherComing){weatherComing=false;refreshSea()}}
}
async function askWeather(now){
 if(weatherNow?.day===localDay()||!now&&Date.now()-weatherTried<900000)return !!autoWeather()
 weatherTried=Date.now()
 // Only where the phone already said yes, so this can never bring up a question.
 if(!now&&stored('weatherPlace')){
  const allowed=await navigator.permissions?.query({name:'geolocation'}).then(p=>p.state==='granted').catch(()=>false)
  if(allowed)await roughPlace().then(rememberPlace).catch(()=>{})
 }
 const place=weatherPlace(),day=localDay()
 if(!place)return false
 try{
  const r=await fetch('/api/weather',{method:'POST',headers:apiHeaders,body:JSON.stringify({place}),signal:AbortSignal.timeout(8000)})
  if(!r.ok)throw Error()
  const d=await r.json()
  // Turned off while it was loading.
  if(!weatherPlace()||!Number.isFinite(d.high))return false
  const read=({kind,high,sky,wind,sun},day)=>({day,kind,high,...(hoursOf(sky)?{sky}:{}),...(hoursOf(wind)?{wind}:{}),...(Array.isArray(sun)&&sun.length===2&&sun.every(Number.isFinite)?{sun}:{})})
  const {next}=d
  // Just after midnight the answer can still be yesterday's. Its tomorrow is today.
  weatherNow={...read(d,[d.date,next?.date].includes(day)?d.date:day),...(next?.date&&Number.isFinite(next.high)?{next:read(next,next.date)}:{})};local.put('weather',JSON.stringify(weatherNow))
 }catch{return false}
 // Leave the card alone if someone is already browsing other picks.
 if(!rotationIndex&&!document.querySelector('dialog[open]:not(.skySheet)'))updateRotation()
 planPicks()
 return true
}
// Returns 'ok', 'place' when the phone says no, or 'offline'.
async function useLocalWeather(){
 if(!weatherPlace())try{rememberPlace(await roughPlace())}catch{return 'place'}
 // Asking for it replaces whatever was picked by hand earlier today.
 if(state.context&&'weather' in state.context){dropWeather();save('')}
 rotationIndex=0
 const found=await loadWeather(true)
 updateRotation()
 return found?'ok':'offline'
}
async function toggleWeather(button){
 if(weatherPlace()){rememberPlace(null);weatherNow=null;local.put('weather','');message('Local weather is off')}
 else{
  button.disabled=true
  const result=await useLocalWeather()
  button.disabled=false
  message({ok:'Local weather is on',place:'Location is off for KOLONE. Allow it in your phone settings.',offline:'Saved. The weather isn’t loading right now.'}[result])
 }
 button.setAttribute('aria-checked',String(!!weatherPlace()))
}
const weatherSwitch=()=>canLocate()?`<button type=button class=hapticRow role=switch aria-label="Local weather" aria-checked="${!!weatherPlace()}" onclick="toggleWeather(this)"><span>Local weather<small>From your general area, by Open‑Meteo</small></span><i aria-hidden=true></i></button>`:''
addEventListener('visibilitychange',()=>{if(!document.hidden)loadWeather()})
