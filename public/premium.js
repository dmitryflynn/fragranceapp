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
 year:{name:'Yearly',price:'$29.99',each:'year'},
 month:{name:'Monthly',price:'$4.99',each:'month'}
}
const trialDays=21
// How many times a month each tool can be used. Asking again about the same scent is free.
const premiumLimits={ask:{free:3,member:300},scan:{free:10,member:100},buy:{free:1,member:30},layer:{free:4,member:300}}

// ---------- Who has Premium ----------
// status is free, trial, member, canceled (paid up, not renewing), pastdue or ended.
// `ends` is the day it renews or stops. `next` is a plan change waiting for that day.
// `starts` is the first charge for someone who joined during their trial.
const premiumDefault={status:'free',plan:'year',ends:'',started:'',next:'',starts:''}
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
// The year only shows when the day is far enough away to be unclear.
const longDay=day=>new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',...(daysApart(day,localDay())>180?{year:'numeric'}:{}),timeZone:'UTC'}).replace(' ','\u00a0')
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
 isPremium()?memberLimit(tool):openPremium(tool)
 return false
}

// ---------- Payments go here ----------
// 1. Send them to the payment page, then show welcomePremium() when they come back.
async function startCheckout(plan){
 const m=membership(),length=plan==='year'?365:30
 // Joining during a trial doesn't cut it short. The first charge waits until it ends.
 const early=m.status==='trial'&&m.ends>localDay()
 setMembership({status:'member',plan,next:'',starts:early?m.ends:'',ends:early?m.ends:dayAhead(length),started:m.started||localDay()})
 welcomePremium()
}
// 2. The payment company's own page for cards and receipts. Returns false until it exists.
async function openBilling(){return false}
// 3. Stop the plan from renewing. They keep what they paid for.
async function endRenewal(){setMembership({status:'canceled',next:''})}

