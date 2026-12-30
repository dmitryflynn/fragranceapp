// The controls that stay on screen: the tab bar, the plus menu and the pinned header.
// Scrolling down folds the tabs into one button and makes room for Ask KOLONE beside it.
// Scrolling up, or a tap on that button, unfolds them. Plain elements, built once and then
// only updated, so a tap never waits on a rebuild. Styles are at the end of calm.css.
const dockTabs=['Home','Discover','Shelf','Profile']
let dockTab='Home',dockBar,dockButtons,dockAsk
const still=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
const canAsk=()=>premiumVisible()&&state.Shelf.length>0
const findScent=()=>{go('Discover');document.querySelector('.finder input')?.focus()}
const tuck=on=>document.querySelector('nav')?.classList.toggle('tucked',on)
window.dock=(current,icon,go,openAdd)=>{
 // Adding is an action, so the tab people came from stays selected.
 if(current!=='Add'&&current!=='Custom')dockTab=current==='Wishlist'?'Shelf':current
 if(!dockBar){
  const row=document.createElement('div');row.className='dockRow'
  row.innerHTML=`<div class="dockTabs glass" role=tablist aria-label="Main navigation"><i class=dockThumb aria-hidden=true></i>${dockTabs.map(name=>`<button type=button role=tab aria-label=${name}><span>${icon(name,22)}</span><span>${name}</span></button>`).join('')}</div>
  <button type=button class="dockAsk glass" tabindex=-1 aria-hidden=true></button>
  <button type=button class="dockAdd glass" aria-label=Add aria-haspopup=dialog aria-expanded=false>${icon('Add',26)}</button>`
  dockBar=row.querySelector('.dockTabs');dockButtons=[...dockBar.querySelectorAll('button')];dockAsk=row.querySelector('.dockAsk')
  followTabs(go)
  // Left and right arrows move between tabs.
  dockBar.onkeydown=e=>{
   const from=dockButtons.indexOf(e.target.closest('button')),step=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?3:0
   if(!step||from<0)return
   e.preventDefault()
   const next=(from+step)%4
   dockButtons[next].focus();go(dockTabs[next])
  }
  dockBar.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))tuck(false)})
  dockAsk.onclick=()=>{closeQuick();canAsk()?openAsk():findScent()}
  row.querySelector('.dockAdd').onclick=()=>document.querySelector('.quickLayer:not(.leaving)')?closeQuick():openQuick(openAdd)
  document.querySelector('nav').replaceChildren(row)
  watchPage()
 }
 closeQuick()
 dockAsk.innerHTML=canAsk()?`${premiumMark(15)}<span>Ask KOLONE</span>`:`${icon('search',19)}<span>Find a scent</span>`
 pointThumb(dockTabs.indexOf(dockTab))
 dockButtons.forEach((button,i)=>{
  const on=dockTabs[i]===dockTab
  button.classList.toggle('on',on);button.setAttribute('aria-selected',String(on))
 })
}
const pointThumb=i=>dockBar.style.setProperty('--at',Math.max(0,i))
// A tap picks a tab. A finger that slides along the bar carries the highlight with it, and
// the tab it lifts from opens.
function followTabs(go){
 let from=-1,at=-1,slid=0
 const under=x=>{const r=dockBar.getBoundingClientRect();return Math.min(3,Math.max(0,Math.floor((x-r.left)/r.width*4)))}
 const lit=i=>dockButtons.forEach((b,k)=>b.classList.toggle('on',k===i))
 const drop=()=>{dockBar.classList.remove('held');from=-1}
 dockBar.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||document.querySelector('nav').classList.contains('tucked'))return
  from=at=under(e.clientX);dockBar.classList.add('held')
 })
 addEventListener('pointermove',e=>{
  if(from<0||!e.isPrimary)return
  const next=under(e.clientX)
  if(next!==at){at=next;pointThumb(at);lit(at)}
 },{passive:true})
 addEventListener('pointerup',e=>{
  if(from<0||!e.isPrimary)return
  const moved=at!==from,to=dockTabs[at];drop()
  if(moved){slid=e.timeStamp;closeQuick();go(to)}
 })
 addEventListener('pointercancel',()=>{if(from<0)return;drop();const i=dockTabs.indexOf(dockTab);pointThumb(i);lit(i)})
 dockBar.addEventListener('click',e=>{
  const name=dockTabs[dockButtons.indexOf(e.target.closest('button'))],nav=document.querySelector('nav')
  if(e.timeStamp-slid<400)return
  // Folded, all of it is one button, its rim too.
  if(nav.classList.contains('tucked')){closeQuick();return tuck(false)}
  if(!name)return
  closeQuick()
  // The tab someone is already on takes them back to the top first.
  if(name===page&&!detail&&scrollY>40)return scrollTo({top:0,behavior:still()?'auto':'smooth'})
  go(name)
 })
}

