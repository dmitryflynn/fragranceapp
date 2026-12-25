// Premium: the plans, who has them, and every screen about joining or leaving.
//
// Nothing here takes a payment. The three functions under "Payments go here" are the
// only places that will talk to a payment company. Until then they change a preview
// saved on this device, so each screen can be seen and tested.
//
// This file only decides what to draw. When Premium is real, the server has to decide
// who is a member and count what they use, because anything in a browser can be edited.

// Friends must not meet buttons that lead nowhere, so only the owner sees Premium for
// now. To open it to everyone, make this return true once payments work.
const premiumVisible=()=>!!globalThis.koloneSession?.owner

const premiumPlans={
 year:{name:'Yearly',price:'$29.99',each:'year',note:'$2.50 a month'},
 month:{name:'Monthly',price:'$4.99',each:'month',note:'Billed monthly'}
}
const trialDays=21
// How many times a month each tool can be used. Asking again about the same scent is free.
const premiumLimits={ask:{free:3,member:300},scan:{free:10,member:100},buy:{free:1,member:30},layer:{free:4,member:300}}

// ---------- Who has Premium ----------
// status is free, trial, member, canceled (paid up, not renewing), pastdue or ended.
const premiumDefault={status:'free',plan:'year',ends:'',started:''}
function membership(){
 let saved
 try{saved=JSON.parse(local.get('premium'))}catch{}
 const m={...premiumDefault,...(saved&&typeof saved==='object'?saved:{})}
 if(!premiumPlans[m.plan])m.plan='year'
 // A trial or a canceled plan runs out by itself.
 if(['trial','canceled'].includes(m.status)&&m.ends&&m.ends<localDay())m.status='ended'
 return m
}
const setMembership=change=>local.put('premium',JSON.stringify({...membership(),...change}))
// A failed card keeps Premium on while they fix it.
const isPremium=()=>['trial','member','canceled','pastdue'].includes(membership().status)
const daysLeft=m=>Math.max(0,daysApart(m.ends,localDay()))
const dayAhead=n=>dayBefore(localDay(),-n)
const longDay=day=>new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',timeZone:'UTC'})
const nextMonthDay=()=>{const d=new Date();return longDay(localDay(new Date(d.getFullYear(),d.getMonth()+1,1)))}

// ---------- Monthly use ----------
// Kept as lists of what was asked about, so opening the same scent twice counts once.
function monthlyUse(){
 let saved
 try{saved=JSON.parse(local.get('premiumUse'))}catch{}
 return saved?.month===localDay().slice(0,7)?saved:{month:localDay().slice(0,7)}
}
const usesLeft=tool=>Math.max(0,premiumLimits[tool][isPremium()?'member':'free']-(monthlyUse()[tool]?.length||0))
const alreadyUsed=(tool,key)=>!!monthlyUse()[tool]?.includes(key)
function countUse(tool,key=String(Date.now())){
 const use=monthlyUse()
 if(!use[tool]?.includes(key))local.put('premiumUse',JSON.stringify({...use,[tool]:[...(use[tool]||[]),key]}))
}
// True when the tool can open. Otherwise it shows why, and what they can do about it.
function mayUse(tool,key=''){
 if(usesLeft(tool)||alreadyUsed(tool,key))return true
 if(isPremium())message('That’s the limit for this month. It resets on '+nextMonthDay()+'.')
 else openPremium(tool)
 return false
}

// ---------- Payments go here ----------
// 1. Send them to the payment page, then show welcomePremium() when they come back.
async function startCheckout(plan){
 setMembership({status:'member',plan,ends:dayAhead(plan==='year'?365:30),started:localDay()})
 welcomePremium()
}
// 2. The payment company's own page for cards and receipts.
async function openBilling(){message('This opens once payments are connected.')}
// 3. Stop the plan from renewing. They keep what they paid for.
async function endRenewal(){setMembership({status:'canceled'})}