// ---------- The lit room ----------
// Everything Premium happens in the same room as the wear moment, with a real bottle in
// it. The room starts dark, the light comes up, and the words sit low on the screen.
//
// `words(html)` swaps the text (trusted HTML only). `light(ids)` changes what stands in
// the room: one bottle, a row of them, or an empty list for the bare surface. With
// `from`, the room opens out of that element, already lit, like a window.
function premiumRoom(label,html,ids=[],from=null){
 for(const open of document.querySelectorAll('dialog[open]'))open.close()
 const d=document.createElement('dialog'),still=matchMedia('(prefers-reduced-motion: reduce)').matches
 d.className='premiumRoom';d.setAttribute('aria-label',label);d.tabIndex=-1;d.autofocus=true
 d.innerHTML=`<div class=roomPhoto aria-hidden=true></div><svg class=roomMark viewBox="0 0 344 62" fill=none stroke=currentColor stroke-width=8 aria-hidden=true>${document.querySelector('header .logo')?.innerHTML||''}</svg><div class=roomBody aria-live=polite></div>`
 const photo=d.querySelector('.roomPhoto'),body=d.querySelector('.roomBody')
 let frame=0,turn=0
 const clear=()=>{
  cancelAnimationFrame(frame)
  // Phones allow only a few of these at once, so hand each one back.
  for(const c of photo.querySelectorAll('canvas')){c.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();c.remove()}
 }
 const words=text=>{body.innerHTML=text}
 const light=async(list,head=0)=>{
  const mine=++turn
  photo.classList.remove('lit')
  let image=null
  try{
   const [found]=await Promise.all([roomPhoto(list),new Promise(r=>setTimeout(r,still||!photo.firstChild?0:380))])
   image=found
   if(mine!==turn||!d.isConnected)return
   clear()
   const canvas=document.createElement('canvas');photo.append(canvas)
   // Stand the bottle just above the words, however many there are.
   const h=photo.clientHeight,top=((body.querySelector('.turn:last-of-type')||body).firstElementChild?.getBoundingClientRect().top??h)-photo.getBoundingClientRect().top
   const ground=Math.max(.30,Math.min(.62,(top-46)/h))
   const draw=film(canvas,image,{ground,most:Math.min(list.length>2?.3:.47,ground-.115),across:list.length>2?.94:list.length>1?.8:.62,spread:list.length>2?1.9:1}),start=performance.now()-head*1000
   canvas.film=draw;photo.classList.add('lit')
   // Stops once the light has settled, so a page left open costs nothing.
   const step=now=>{const t=(now-start)/1000;draw(t);if(t<9&&d.isConnected&&mine===turn)frame=requestAnimationFrame(step)}
   still?draw(30):step(start)
  }catch{issue('Premium photo')} // The words still show on black.
  finally{image?.close?.()}
 }
 d.onclose=()=>{turn++;clear();d.remove()}
 d.addEventListener('click',e=>{if(e.target.closest('[data-close]'))d.close()})
 const edge=from?.getBoundingClientRect()
 words(html);document.body.append(d);d.showModal();d.focus({preventScroll:true});light(ids,edge?2.2:0)
 if(edge&&!still&&d.animate){
  const box=d.getBoundingClientRect(),inset=[edge.top-box.top,box.right-edge.right,box.bottom-edge.bottom,edge.left-box.left].map(v=>Math.max(0,v)+'px').join(' ')
  d.classList.add('opening')
  d.animate([{clipPath:`inset(${inset} round 26px)`},{clipPath:'inset(0px round 0px)'}],{duration:620,easing:'cubic-bezier(.32,.72,0,1)'}).finished.catch(()=>{}).then(()=>d.classList.remove('opening'))
 }
 return Object.assign(d,{words,light})
}
const roomClose=()=>`<button type=button class=roomClose data-close aria-label=Close>${icon('close',21)}</button>`
// One cut-out bottle, or several standing on the same line.
async function roomPhoto(ids){
 if(ids.length>2){
  // Their own row is used on Home and in the room, so it is only cut out once.
  const key=ids.join()
  if(rowPhoto.key!==key)Object.assign(rowPhoto,{key,image:bottleRow(ids)})
  return rowPhoto.image
 }
 return bottleRow(ids)
}
const rowPhoto={key:'',image:null}
async function bottleRow(ids){
 const shots=(await Promise.all(ids.map(id=>map[id]?filmPhoto(id):null))).filter(Boolean)
 if(shots.length<2)return shots[0]||null
 const many=shots.length>2,tall=many?400:640,cut=shots.map(shot=>{
  const c=document.createElement('canvas');c.width=shot.width;c.height=shot.height
  const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(shot,0,0);shot.close?.()
  const {data}=g.getImageData(0,0,c.width,c.height);let x0=c.width,x1=0,y0=c.height,y1=0
  for(let i=3;i<data.length;i+=4)if(data[i]>128){const n=(i-3)/4,x=n%c.width,y=(n-x)/c.width;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  return {c,x0,y0,w:Math.max(1,x1-x0+1),h:Math.max(1,y1-y0+1)}
 })
 // A wide bottle is shorter than a narrow one, the way it would be on a real shelf.
 // In a row, the middle one stands tallest.
 const middle=(cut.length-1)/2
 const sized=cut.map((p,i)=>{const h=tall*Math.min(1,.62/(p.w/p.h)**.5)*(many?1-.09*Math.abs(i-middle):1);return {...p,dh:h,dw:h*p.w/p.h}}),gap=tall*(many?.07:.14)
 const out=document.createElement('canvas');out.width=Math.round(sized.reduce((n,p)=>n+p.dw+gap,-gap));out.height=tall
 const g=out.getContext('2d');g.imageSmoothingQuality='high';let x=0
 for(const p of sized){g.drawImage(p.c,p.x0,p.y0,p.w,p.h,x,tall-p.dh,p.dw,p.dh);x+=p.dw+gap}
 return out
}
// Up to five of their bottles, the best loved in the middle.
function shelfRow(){
 const seen=new Set(),worn=new Map(ranking(state.wears.map(w=>w.id))),love=id=>(state['rating'+id]||3)*3+Math.min(6,worn.get(id)||0)
 const best=state.Shelf.filter(id=>map[id]&&!state.custom.some(r=>r[8]===id)&&!seen.has(photoOf(id))&&seen.add(photoOf(id))).sort((a,b)=>love(b)-love(a)).slice(0,5)
 return best.length<3?best.slice(0,1):[best[3],best[1],best[0],best[2],best[4]].filter(Boolean)
}
// KOLONE's own O. It marks every way into Premium, in place of a different icon each time.
const premiumMark=(size=22)=>`<svg class=premiumMark width=${size} height=${Math.round(size*1.26)} viewBox="168 -1 49 62" fill=none stroke=currentColor stroke-width=7 aria-hidden=true><rect x=173 y=21 width=39 height=35 rx=11 /><path fill=currentColor stroke=none d="M180 0H205L201 10H184Z"/></svg>`
// The bottle they wear most, then anything they own, then one from today's picks.
function favoriteBottle(){
 const worn=ranking(state.wears.map(w=>w.id)).map(x=>x[0])
 return [...worn,...state.Shelf,...dailySet,...featured].find(id=>map[id]&&!state.custom.some(r=>r[8]===id))
}

// ---------- The offer ----------
// Why they are here changes the first lines. Nothing else on the page changes.
const premiumPromise='It knows every bottle you own. Ask it what to wear, what to buy and what you’ve forgotten.'
const toolWords={ask:'questions',scan:'scans',buy:'verdicts',layer:'pairings'}
function memberLimit(tool){
 premiumRoom('Monthly limit',`<h2 class=long>That’s every one of this month’s ${toolWords[tool]}.</h2><p class=roomLine>You have ${premiumLimits[tool].member} a month. They return on ${nextMonthDay()}, and everything else is still open.</p><div class="roomFoot one"><button type=button data-close>Close</button></div>`,[favoriteBottle()])
}
const premiumReasons={
 ask:()=>['That’s your three for the month.','They return on '+nextMonthDay()+'.'],
 buy:()=>['You’ve used this month’s verdict.','It returns on '+nextMonthDay()+'.'],
 layer:()=>['You’ve used this month’s pairings.','They return on '+nextMonthDay()+'.'],
 scan:()=>['You’ve used this month’s scans.','They return on '+nextMonthDay()+'.'],
 letter:()=>['Your month, in writing.','A new letter on the first of every month, about what you wore and what you missed.'],
 ended:()=>['Welcome back.',premiumPromise],
 trial:m=>[daysLeft(m)?`Yours until ${longDay(m.ends)}.`:'Yours until tonight.','Stay, and your advisor keeps everything it has learned. Nothing is charged before then.']
}
function openPremium(reason=''){
 const m=membership()
 if(['member','canceled','pastdue'].includes(m.status))return managePremium()
 const [title,line]=premiumReasons[m.status==='trial'?'trial':m.status==='ended'&&!reason?'ended':reason]?.(m)||['Your private fragrance advisor.',premiumPromise]
 let plan='year'
 const terms=()=>{const p=premiumPlans[plan];return `${m.status==='trial'?`Starts ${daysLeft(m)?longDay(m.ends):'tomorrow'}, then `:''}${p.price} each ${p.each} until you cancel.${plan==='year'?' That’s $2.50 a month.':''}`}
 const d=premiumRoom('KOLONE Premium',`<h2>${title}</h2><p class=roomLine>${line}</p>
 <div class=planPick role=radiogroup aria-label=Plan>${Object.entries(premiumPlans).map(([k,p])=>`<button type=button role=radio data-plan=${k} aria-checked=${k===plan} tabindex=${k===plan?0:-1}><i aria-hidden=true></i><span>${p.name}</span><strong>${p.price}</strong></button>`).join('')}</div>
 <button type=button class=roomMain data-buy>${m.status==='trial'?'Keep Premium':m.status==='ended'?'Rejoin Premium':'Join Premium'}</button>
 <div class=roomFoot><p data-terms>${terms()}</p><button type=button data-close>Not now</button></div>`,[favoriteBottle()])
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
  buy.disabled=true;buy.textContent='One moment'
  try{await startCheckout(plan)}catch{buy.disabled=false;buy.textContent='Try again';issue('Checkout')}
 }
}
function welcomePremium(){
 const sound=openSound() // The same ding as a new bottle. It follows the Sound setting.
 const d=premiumRoom('Welcome to Premium',`<h2>${state.name?'Welcome, '+esc(state.name.trim().split(/\s+/)[0]):'Welcome'}.</h2><p class=roomLine>${state.Shelf.length?'Your advisor already knows your shelf.':'Add a few bottles and your advisor can begin.'}</p>
 <button type=button class=roomMain data-first>${state.Shelf.length?'Ask your first question':'Add your bottles'}</button><div class="roomFoot one"><button type=button data-close>Done</button></div>`,[favoriteBottle()])
 sound?.play();d.addEventListener('close',()=>sound?.stop())
 d.querySelector('[data-first]').onclick=()=>{d.close();state.Shelf.length?openAsk():go('Add')}
 if(page==='Settings'||page==='Home'||page==='Profile')render()
}

