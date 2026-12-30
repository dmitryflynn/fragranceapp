// ---------- Scent map ----------
// Which scent is where on the skin, shown live on the camera. A scent is picked, one button
// puts it on the wrist in view, and its name stays on that place as the arm moves. A tap on
// the skin puts it exactly there. public/body.js finds the
// wrists and the rest on the phone itself. No picture is kept or sent.
//
// A mark is {id,day,at,spot,u,v,side?}. `spot` is one of the names below, and u and v say
// where on it. Marks last a day, because by then the scents are gone.
const spotNames={wristL:'Left wrist',wristR:'Right wrist',handL:'Left hand',handR:'Right hand',elbowL:'Left elbow',elbowR:'Right elbow',neckL:'Left of neck',neckR:'Right of neck',chest:'Chest',shoulderL:'Left shoulder',shoulderR:'Right shoulder'}
const todaySpots=()=>(state.spots||[]).filter(s=>s.day===localDay()&&map[s.id])
const spotOf=id=>todaySpots().find(s=>s.id===id)
function setSpot(id,mark){
 const day=localDay()
 state.spots=(state.spots||[]).filter(s=>s.day===day&&s.id!==id)
 if(mark)state.spots.push({id,day,at:Date.now(),spot:mark.spot,u:+mark.u.toFixed(3),v:+mark.v.toFixed(3),...(mark.side?{side:mark.side}:{})})
 // Something new they are trying belongs with their samples.
 if(mark&&!state.Shelf.includes(id)&&!state.Samples.includes(id))trySample([id])
 save('')
}
function trySample(ids){
 for(const id of ids)if(!state.Shelf.includes(id)&&!state.Samples.includes(id)){
  state.Samples.unshift(id);state.Wishlist=state.Wishlist.filter(x=>x!==id)
  if(state.trials?.[id])state.trials[id].stage='Sampled'
 }
 invalidatePicks()
}
// `fresh` are scents someone just scanned to try. They come first, and the first is ready to place.
function openScentMap(fresh=[]){
 if(document.querySelector('dialog.scentMap'))return
 const d=sheet('Scent map',`<div class=mapView><video playsinline muted autoplay></video><div class=mapMarks></div></div>
 <button type=button class="circle mapFlip" aria-label="Switch camera"><svg width=22 height=22 viewBox="0 0 24 24" fill=none stroke=currentColor stroke-width=1.7 stroke-linecap=round stroke-linejoin=round aria-hidden=true><path d="M4 11a8 8 0 0 1 14-4.6L20 8.500M20 4v4.500h-4.500M20 13a8 8 0 0 1-14 4.600L4 15.500M4 20v-4.500h4.500"/></svg></button>
 <div class=mapTray><div class=mapHint><p role=status></p><button type=button class=link hidden></button></div><div class=mapPut hidden></div><div class=mapList role=group aria-label="Your scents"></div></div>`,'page')
 d.classList.add('scentMap')
 const view=d.querySelector('.mapView'),video=d.querySelector('video'),layer=d.querySelector('.mapMarks'),hint=d.querySelector('.mapHint p'),side=d.querySelector('.mapHint .link'),put=d.querySelector('.mapPut'),list=d.querySelector('.mapList'),flip=d.querySelector('.mapFlip')
 const stop=new AbortController()
 // Everything scanned or placed is in the row, however many. The rest is only a suggestion.
 const had=state.Samples.join(),must=[...fresh,...todaySpots().map(s=>s.id)]
 let ids=[...new Set([...must,...state.wears.filter(w=>w.day===localDay()).map(w=>w.id),...likelyWears()])].filter((id,i)=>map[id]&&(i<14||must.includes(id)))
 // With nothing placed yet there is only one thing to do here, so it is ready to be done.
 let chosen=fresh.find(id=>map[id]&&!spotOf(id))||(todaySpots().length?'':ids[0]||''),front=false,stream=null,tracker=null,frame=null,mode='start',loaded=0,seenAt=performance.now(),run=0,asked=0,note='',noteTo=0,placedAt=-1e9,finding=null
 const near=new Map()

 // ----- Words -----
 const say=()=>{
  if(!d.isConnected)return
  const mark=chosen&&spotOf(chosen),name=chosen&&map[chosen][0],lost=performance.now()-seenAt>1500
  const wait=mode==='start'?loaded&&loaded<1?`Getting ready, ${Math.round(loaded*100)}%`:'Getting ready'
   :lost?frame?.light!=null&&frame.light<25?'It’s too dark here. Find some light.':front?'Move back until your face shows':'Point the camera at your wrist':''
  let text,act='',on=null
  if(mode==='byName')text=chosen?`Where is ${name}?`:'Pick a scent, then its place.'
  else if(note&&performance.now()<noteTo)text=note
  else if(chosen)text=mark?`Move ${name} to`:`Where did you spray ${name}?`
  else text=wait||(todaySpots().length?'Pick another scent, or look around':'Pick a scent below')
  places(wait)
  if(mark){act='Remove';on=()=>{setSpot(chosen,null);chosen='';draw()}}
  if(hint.textContent!==text)hint.textContent=text
  side.hidden=!act;if(act){side.textContent=act;side.onclick=on}
 }
 // The places in view, as buttons in reach of the thumb: the other hand is in the picture. One
 // stays for a moment after it is out of view, so it doesn't leave from under the thumb.
 const order=['wristL','wristR','handL','handR','neckL','neckR','chest','elbowL','elbowR']
 const places=wait=>{
  put.hidden=mode==='byName'||!chosen
  if(put.hidden){put.dataset.now='';return}
  const t=performance.now()
  if(mode==='live')for(const [k,s] of Object.entries(frame?.spots||{}))near.set(k,{t,side:s.side})
  const seen=order.filter(k=>t-(near.get(k)?.t??-1e9)<1200),now=seen.join()||wait||'Point the camera at your wrist'
  if(put.dataset.now===now)return
  put.dataset.now=now
  put.innerHTML=seen.map((k,i)=>`<button type=button class="${i?'chip':'pill'}" data-spot=${k}>${seen.length>1?spotNames[k]:'Put it on your '+spotNames[k].toLowerCase()}</button>`).join('')||`<p>${now}</p>`
 }
 put.onclick=e=>{const k=e.target.closest('[data-spot]')?.dataset.spot,side=near.get(k)?.side;if(k&&chosen)placed({spot:k,u:0,v:0,...(side?{side}:{})})}
 const tell=text=>{note=text;noteTo=performance.now()+2600;say()}
 const draw=()=>{
  list.innerHTML=ids.map(id=>{const s=spotOf(id);return `<button type=button data-id="${id}" aria-pressed="${id===chosen}"><div class="tileImage scanShot">${bottleImage(id,map[id]).replace(/\/(768|128)\?/,'/384?')}</div><strong>${esc(map[id][0])}</strong><small>${s?spotNames[s.spot]:'Not placed'}</small></button>`}).join('')+`<button type=button data-more><span class=scanBlank aria-hidden=true>${icon('search',20)}</span><strong>Another</strong><small>Find it</small></button>`
  placeCuts()
  layer.replaceChildren()
  if(mode==='byName')byName()
  say()
 }
 list.onclick=e=>{
  const b=e.target.closest('button');if(!b)return
  if('more' in b.dataset)return findOne()
  const at=list.scrollLeft;chosen=b.dataset.id;note='';draw();list.scrollLeft=at
 }
 const placed=mark=>{
  // The second half of a double tap would put the next scent on the same place.
  if(performance.now()-placedAt<400)return
  placedAt=performance.now()
  const id=chosen,last=fresh.find(x=>x!==id&&map[x]&&!spotOf(x))||''
  setSpot(id,mark);chosen=last
  const at=list.scrollLeft;draw();list.scrollLeft=at
  tell(`${map[id][0]}: ${spotNames[mark.spot].toLowerCase()}`)
 }

 // ----- The live picture -----
 // From the camera's pixels to the screen's, and back. The front camera is shown like a mirror.
 const fit=()=>{
  const W=view.clientWidth,H=view.clientHeight,w=video.videoWidth||1,h=video.videoHeight||1,k=Math.max(W/w,H/h)
  return {k,to:p=>{const x=(p.x-w/2)*k+W/2;return {x:front?W-x:x,y:(p.y-h/2)*k+H/2}},from:p=>({x:((front?W-p.x:p.x)-W/2)/k+w/2,y:(p.y-H/2)/k+h/2}),W,H}
 }
 const tag=(key,html,kind)=>{
  let el=layer.querySelector(`[data-key="${key}"]`)
  if(!el){el=document.createElement('div');el.dataset.key=key;el.className=kind;el.innerHTML=html;layer.append(el)}
  el.used=run;return el
 }
 const paint=()=>{
  if(!frame||!tracker)return
  const {k,to,W,H}=fit(),now=[]
  run++
  for(const s of todaySpots()){
   const p=tracker.project(s,frame);if(!p)continue
   const at=to(p);if(at.x<-20||at.y<-20||at.x>W+20||at.y>H+20)continue
   const dot=tag('dot'+s.id,'',`mapDot${s.id===chosen?' on':''}`),r=Math.min(90,Math.max(26,p.size*k*.55))
   dot.style.cssText=`width:${r}px;height:${r}px;transform:translate(${at.x-r/2}px,${at.y-r/2}px)`
   now.push({s,at,r})
  }
  // Names sit beside their place, and move apart when two scents are close together.
  now.sort((a,b)=>a.at.y-b.at.y)
  let below=flip.offsetTop+58,above=H-34 // the tray's round corners cover the last bit
  const tags=now.map(({s,at,r})=>{
   const el=tag('tag'+s.id,`<strong>${esc(map[s.id][0])}</strong><small>${spotNames[s.spot]}</small>`,'mapTag'),wide=el.wide??=el.offsetWidth,tall=el.tall??=el.offsetHeight
   const x=at.x+r/2+10+wide<W-8?at.x+r/2+10:Math.max(8,at.x-r/2-10-wide),y=Math.max(below,at.y-tall/2)
   below=y+tall+6;return {el,x,y,tall}
  })
  for(const t of tags.reverse()){t.y=Math.min(t.y,above-t.tall);above=t.y-6;t.el.style.transform=`translate(${t.x}px,${t.y}px)`}
  // While placing, show the places it can see.
  if(chosen)for(const [name,p] of Object.entries(frame.spots)){
   if(/^shoulder/.test(name))continue
   const at=to(p),r=Math.min(110,Math.max(44,p.size*k*.9));tag('spot'+name,'','mapSpot').style.cssText=`width:${r}px;height:${r}px;transform:translate(${at.x-r/2}px,${at.y-r/2}px)`
  }
  for(const el of [...layer.children])if(el.used!==run)el.remove()
 }
 const loop=now=>{
  if(!d.isConnected||!stream)return
  asked=requestAnimationFrame(loop)
  // iPhone can also hand over a camera that never shows a picture.
  if(video.readyState<2&&now-openedAt>10000)return blind()
  if(!tracker||mode!=='live'||video.readyState<2)return say()
  // Nobody watches the camera while they search, and the phone can rest.
  if(finding?.open){seenAt=now;return}
  if(tracker.failed)return fallBack('The camera view stopped working.')
  frame=tracker.read(video,now)
  // The back camera looks at an arm. Up close the body model can mistake a hand for a
  // person, so there only what the hand model saw counts, which always says which side.
  if(frame&&!front)frame={...frame,spots:Object.fromEntries(Object.entries(frame.spots).filter(([,p])=>p.side))}
  if(frame&&Object.keys(frame.spots).length)seenAt=now
  paint();say()
 }
 view.onclick=e=>{
  if(mode!=='live'||!frame)return
  if(!chosen)return tell('Pick a scent below first')
  const box=view.getBoundingClientRect(),mark=tracker.place(fit().from({x:e.clientX-box.left,y:e.clientY-box.top}),frame)
  mark&&!/^shoulder/.test(mark.spot)?placed(mark):tell(front?'Tap your neck, chest or wrist':'Tap your wrist or hand')
 }
 const shut=()=>{cancelAnimationFrame(asked);for(const t of stream?.getTracks()||[])t.stop();stream=null;frame=null;video.srcObject=null}
 // No camera, so nothing to follow either, and the rest of the download can stop.
 const blind=(text='The camera won’t open.')=>{stop.abort();fallBack(text+' You can still pick the place.')}
 let opening=0,openedAt=0,lostAt=-1e9
 const camera=async()=>{
  shut();const mine=++opening
  let got
  try{got=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:front?'user':'environment'},width:{ideal:1280},height:{ideal:720}}})}
  catch(e){if(mine===opening&&d.isConnected)blind(e?.name==='NotAllowedError'?'The camera is off for KOLONE.':undefined);return}
  if(mine!==opening||!d.isConnected||document.hidden){for(const t of got.getTracks())t.stop();return}
  stream=got;seenAt=performance.now();video.srcObject=got;view.classList.toggle('selfie',front)
  openedAt=performance.now()
  // A call or another app can take the camera for good. Ask for it again, but only once in a
  // while, because iPhone sometimes takes it back each time.
  got.getVideoTracks()[0].onended=()=>{
   if(stream!==got||document.hidden)return
   const again=performance.now()-lostAt<20000;lostAt=performance.now()
   again?blind():camera()
  }
  video.play().catch(()=>{});asked=requestAnimationFrame(loop)
 }
 flip.onclick=()=>{front=!front;near.clear();tracker?.reset();layer.replaceChildren();camera()}
 // Without a camera, or on a phone that can't follow a body, places are picked by name.
 let why=''
 const fallBack=text=>{if(mode==='byName'||!d.isConnected)return;shut();tracker?.close();tracker=null;mode='byName';why=text;d.classList.add('noCamera');draw()}
 const byName=()=>{
  layer.innerHTML=`<p class=muted>${why}</p><div class=mapPlaces>${Object.entries(spotNames).filter(([k])=>!/^shoulder/.test(k)).map(([k,n])=>`<button type=button class=chip data-spot=${k} aria-pressed="${!!chosen&&spotOf(chosen)?.spot===k}">${n}</button>`).join('')}</div>`
  for(const b of layer.querySelectorAll('[data-spot]'))b.onclick=()=>chosen?placed({spot:b.dataset.spot,u:0,v:0}):tell('Pick a scent below first')
 }
 // The phone takes the camera away in the background.
 const away=()=>{if(mode==='byName')return;if(document.hidden){opening++;shut()}else camera()}
 document.addEventListener('visibilitychange',away)
 d.addEventListener('close',()=>{document.removeEventListener('visibilitychange',away);opening++;shut();stop.abort();tracker?.close();tracker=null;if(!detail||fresh.length||state.Samples.join()!==had)render()})

 // ----- Any other scent -----
 const findOne=()=>{
  const t=sheet('Which scent?','<input type=search class=logSearch placeholder="Search the catalog" aria-label="Search the catalog" autocomplete=off enterkeyhint=search><div class="scanList scanOptions" role=group aria-label="Scents" aria-live=polite></div>')
  t.classList.add('scan');finding=t
  const field=t.querySelector('input'),box=t.querySelector('.scanOptions'),own=[...new Set([...state.Samples,...state.Shelf,...state.Wishlist])].filter(id=>map[id])
  const offer=found=>{
   box.innerHTML=found.slice(0,40).map(id=>`<button type=button class=scanRow data-id="${id}"><div class="tileImage scanShot">${bottleImage(id,map[id]).replace(/\/(768|128)\?/,'/384?')}</div><span><strong>${esc(map[id][0])}</strong><small>${esc(tidyName(map[id][1]))}</small></span></button>`).join('')||(field.value.trim()?'<p class=muted>No matches.</p>':'')
   placeCuts()
  }
  box.onclick=e=>{const id=e.target.closest('[data-id]')?.dataset.id;if(!id)return;t.close();ids=[id,...ids.filter(x=>x!==id)];chosen=id;note='';draw();list.scrollLeft=0}
  let turn=0,timer
  field.oninput=()=>{
   clearTimeout(timer);const mine=++turn,q=field.value.trim()
   if(q.length<2)return offer(own)
   timer=setTimeout(async()=>{
    const hit=await requestCatalog({mode:'search',q,start:0,seq:0,custom:state.custom}).catch(()=>null)
    const ready=(await Promise.all((hit?.out||[]).slice(0,20).map(r=>loadRow(r[8]).then(()=>r[8],()=>null)))).filter(Boolean)
    if(mine===turn&&field.isConnected)offer(ready)
   },180)
  }
  field.onkeydown=e=>{if(e.key==='Enter')field.blur()}
  offer(own)
 }

 draw();camera()
 import('/body.js').then(b=>b.openTracker({signal:stop.signal,onProgress:n=>{loaded=n;say()}})).then(t=>{
  if(!d.isConnected||mode==='byName')return t.close()
  tracker=t;mode='live';seenAt=performance.now();say()
 },e=>{if(e?.reason!=='closed')fallBack(e?.reason==='unsupported'?'This phone can’t follow your arm. You can still pick the place.':'The map didn’t load. You can still pick the place.')})
}
