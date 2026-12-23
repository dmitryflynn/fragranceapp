// The bottom navigation. Plain buttons, built once and then only updated, so a
// tap never waits on animation or a rebuild. Styles live in finish.css.
const dockTabs=['Home','Discover','Add','Shelf','Profile']
let dockTab='Home',dockButtons
window.dock=(current,icon,go,openAdd)=>{
 // Adding is an action, so the tab people came from stays selected.
 if(current!=='Add'&&current!=='Custom')dockTab=current==='Wishlist'?'Shelf':current
 if(!dockButtons){
  const bar=document.createElement('div')
  bar.setAttribute('role','tablist');bar.setAttribute('aria-label','Main navigation')
  bar.innerHTML=dockTabs.map(name=>name==='Add'
   ?`<button type=button aria-label=Add aria-haspopup=dialog><span>${icon(name,26)}</span></button>`
   :`<button type=button role=tab aria-label=${name}><span>${icon(name,22)}</span><span>${name}</span></button>`).join('')
  dockButtons=[...bar.children]
  bar.onclick=e=>{
   const name=dockTabs[dockButtons.indexOf(e.target.closest('button'))]
   if(name)name==='Add'?openAdd():go(name)
  }
  // Left and right arrows move between tabs and skip Add.
  bar.onkeydown=e=>{
   const from=dockButtons.indexOf(e.target.closest('button')),step=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?4:0
   if(!step||from<0||dockTabs[from]==='Add')return
   e.preventDefault()
   let next=(from+step)%5
   if(dockTabs[next]==='Add')next=(next+step)%5
   dockButtons[next].focus();go(dockTabs[next])
  }
  document.querySelector('nav').replaceChildren(bar)
 }
 dockButtons.forEach((button,i)=>{
  if(dockTabs[i]==='Add')return
  const on=dockTabs[i]===dockTab
  button.classList.toggle('on',on);button.setAttribute('aria-selected',String(on))
 })
}
