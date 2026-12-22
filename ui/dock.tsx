import {createRoot} from 'react-dom/client'
import GlassLens from './glass/glass-lens'
const root=createRoot(document.querySelector('nav'))
const pages=['Home','Discover','Add','Shelf','Profile']
let value='Home'
window.dock=(current,icon,go,openAdd)=>{
if(current!=='Add' && current!=='Custom') value=current==='Wishlist'?'Shelf':current
root.render(<div role="tablist" aria-label="Main navigation" data-glass-host="">
<GlassLens value={value}/>
{pages.map((p,i)=>p==='Add'?
<button key={p} type="button" aria-label="Add" aria-haspopup="dialog" onClick={openAdd}>
<span dangerouslySetInnerHTML={{__html:icon(p,26)}}/></button>:
<button key={p} role="tab" aria-label={p} aria-selected={value===p} className={value===p?'on':''} onClick={()=>go(p)} onKeyDown={e=>{
if(['ArrowRight','ArrowLeft'].includes(e.key)){
 e.preventDefault()
 const step=e.key==='ArrowLeft'?4:1
 let next=(i+step)%5
 if(pages[next]==='Add') next=(next+step)%5
 e.currentTarget.parentElement.querySelectorAll('button')[next].focus()
 go(pages[next])
}
}}>
{p===value&&<i data-glass-highlight=""/>}
<span dangerouslySetInnerHTML={{__html:icon(p,22)}}/><span>{p}</span>
</button>)}</div>)
}