// ---------- The plus menu ----------
// It grows out of the plus. The bottles someone is most likely wearing come first, so
// logging a wear is still two taps from anywhere.
const quickIcons={
 bottle:'M9.5 2.8H14.5V6.2H9.5ZM11 6.2V9M13 6.2V9M7.5 9H16.5A2.2 2.2 0 0 1 18.7 11.2V18.8A2.2 2.2 0 0 1 16.5 21H7.5A2.2 2.2 0 0 1 5.3 18.8V11.2A2.2 2.2 0 0 1 7.5 9M9.3 13H14.7V17H9.3Z',
 scan:'M4 8V6A2 2 0 0 1 6 4H8M16 4H18A2 2 0 0 1 20 6V8M20 16V18A2 2 0 0 1 18 20H16M8 20H6A2 2 0 0 1 4 18V16M12 8.5A3.5 3.5 0 1 0 12 15.5A3.5 3.5 0 1 0 12 8.5',
 plan:'M5 5.5H19A1.5 1.5 0 0 1 20.5 7V19A1.5 1.5 0 0 1 19 20.5H5A1.5 1.5 0 0 1 3.5 19V7A1.5 1.5 0 0 1 5 5.5M3.5 10H20.5M8 3V6.5M16 3V6.5',
 map:'M12 21C8 17.200 5.500 13.800 5.500 10A6.500 6.500 0 0 1 18.500 10C18.500 13.800 16 17.200 12 21ZM12 7.500A2.500 2.500 0 1 0 12 12.500A2.500 2.500 0 1 0 12 7.500',
 sky:'M7 18.5A4.2 4.2 0 0 1 6.6 10.1A5.6 5.6 0 0 1 17.4 9.6A4.5 4.5 0 0 1 17 18.5Z'}
const quickIcon=k=>`<svg width=25 height=25 viewBox="0 0 24 24" fill=none stroke=currentColor stroke-width=1.7 stroke-linecap=round stroke-linejoin=round aria-hidden=true><path d="${quickIcons[k]}"/></svg>`
function openQuick(openAdd){
 const ids=likelyWears().slice(0,4),nav=document.querySelector('nav')
 // Nothing to wear yet, so go straight to adding the first one.
 if(!ids.length)return go('Add')
 if(document.querySelector('dialog[open]'))return
 const worn=id=>state.wears.some(w=>w.id===id&&w.day===localDay())
 // These two change What to Wear, so Home comes up behind them.
 const atHome=open=>()=>{if(page!=='Home'||detail)go('Home');open()}
 const acts=[['Log a wear',quickIcon('bottle'),openAdd],['Add a scent',icon('Add',25),()=>go('Add')],
  ...premiumVisible()?[['Scan bottles',quickIcon('scan'),openScan]]:[],['Scent map',quickIcon('map'),()=>openScentMap()],
  ['Occasion',quickIcon('plan'),atHome(openOccasion)],['Weather',quickIcon('sky'),atHome(openWeather)]]
 const box=document.createElement('section')
 box.className='quickLayer'
 box.innerHTML=`<div class=quickDim></div><div class="quick glass" role=dialog aria-label="Quick actions" tabindex=-1>
 <h2>Wearing today</h2><div class="quickWear logGrid">${ids.map(id=>`<button type=button data-id="${id}" aria-pressed="${worn(id)}" aria-label="${esc(map[id][0]+' by '+map[id][1])}"><div class=tileImage>${bottleImage(id,map[id])}</div><span>${esc(map[id][0])}</span></button>`).join('')}</div>
 <div class="quickActs of${acts.length}">${acts.map(([name,mark],i)=>`<button type=button data-act=${i} style="--n:${i+3}"><i>${mark}</i><span>${name}</span></button>`).join('')}</div></div>`
 const panel=box.querySelector('.quick')
 box.querySelector('.quickDim').onclick=()=>closeQuick()
 panel.onclick=e=>{
  const button=e.target.closest('button')
  if(!button)return
  const act=acts[button.dataset.act],id=button.dataset.id
  closeQuick()
  act?act[2]():logWear(id)
 }
 // Ask KOLONE is in the folded bar, so it is there whenever this menu is.
 nav.prepend(box);placeCuts();nav.classList.add('open');box.unfold=!nav.classList.contains('tucked');tuck(true)
 const add=nav.querySelector('.dockAdd')
 add.setAttribute('aria-expanded','true');add.setAttribute('aria-label','Close')
 for(const el of [main,document.querySelector('body>header')])el.inert=true
 panel.focus({preventScroll:true})
}
function closeQuick(){
 const nav=document.querySelector('nav'),box=nav?.querySelector('.quickLayer:not(.leaving)')
 if(!box)return
 const back=box.contains(document.activeElement)&&nav.querySelector('.dockAdd')
 nav.classList.remove('open');box.classList.add('leaving');box.inert=true
 if(box.unfold)tuck(false)
 const add=nav.querySelector('.dockAdd')
 add.setAttribute('aria-expanded','false');add.setAttribute('aria-label','Add')
 for(const el of [main,document.querySelector('body>header')])el.inert=false
 if(back)back.focus({preventScroll:true})
 setTimeout(()=>box.remove(),still()?0:220)
}
addEventListener('keydown',e=>{if(e.key==='Escape')closeQuick()})