// ---------- Managing it ----------
// A real card has a name on it, so this one does too.
function memberCard(m,name=state.name,line=''){
 const since=m?.started?new Date(m.started+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'}):''
 return `<div class=memberCard><svg viewBox="0 0 344 62" fill=none stroke=currentColor stroke-width=8 aria-hidden=true>${document.querySelector('header .logo')?.innerHTML||''}</svg><div><strong data-to>${esc(name||'Premium')}</strong><span data-note>${esc(line||(since?'Member since '+since:'KOLONE Premium'))}</span></div></div>`
}
function premiumLine(m=membership()){
 const plan=premiumPlans[m.plan],when=m.ends?longDay(m.ends):''
 return {
  free:'Your private fragrance advisor',
  trial:daysLeft(m)?`Free for ${daysLeft(m)} more ${daysLeft(m)===1?'day':'days'}`:'Free until tonight',
  member:m.next?`${premiumPlans[m.next].name} from ${when}`:`${plan.name} · ${m.starts?'Starts':'Renews'} ${when}`,
  canceled:`On until ${when}`,
  pastdue:'Your card didn’t go through',
  ended:'Everything you saved is still here'
 }[m.status]||''
}
// One room for everything about the plan. Each step swaps the words in place, so
// nothing stacks up and Back always returns to the card.
function accountRoom(label){
 const d=premiumRoom(label,'',[])
 d.classList.add('account');d.insertAdjacentHTML('beforeend',roomClose());d.addEventListener('close',refreshPremium)
 return d
}
const roomBack='<div class="roomFoot one"><button type=button data-back>Back</button></div>'
function managePremium(d=accountRoom('Premium')){
 const m=membership(),plan=premiumPlans[m.plan],other=m.plan==='year'?'month':'year',when=longDay(m.ends)
 const [title,line]=m.status==='pastdue'?['Your card didn’t go through.',`Premium stays on until ${when} while you fix it.`]:
  m.status==='canceled'?[`Yours until ${when}.`,'It won’t renew, and you won’t be charged again.']:
  m.next?[`${premiumPlans[m.next].name} from ${when}.`,`Until then you’re on ${plan.name.toLowerCase()}.`]:
  [`${m.starts?'Starts':'Renews'} ${when}.`,`${plan.name}, ${plan.price}.`]
 const row=(k,text,attr)=>`<button type=button class=premiumRow ${attr}>${icon(k,22)}<span>${text}</span>${icon('right',17)}</button>`
 d.words(`${memberCard(m)}<h2 class=long>${esc(title)}</h2><p class=roomLine>${esc(line)}</p>
 ${m.status==='canceled'?'<button type=button class=roomMain data-resume>Keep Premium</button>':m.status==='pastdue'?'<button type=button class=roomMain data-billing>Update card</button>':''}
 <div class=roomRows>${m.status==='member'?m.next?row('Plan','Stay on '+plan.name.toLowerCase(),'data-stay'):row('Plan','Switch to '+premiumPlans[other].name.toLowerCase(),'data-switch'):''}${m.status==='pastdue'?'':row('Card','Card and receipts','data-billing')}${row('Gift','Give a year','data-gift')}</div>
 ${m.status==='canceled'?'':'<div class="roomFoot one"><button type=button data-cancel>Cancel Premium</button></div>'}`)
 d.scrollTop=0
 d.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  if('back' in b.dataset)return managePremium(d)
  if('billing' in b.dataset)return billing(d,'Card and receipts')
  if('gift' in b.dataset)return openGift(d)
  if('cancel' in b.dataset)return cancelPremium(d)
  if('switch' in b.dataset)return switchPlan(d,other)
  if('stay' in b.dataset){setMembership({next:''});return managePremium(d)}
  if('resume' in b.dataset){setMembership({status:'member'});return managePremium(d)}
 }
}
async function billing(d,what){
 let opened=false
 try{opened=await openBilling()}catch{issue('Billing')}
 if(!opened&&d.isConnected){d.words(`${memberCard(membership())}<h2 class=long>${what} will open here.</h2><p class=roomLine>Payments aren’t connected yet, so nothing has been charged.</p>${roomBack}`);d.scrollTop=0}
}
function switchPlan(d,to){
 const p=premiumPlans[to],m=membership()
 d.words(`${memberCard(m)}<h2>${p.price} a ${p.each}.</h2><p class=roomLine>Starts ${longDay(m.ends)}, when your current ${premiumPlans[m.plan].each} runs out.${to==='year'?' That’s $2.50 a month.':''}</p><button type=button class=roomMain data-yes>Switch to ${p.name.toLowerCase()}</button>${roomBack}`)
 d.scrollTop=0
 // The current plan is already paid for, so the new one waits its turn.
 d.querySelector('[data-yes]').onclick=e=>{e.stopPropagation();setMembership({next:to});managePremium(d)}
}
// Two taps, and nothing in the way. It says plainly what they keep.
function cancelPremium(d){
 const m=membership(),left=m.status!=='pastdue'
 d.words(`${memberCard(m)}<h2>Cancel Premium?</h2><p class=roomLine>${left?`It stays on until ${longDay(m.ends)}. `:''}Your shelf, diary, letters and memories are yours either way.</p><button type=button class=roomMain data-leave>Cancel Premium</button><div class="roomFoot one"><button type=button data-back>Keep Premium</button></div>`)
 d.scrollTop=0
 const leave=d.querySelector('[data-leave]')
 leave.onclick=async e=>{
  e.stopPropagation();leave.disabled=true
  // A failed card has nothing left to run out, so it ends now.
  try{left?await endRenewal():setMembership({status:'ended',ends:dayBefore(localDay()),next:''})}catch{leave.disabled=false;leave.textContent='Try again';return issue('Cancel')}
  if(!d.isConnected)return
  d.words(`${memberCard(membership())}<h2>It’s canceled.</h2><p class=roomLine>${left?`Premium is still yours until ${longDay(m.ends)}.`:'You’re on the free plan now. Everything you saved is still here.'}</p><button type=button class=roomMain data-close>Done</button>`);d.scrollTop=0
 }
}
const refreshPremium=()=>{if(!detail&&['Settings','Home','Profile'].includes(page))render()}