// ---------- The lit stage ----------
// The same room as the wear moment, with their own bottle in it. `body` is trusted HTML.
function premiumStage(label,body,id){
 for(const open of document.querySelectorAll('dialog[open]'))open.close()
 const d=document.createElement('dialog'),still=matchMedia('(prefers-reduced-motion: reduce)').matches
 d.className='premiumStage';d.setAttribute('aria-label',label);d.tabIndex=-1;d.autofocus=true
 d.innerHTML=`<div class=stagePhoto aria-hidden=true><canvas></canvas></div><div class=stageBody>${body}</div>`
 let frame=0,image=null
 d.onclose=()=>{cancelAnimationFrame(frame);d.querySelector('canvas').getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();image?.close();image=null;d.remove()}
 d.addEventListener('click',e=>{if(e.target.closest('[data-close]'))d.close()})
 document.body.append(d);d.showModal();d.focus({preventScroll:true})
 ;(async()=>{
  try{
   const cut=id&&map[id]?await filmPhoto(id):null
   if(!d.isConnected)return cut?.close()
   image=cut
   const canvas=d.querySelector('canvas'),draw=film(canvas,image),start=performance.now()
   canvas.film=draw
   // Stops once the light has settled, so a page left open costs nothing.
   const step=now=>{const t=(now-start)/1000;draw(t);if(t<9&&d.isConnected)frame=requestAnimationFrame(step)}
   still?draw(30):step(start)
  }catch{issue('Premium photo')} // The words still show on black.
 })()
 return d
}
// The bottle they wear most, then anything they own, then one from today's picks.
function favoriteBottle(){
 const worn=ranking(state.wears.map(w=>w.id)).map(x=>x[0])
 return [...worn,...state.Shelf,...dailySet,...featured].find(id=>map[id]&&!state.custom.some(r=>r[8]===id))
}

// ---------- The offer ----------
// Why they are here changes the first lines. Nothing else on the page changes.
const premiumReasons={
 ask:()=>['That’s your three for the month.','They return on '+nextMonthDay()+'.'],
 buy:()=>['You’ve used this month’s verdict.','It returns on '+nextMonthDay()+'.'],
 layer:()=>['You’ve used this month’s pairings.','They return on '+nextMonthDay()+'.'],
 scan:()=>['You’ve used this month’s scans.','They return on '+nextMonthDay()+'.'],
 letter:()=>['Your month, in writing.',''],
 ended:()=>['Come back to Premium.','']
}
const premiumBenefits=[['Ask','Ask what to wear, for any plan'],['Verdict','Know if a bottle is worth buying'],['Letter','A letter about your month in scent']]
function openPremium(reason=''){
 const m=membership()
 if(['member','canceled','pastdue'].includes(m.status))return managePremium()
 const [title,line]=premiumReasons[reason]?.()||['Your private fragrance advisor.','']
 let plan='year'
 const terms=()=>`${premiumPlans[plan].price} each ${premiumPlans[plan].each} until you cancel.`
 const d=premiumStage('KOLONE Premium',`<h2>${title}</h2>${line?`<p class=stageLine>${line}</p>`:''}
 <ul class=stageList>${premiumBenefits.map(([k,text])=>`<li>${icon(k,24)}<span>${text}</span></li>`).join('')}</ul>
 <div class=planPick role=radiogroup aria-label=Plan>${Object.entries(premiumPlans).map(([k,p])=>`<button type=button role=radio data-plan=${k} aria-checked=${k===plan} tabindex=${k===plan?0:-1}><span>${p.name}</span><strong>${p.price}</strong><small>${p.note}</small></button>`).join('')}</div>
 <button type=button class=stageMain data-buy>Join Premium</button>
 <div class=stageFoot><p data-terms>${terms()}</p><button type=button data-close>Not now</button></div>`,favoriteBottle())
 const choose=button=>{
  plan=button.dataset.plan
  for(const b of d.querySelectorAll('[data-plan]')){const on=b===button;b.setAttribute('aria-checked',String(on));b.tabIndex=on?0:-1}
  d.querySelector('[data-terms]').textContent=terms()
 }
 const picker=d.querySelector('.planPick')
 picker.onclick=e=>{const b=e.target.closest('[data-plan]');if(b)choose(b)}
 // Arrow keys move between plans, the way radio buttons do.
 picker.onkeydown=e=>{if(!/^Arrow/.test(e.key))return;e.preventDefault();const other=picker.querySelector('[aria-checked=false]');choose(other);other.focus()}
 const buy=d.querySelector('[data-buy]')
 buy.onclick=async()=>{
  buy.disabled=true
  try{await startCheckout(plan)}catch{buy.disabled=false;buy.textContent='Try again';issue('Checkout')}
 }
}
function welcomePremium(){
 const d=premiumStage('Welcome to Premium',`<h2>Welcome to Premium.</h2><p class=stageLine>KOLONE knows your shelf. Ask it anything.</p>
 <button type=button class=stageMain data-first>${state.Shelf.length?'Ask your first question':'Add your bottles'}</button><div class="stageFoot one"><button type=button data-close>Done</button></div>`,favoriteBottle())
 d.querySelector('[data-first]').onclick=()=>{d.close();state.Shelf.length?openAsk():go('Add')}
 if(page==='Settings'||page==='Home'||page==='Profile')render()
}

