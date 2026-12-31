// KOLONE opens things in two ways, and neither is a floating card with an X.
//
//  page  Something worth visiting, like a month, the Friday drop or a comparison. It
//        slides in over the whole screen on the app's own background, with a back arrow.
//  tray  A quick choice, like the weather or what you're wearing. It rises from the
//        bottom edge and is swiped down or tapped away. The Close button is still there
//        for screen readers and keyboards, and shows itself when it is focused.
//
// Always open a <dialog> with present(). quality.mjs fails if a screen calls
// showModal() itself, apart from the full-screen film rooms in moment.js and premium.js.
const calmMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
const surfaceClose='.row>[aria-label^="Close"],.row>[aria-label="Cancel"],.row>.close,.row>[data-close],.lensHead>[aria-label="Close"],.viewerInfo>[aria-label^="Close"]'
// Whether anything is open over the app, so what's behind it can't scroll, and whether that
// is a full page, for the rule in calm.css that hides what's behind it. These are classes
// because a :has() on body made the phone look at the whole shelf again for every photo.
const markPaged=()=>{const {classList}=document.documentElement;classList.toggle('covered',!!document.querySelector('dialog[open]'));classList.toggle('paged',!!document.querySelector('dialog.page[open]'))}
document.addEventListener('close',markPaged,true)
// Some screens take their dialog away without closing it first.
if(globalThis.MutationObserver&&document.body)new MutationObserver(markPaged).observe(document.body,{childList:true})
function present(d,kind='tray'){
 if(!d||d.open)return d
 if(!d.dataset.surface){
  d.dataset.surface=kind;d.classList.add('surface',kind)
  const button=d.querySelector(surfaceClose)
  if(button){
   button.removeAttribute('onclick');button.onclick=()=>dismiss(d)
   if(kind==='page'){
    // The same arrow, in the same corner, as every other page.
    button.className='circle surfaceBack';button.innerHTML=icon('back');button.setAttribute('aria-label','Back')
    d.prepend(button)
   }else button.classList.add('trayClose')
  }
  // Leaving without saving means the next opening starts from what is saved. A reset is
  // silent, so each box redraws what stands beside it, like how full the bottle is.
  d.addEventListener('close',()=>{for(const form of d.querySelectorAll('form')){form.reset();delete form.dataset.edited;for(const box of form.elements)if(['range','number'].includes(box.type))box.oninput?.()}})
  d.addEventListener('cancel',e=>{if(e.target===d){e.preventDefault();dismiss(d)}})
  if(kind==='tray')d.addEventListener('click',e=>{if(e.target===d&&e.clientY<d.getBoundingClientRect().top)dismiss(d)})
  followFinger(d,kind==='tray')
  d.tabIndex=-1
 }
 d.style.translate='';d.classList.remove('leaving')
 // Opening makes the phone redo the page behind and draw the tray, which takes a few frames.
 // The slide waits for that, so it never starts with a jump.
 if(kind==='tray'&&!calmMotion()){
  d.classList.add('settling')
  const go=()=>{clearTimeout(late);d.classList.remove('settling')},late=setTimeout(go,400)
  requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(go)))
 }
 d.showModal();d.scrollTop=0;markPaged()
 // Focus lands on the page itself, so no button opens with an outline around it.
 d.focus({preventScroll:true})
 return d
}
// Leaves the way it came. Code that needs the screen gone at once calls close() instead.
function dismiss(d){
 if(!d.open||d.classList.contains('leaving'))return
 if(calmMotion()||!d.animate)return d.close()
 d.classList.add('leaving')
 const from=d.style.translate||'0px 0px',to=d.dataset.surface==='tray'?'0px 100%':'100% 0px'
 // A timer as well, because a phone that sleeps mid-way never finishes the animation.
 const done=()=>{clearTimeout(late);if(d.open)d.close();d.style.translate='';d.classList.remove('leaving')},late=setTimeout(done,500)
 d.animate([{translate:from},{translate:to}],{duration:260,easing:'cubic-bezier(.4,0,.7,.4)',fill:'forwards'}).finished.then(a=>{done();a.cancel()}).catch(()=>{})
}
// A tray follows a finger down. A page follows one in from the left edge, like the phone's own back swipe.
function followFinger(d,tray){
 let start=null,live=false,moved=0
 d.addEventListener('touchstart',e=>{
  start=null;live=false;moved=0
  const t=e.touches[0]
  if(e.touches.length>1||d.classList.contains('leaving')||e.target.closest('textarea,input,select')||!tray&&t.clientX>32)return
  // Inside a list that is scrolled down, the finger scrolls the list.
  for(let el=e.target;tray&&el&&el!==d.parentNode;el=el.parentElement)if(el.scrollTop>0)return
  start={x:t.clientX,y:t.clientY,at:e.timeStamp}
 },{passive:true})
 d.addEventListener('touchmove',e=>{
  if(!start)return
  const x=e.touches[0].clientX-start.x,y=e.touches[0].clientY-start.y,along=tray?y:x,across=tray?x:y
  if(!live){
   if(Math.hypot(x,y)<7)return
   if(along<=0||Math.abs(across)>along){start=null;return}
   live=true
  }
  if(e.cancelable)e.preventDefault()
  moved=Math.max(0,along);d.style.translate=tray?`0px ${moved}px`:moved+'px 0px'
 },{passive:false})
 const end=e=>{
  if(!start||!live){start=null;return}
  const quick=moved>30&&moved/Math.max(1,e.timeStamp-start.at)>.5
  start=null;live=false
  if(e.type==='touchend'&&(moved>110||quick))return dismiss(d)
  const back=d.style.translate;d.style.translate=''
  if(!calmMotion())d.animate?.([{translate:back},{translate:'0px 0px'}],{duration:220,easing:'cubic-bezier(.2,.8,.2,1)'})
 }
 d.addEventListener('touchend',end);d.addEventListener('touchcancel',end)
}
// The second tap of a quick double tap can land on something that has just appeared under the
// finger, and close it or press it. It only counts when it lands on the same thing again.
let lastTap=null
document.addEventListener('click',e=>{
 if(!e.isTrusted||!e.detail)return
 const el=e.target.closest('button,a,summary,label')||e.target,name=[el.tagName,el.getAttribute('onclick'),el.getAttribute('aria-label')].join()
 const was=lastTap,quick=was&&e.timeStamp-was.at<350&&Math.hypot(e.clientX-was.x,e.clientY-was.y)<14
 if(quick&&el!==was.el&&name!==was.name){e.preventDefault();e.stopImmediatePropagation();return}
 lastTap={el,name,at:e.timeStamp,x:e.clientX,y:e.clientY}
},true)
// The usual way to build one. `body` is HTML, so anything typed by a person must go
// through esc() first.
function sheet(title,body,kind='tray'){
 const d=document.createElement('dialog')
 d.className='sheet';d.setAttribute('aria-label',title);d.tabIndex=-1;d.autofocus=true
 d.innerHTML=`<div class=row><h2>${esc(title)}</h2><button type=button class=circle aria-label=Close data-close>${icon('close',18)}</button></div>${body}`
 d.onclose=()=>d.remove()
 document.body.append(d);present(d,kind)
 return d
}

// ---------- The iPhone keyboard ----------
// To show a text box above the keyboard, iPhone slides the whole app up and leaves whatever
// is under a full page uncovered. While that's happening, everything behind the page is
// hidden. When the keyboard goes away iPhone sometimes forgets to slide back, so ask it to.
{
 const view=globalThis.visualViewport,root=document.documentElement
 const typing=()=>/^(input|textarea)$/i.test(document.activeElement?.tagName||'')
 const look=()=>{markPaged();root.classList.toggle('keyboard',innerHeight-view.height>80||view.offsetTop>20)}
 if(view){
  view.addEventListener('resize',look);view.addEventListener('scroll',look)
  addEventListener('focusout',()=>{for(const wait of [80,400])setTimeout(()=>{if(!typing()&&view.offsetTop>1)scrollTo(scrollX,scrollY);look()},wait)})
 }
}