// ---------- The header and the scroll ----------
// The header stays. What scrolls under it blurs, and once a page's own title has passed
// beneath, the title takes the logo's place.
function watchPage(){
 const header=document.querySelector('body>header')
 const title=document.createElement('button')
 title.type='button';title.className='barTitle';title.tabIndex=-1;title.setAttribute('aria-hidden','true')
 title.onclick=()=>scrollTo({top:0,behavior:still()?'auto':'smooth'})
 header.append(title)
 let last=0,run=0
 addEventListener('scroll',()=>{
  // A page over the app, or the phone moving things for its keyboard, isn't a scroll.
  if(document.querySelector('dialog[open]')){if(scrollY>10)header.classList.add('scrolled');return}
  const y=Math.max(0,scrollY),step=y-last;last=y
  header.classList.toggle('scrolled',y>10)
  run=Math.sign(step)===Math.sign(run)?run+step:step
  if(y<60)tuck(false)
  else if(run>28&&!document.querySelector('.quickLayer:not(.leaving)'))tuck(true)
  else if(run<-90)tuck(false)
 },{passive:true})
 // The page can move while something is open over it, so look again once that closes.
 document.addEventListener('close',()=>{last=Math.max(0,scrollY);header.classList.toggle('scrolled',last>10)},true)
 const seen=new IntersectionObserver(all=>{
  const e=all.at(-1)
  header.classList.toggle('titled',!e.isIntersecting&&e.boundingClientRect.bottom<innerHeight/2)
 },{rootMargin:`-${Math.round(header.offsetHeight-14)}px 0px 0px`})
 const look=()=>{
  const h=page!=='Home'||detail?main.querySelector('h1'):null
  seen.disconnect()
  if(h){title.textContent=h.textContent.trim();seen.observe(h)}else header.classList.remove('titled')
 }
 new MutationObserver(look).observe(main,{childList:true})
 look()
}

// ---------- Switches ----------
// The white part of a switch slides to the choice someone taps, also when the tap draws the
// whole page again.
document.addEventListener('click',e=>{
 const group=e.target.closest?.('.profileTabs'),was=group?.querySelector('[aria-pressed=true]')
 if(!was||still())return
 const from=was.getBoundingClientRect(),name=group.getAttribute('aria-label')
 requestAnimationFrame(()=>{
  const now=[...document.querySelectorAll('.profileTabs')].find(g=>g.getAttribute('aria-label')===name)?.querySelector('[aria-pressed=true]')
  if(!now?.animate)return
  const to=now.getBoundingClientRect()
  if(Math.abs(to.left-from.left)<2)return
  now.animate([{transform:`translateX(${from.left-to.left}px)`,width:from.width+'px'},{transform:'none',width:to.width+'px'}],{duration:420,easing:'cubic-bezier(.3,1.28,.4,1)',pseudoElement:'::before'})
 })
},true)