// ---------- Managing it ----------
function premiumLine(m=membership()){
 const plan=premiumPlans[m.plan],when=m.ends?longDay(m.ends):''
 return {
  free:'Your private fragrance advisor',
  trial:daysLeft(m)?`Free for ${daysLeft(m)} more ${daysLeft(m)===1?'day':'days'}`:'Free until tonight',
  member:`${plan.name} · Renews ${when}`,
  canceled:`On until ${when}`,
  pastdue:'Your card didn’t go through',
  ended:'Everything you saved is still here'
 }[m.status]||''
}
function managePremium(){
 const m=membership(),plan=premiumPlans[m.plan],other=m.plan==='year'?'month':'year'
 const row=(k,text,attr)=>`<button type=button class=premiumRow ${attr}>${icon(k,22)}<span>${text}</span>${icon('right',17)}</button>`
 const d=sheet('Premium',`<div class=planNow><strong>${plan.price}</strong><span>each ${plan.each}</span></div><p>${esc(m.status==='canceled'?`Canceled. Premium stays on until ${longDay(m.ends)}.`:m.status==='pastdue'?'Your card didn’t go through. Premium stays on for 7 days while you fix it.':`Renews ${longDay(m.ends)}.`)}</p>
 ${m.status==='canceled'?'<button type=button class="pill wide" data-resume>Keep Premium</button>':m.status==='pastdue'?'<button type=button class="pill wide" data-billing>Update card</button>':''}
 ${m.status==='member'?row('Plan',`Switch to ${premiumPlans[other].name.toLowerCase()}`,'data-switch'):''}${row('Card','Card and receipts','data-billing')}${row('Gift','Give Premium','data-gift')}
 ${m.status==='canceled'?'':'<button type=button class="link cancelPlan" data-cancel>Cancel Premium</button>'}`)
 d.classList.add('premiumSheet')
 d.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  if('billing' in b.dataset)openBilling()
  if('gift' in b.dataset){d.close();openGift()}
  if('cancel' in b.dataset){d.close();cancelPremium()}
  if('resume' in b.dataset){setMembership({status:'member'});d.close();message('Premium will renew');refreshPremium()}
  if('switch' in b.dataset){d.close();switchPlan(other)}
 }
}
function switchPlan(to){
 const p=premiumPlans[to],m=membership()
 const d=sheet('Switch to '+p.name.toLowerCase(),`<div class=planNow><strong>${p.price}</strong><span>each ${p.each}</span></div><p>Starts ${longDay(m.ends)}, when your current plan runs out.</p><button type=button class="pill wide" data-yes>Switch plan</button>`)
 d.querySelector('[data-yes]').onclick=()=>{setMembership({plan:to});d.close();message('Plan switched');refreshPremium()}
}
// Two taps, and nothing in the way. It says plainly what they keep.
function cancelPremium(){
 const m=membership()
 const d=sheet('Cancel Premium?',`<p>Premium stays on until ${longDay(m.ends)}. Your shelf, diary, letters and memories stay yours.</p><button type=button class="pill wide" data-stay>Keep Premium</button><button type=button class="chip wide" data-leave>Cancel Premium</button>`)
 d.querySelector('[data-stay]').onclick=()=>d.close()
 d.querySelector('[data-leave]').onclick=async e=>{
  e.target.disabled=true
  try{await endRenewal()}catch{e.target.disabled=false;return message('That didn’t work. Try again.')}
  d.close();message('Canceled. Premium stays on until '+longDay(m.ends));refreshPremium()
 }
}
const refreshPremium=()=>{if(!detail&&['Settings','Home','Profile'].includes(page))render()}