// ---------- A year as a gift ----------
function openGift(d=accountRoom('Give a year')){
 d.words(`${memberCard(null,'For someone special','A year of KOLONE Premium')}
 <form class=giftForm><label>Their name<input name=to maxlength=40 autocomplete=off autocapitalize=words enterkeyhint=next placeholder="Name"></label><label>Your note<input name=note maxlength=90 autocomplete=off enterkeyhint=done placeholder="Optional"></label>
 <button class=roomMain data-give>Give a year for ${premiumPlans.year.price}</button></form>${['member','canceled','pastdue'].includes(membership().status)?roomBack:''}`)
 d.scrollTop=0
 const form=d.querySelector('form'),set=(k,v)=>{d.querySelector(k).textContent=v}
 form.to.oninput=()=>set('[data-to]',form.to.value.trim()?'For '+form.to.value.trim():'For someone special')
 form.note.oninput=()=>set('[data-note]',form.note.value.trim()||'A year of KOLONE Premium')
 form.onsubmit=e=>{e.preventDefault();document.activeElement?.blur?.();billing(d,'Gifts')}
}

// ---------- Where it shows ----------
// Settings, right under Account. The owner also gets a switch that previews each status.
function premiumPanel(){
 if(!premiumVisible())return ''
 const m=membership(),names={free:'Free',trial:'Trial',ending:'Trial, 3 days left',member:'Member',canceled:'Canceled',pastdue:'Card failed',ended:'Ended'}
 const now=m.status==='trial'&&daysLeft(m)<=3?'ending':m.status
 return `<section class=analysis><h2>Premium</h2><button type=button class=premiumRow onclick="openPremium('${m.status==='ended'?'ended':''}')">${premiumMark(20)}<span>KOLONE Premium<small>${esc(premiumLine(m))}</small></span>${icon('right',18)}</button>
 <button type=button class=premiumRow onclick="testAdvisor(this)">${premiumMark(20)}<span>Test the AI<small role=status>${globalThis.koloneSession?.ai?'Connected. Tap to ask it something':'No key yet. KOLONE’s own rules are answering'}</small></span>${icon('right',18)}</button>
 <label class=premiumPreview>Preview as<select onchange="previewPremium(this.value)">${Object.entries(names).map(([k,n])=>`<option value=${k} ${k===now?'selected':''}>${n}</option>`).join('')}</select></label></section>`
}
// One made-up question, so the owner can see from a phone whether the key works.
const aiTrouble={off:'No key yet. Add NVIDIA_API_KEY in Vercel, then redeploy',key:'NVIDIA didn’t accept the key',credit:'This key has no credit left',model:'NVIDIA retired this model',busy:'Too many questions. Wait a minute',slow:'Too slow this time. KOLONE’s own rules would answer',blocked:'It answered, but broke a rule, so nobody would see it',down:'Couldn’t reach the AI'}
async function testAdvisor(row){
 const say=text=>{const s=row.querySelector('small');if(s)s.textContent=text}
 row.disabled=true;say('Asking')
 const {answer,reason,model,ms}=await askServer('ask',{plan:'dinner tonight',now:{day:'Friday',time:'evening',weather:'cool'},bottles:[
  {id:'b1',name:'Aventus',brand:'Creed',leans:['fruity','sweet','leather'],stars:5,lastWorn:'5 weeks ago',suits:['evening']},
  {id:'b2',name:'Acqua di Gio',brand:'Giorgio Armani',leans:['citrus','aromatic','marine'],stars:4,lastWorn:'9 days ago',suits:['warm weather']}]})
 row.disabled=false
 say(answer?`Working. ${model.split('/').pop()} took ${(ms/1000).toFixed(1)} seconds`:aiTrouble[reason]||aiTrouble.down)
}
function previewPremium(status){
 const ends={trial:dayAhead(trialDays),ending:dayAhead(3),member:dayAhead(365),canceled:dayAhead(24),pastdue:dayAhead(7),ended:dayBefore(localDay())}[status]||''
 setMembership({...premiumDefault,status:status==='ending'?'trial':status,ends,started:localDay()})
 for(const k of ['premiumUse','premiumSeen'])local.put(k,'')
 render()
}
// One line at the top of Home, and only when the plan is about to change. Closing it keeps it closed.
function premiumPrompt(){
 if(!premiumVisible())return ''
 const m=membership(),asked=monthlyUse().ask?.length||0
 const [title,line]=m.status==='pastdue'?['Your card didn’t go through','Premium stays on while you fix it']:
  m.status==='trial'&&daysLeft(m)<=3?['Premium ends '+(daysLeft(m)?longDay(m.ends):'tonight'),asked>1?`You asked ${asked} times this month`:'Keep your fragrance advisor']:
  m.status==='ended'?['You’re on the free plan now','Everything you saved is still here']:[]
 const seen=m.status+m.ends
 if(!title||local.get('premiumSeen')===seen)return ''
 return `<div class=premiumNote><button type=button onclick="openPremium('${m.status==='ended'?'ended':''}')">${premiumMark(17)}<span><strong>${title}</strong><small>${line}</small></span></button><button type=button class=noteClose aria-label=Dismiss onclick="local.put('premiumSeen','${seen}');this.parentElement.remove()">${icon('close',16)}</button></div>`
}