// ---------- A year as a gift ----------
function openGift(){
 const d=sheet('Give a year',`<div class=giftCard><svg class=giftMark viewBox="0 0 344 62" fill=none stroke=currentColor stroke-width=8 aria-hidden=true></svg><div><strong data-to>For someone special</strong><span data-note>A year of KOLONE Premium</span></div></div>
 <label>Their name<input name=to maxlength=40 autocomplete=off placeholder="Name"></label><label>Your note<input name=note maxlength=90 autocomplete=off placeholder="Optional"></label>
 <button type=button class="pill wide" data-give>Give for ${premiumPlans.year.price}</button>`)
 d.classList.add('premiumSheet')
 d.querySelector('.giftMark').innerHTML=document.querySelector('header .logo')?.innerHTML||''
 d.querySelector('[name=to]').oninput=e=>{d.querySelector('[data-to]').textContent=e.target.value.trim()?'For '+e.target.value.trim():'For someone special'}
 d.querySelector('[name=note]').oninput=e=>{d.querySelector('[data-note]').textContent=e.target.value.trim()||'A year of KOLONE Premium'}
 d.querySelector('[data-give]').onclick=()=>openBilling()
}

// ---------- Where it shows ----------
// Settings, right under Account. The owner also gets a switch that previews each status.
function premiumPanel(){
 if(!premiumVisible())return ''
 const m=membership(),names={free:'Free',trial:'Trial',ending:'Trial, 3 days left',member:'Member',canceled:'Canceled',pastdue:'Card failed',ended:'Ended'}
 const now=m.status==='trial'&&daysLeft(m)<=3?'ending':m.status
 return `<section class=analysis><h2>Premium</h2><button type=button class=premiumRow onclick="openPremium('${m.status==='ended'?'ended':''}')">${icon('Premium',24)}<span>KOLONE Premium<small>${esc(premiumLine(m))}</small></span>${icon('right',18)}</button>
 <label class=premiumPreview>Preview as<select onchange="previewPremium(this.value)">${Object.entries(names).map(([k,n])=>`<option value=${k} ${k===now?'selected':''}>${n}</option>`).join('')}</select></label></section>`
}
function previewPremium(status){
 const ends={trial:dayAhead(trialDays),ending:dayAhead(3),member:dayAhead(365),canceled:dayAhead(24),pastdue:dayAhead(7),ended:dayBefore(localDay())}[status]||''
 setMembership({...premiumDefault,status:status==='ending'?'trial':status,ends,started:localDay()})
 for(const k of ['premiumUse','premiumSeen'])local.put(k,'')
 render()
}
// At most one line on Home, in the same slot as every other question, and only when
// something is about to change. Closing it keeps it closed.
function premiumPrompt(){
 if(!premiumVisible())return ''
 const m=membership(),asked=monthlyUse().ask?.length||0
 const [title,line]=m.status==='pastdue'?['Your card didn’t go through','Premium stays on while you fix it']:
  m.status==='trial'&&daysLeft(m)<=3?['Premium ends '+(daysLeft(m)?longDay(m.ends):'tonight'),asked>1?`You asked ${asked} times this month`:'Keep your fragrance advisor']:
  m.status==='ended'?['You’re on the free plan now','Everything you saved is still here']:[]
 const seen=m.status+m.ends
 if(!title||local.get('premiumSeen')===seen)return ''
 return `<div class="signal invitation"><button onclick="openPremium('${m.status==='ended'?'ended':''}')"><strong>${title}</strong><br>${line} ${icon('right',15)}</button><button class=circle aria-label=Dismiss onclick="local.put('premiumSeen','${seen}');this.parentElement.remove()">×</button></div>`
}
