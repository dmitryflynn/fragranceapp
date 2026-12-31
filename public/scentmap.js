// ---------- Scent map ----------
// Which scent is where on the skin, shown live on the camera. A tap anywhere on the skin puts the
// picked scent exactly there, and it stays on that skin as the body moves. Another tap or a drag
// moves it. public/body.js follows the body on the phone itself. No picture is kept or sent.
//
// A mark is {id,day,at,spot,u,v,side?}. `spot` is one of the names below, and u and v say
// where on it. Marks last a day, because by then the scents are gone.
const spotNames={wristL:'Left wrist',wristR:'Right wrist',handL:'Left hand',handR:'Right hand',elbowL:'Left elbow',elbowR:'Right elbow',neckL:'Left of neck',neckR:'Right of neck',chest:'Chest'}
const longNames={fore:'forearm',upper:'upper arm',shoulder:'shoulder',thigh:'thigh',shin:'lower leg'}
const placeName=({spot,u=0,side})=>{
 const left=/L$/.test(spot)?'Left ':'Right ',part=spot.replace(/[LR]$/,'')
 if(part==='hand'&&(u<-.75||side==='inner'))return left+(u<-.75?'fingers':'palm')
 if(part==='chest'&&u>1.3)return 'Stomach'
 return part==='head'?'Head':longNames[part]?left+longNames[part]:spotNames[spot]||'On you'
}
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
 const d=sheet('Scent map',`<div class=mapView><video playsinline muted autoplay></video><div class=mapMarks></div><p class=mapCue hidden></p></div>
 <button type=button class="circle mapFlip" aria-label="Switch camera"><svg width=22 height=22 viewBox="0 0 24 24" fill=none stroke=currentColor stroke-width=1.7 stroke-linecap=round stroke-linejoin=round aria-hidden=true><path d="M4 11a8 8 0 0 1 14-4.6L20 8.500M20 4v4.500h-4.500M20 13a8 8 0 0 1-14 4.600L4 15.500M4 20v-4.500h4.500"/></svg></button>
 <div class=mapTray><div class=mapHint><p role=status></p><button type=button class=link hidden></button></div><div class=mapList role=group aria-label="Your scents"></div></div>`,'page')
 d.classList.add('scentMap')
 const view=d.querySelector('.mapView'),video=d.querySelector('video'),layer=d.querySelector('.mapMarks'),hint=d.querySelector('.mapHint p'),side=d.querySelector('.mapHint .link'),cue=d.querySelector('.mapCue'),list=d.querySelector('.mapList'),flip=d.querySelector('.mapFlip')
 const stop=new AbortController()
 // Everything scanned or placed is in the row, however many. The rest is only a suggestion.
 const had=state.Samples.join(),must=[...fresh,...todaySpots().map(s=>s.id)]
 let ids=[...new Set([...must,...state.wears.filter(w=>w.day===localDay()).map(w=>w.id),...likelyWears()])].filter((id,i)=>map[id]&&(i<14||must.includes(id)))
 // With nothing placed yet there is only one thing to do here, so it is ready to be done.
 let chosen=fresh.find(id=>map[id]&&!spotOf(id))||(todaySpots().length?'':ids[0]||''),front=false,stream=null,tracker=null,frame=null,mode='start',loaded=0,seenAt=performance.now(),run=0,asked=0,note='',noteTo=0,placedAt=-1e9,finding=null,held=null,clear=null,room=34

 // ----- Words -----
 const say=()=>{
  if(!d.isConnected)return
  const mark=chosen&&spotOf(chosen),name=chosen&&map[chosen][0],lost=!clear||performance.now()-seenAt>1500
  const wait=mode==='start'?loaded&&loaded<1?`Getting ready, ${Math.round(loaded*100)}%`:'Getting ready'
   :lost?frame?.light!=null&&frame.light<25?'It’s too dark here. Find some light.':front?'Move back until your face shows':'Point the camera at your wrist':''
  let text,act='',on=null
  if(mode==='byName')text=chosen?`Where is ${name}?`:'Pick a scent, then its place.'
  else if(chosen)text=mark?name:`Where did you spray ${name}?`
  else text=todaySpots().length?'Pick another scent, or look around':'Pick a scent below'
  // What to do stands on the picture, where it is done.
  const now=mode==='byName'?'':note&&performance.now()<noteTo?note:wait||(chosen?mark?'Tap or drag to move it':'Tap your skin where you sprayed it':'')
  if(now!==(cue.hidden?'':cue.textContent)){cue.hidden=!now;cue.textContent=now;room=now?cue.offsetHeight+54:34}
  if(mark){act='Remove';on=()=>{setSpot(chosen,null);chosen='';draw()}}
  if(hint.textContent!==text)hint.textContent=text
  side.hidden=!act;if(act){side.textContent=act;side.onclick=on}
 }
 const tell=text=>{note=text;noteTo=performance.now()+2600;say()}
 const draw=()=>{
  list.innerHTML=ids.map(id=>{const s=spotOf(id);return `<button type=button data-id="${id}" aria-pressed="${id===chosen}"><div class="tileImage scanShot">${bottleImage(id,map[id]).replace(/\/(768|128)\?/,'/384?')}</div><strong>${esc(map[id][0])}</strong><small>${s?placeName(s):'Not placed'}</small></button>`}).join('')+`<button type=button data-more><span class=scanBlank aria-hidden=true>${icon('search',20)}</span><strong>Another</strong><small>Find it</small></button>`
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
  // The next one just scanned is up. Otherwise this one stays picked, so another tap corrects it.
  const id=chosen,next=mode==='byName'||!spotOf(id)?fresh.find(x=>x!==id&&map[x]&&!spotOf(x)):null
  setSpot(id,mark);chosen=next||(mode==='byName'?'':id)
  const at=list.scrollLeft;draw();list.scrollLeft=at
  if(!local.get('mapKnown')&&mode!=='byName'){local.put('mapKnown','1');noteTo=0;tell('Saved. Point the camera back any time today to see it.')}
  else if(next)tell(`${map[id][0]}: ${placeName(mark).toLowerCase()}`)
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
 let dots=[]
 const paint=()=>{
  if(!frame||!tracker)return
  const {k,to,W,H}=fit(),shown=[]
  run++
  for(const saved of todaySpots()){
   const s=held?.id===saved.id?held:saved,p=tracker.project(s,frame);if(!p)continue
   const at=to(p);if(at.x<-20||at.y<-20||at.x>W+20||at.y>H+20)continue
   const dot=tag('dot'+s.id,'',`mapDot${s.id===chosen?' on':''}`),r=Math.min(64,Math.max(26,p.cm*k*3)) // about as wide as a spray
   dot.style.cssText=`width:${r}px;height:${r}px;transform:translate(${at.x-r/2}px,${at.y-r/2}px)`
   shown.push({s,at,r})
  }
  // Names sit beside their place, and move apart when two scents are close together.
  shown.sort((a,b)=>a.at.y-b.at.y)
  let below=flip.offsetTop+58,above=H-room // the line of help, or the tray's round corners
  const tags=(dots=shown).map(({s,at,r})=>{
   const el=tag('tag'+s.id,`<strong>${esc(map[s.id][0])}</strong><small></small>`,'mapTag'),named=placeName(s)
   if(el.named!==named){el.named=named;el.lastChild.textContent=named;el.wide=el.tall=null}
   const wide=el.wide??=el.offsetWidth,tall=el.tall??=el.offsetHeight
   const x=at.x+r/2+10+wide<W-8?at.x+r/2+10:Math.max(8,at.x-r/2-10-wide),y=Math.max(below,at.y-tall/2)
   below=y+tall+6;return {el,x,y,tall}
  })
  for(const t of tags.reverse()){t.y=Math.min(t.y,above-t.tall);above=t.y-6;t.el.style.transform=`translate(${t.x}px,${t.y}px)`}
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
  if(frame&&Object.keys(frame.spots).length){seenAt=now;clear=frame}
  if(early&&now>early.until)early=null
  if(early&&chosen&&Object.keys(frame?.spots||{}).length){const mark=under(early);early=null;note='';if(mark)placed(mark)}
  paint();say()
 }
 // Where on the skin the finger is. The tap itself can shake the phone, so a body lost only just
 // now still counts.
 let early=null
 const under=e=>{
  const box=view.getBoundingClientRect(),at=fit().from({x:e.clientX-box.left,y:e.clientY-box.top})
  return tracker.place(at,frame)||(clear&&!Object.keys(frame.spots).length&&performance.now()-seenAt<700?tracker.place(at,clear):null)
 }
 const dotAt=e=>{
  const box=view.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top
  return dots.map(o=>({id:o.s.id,d:Math.hypot(o.at.x-x,o.at.y-y)-o.r/2})).filter(o=>o.d<14).sort((a,b)=>a.d-b.d)[0]?.id
 }
 // A dot under the finger can be dragged. Anything shorter is a tap.
 let grip=null
 view.onpointerdown=e=>{if(mode==='live'&&frame&&e.isPrimary)grip={x:e.clientX,y:e.clientY,id:dotAt(e),moved:false}}
 view.onpointermove=e=>{
  if(!grip?.id||!e.isPrimary||mode!=='live'||!frame)return
  if(!grip.moved&&Math.hypot(e.clientX-grip.x,e.clientY-grip.y)<10)return
  if(!grip.moved){grip.moved=true;view.setPointerCapture?.(e.pointerId);if(chosen!==grip.id){chosen=grip.id;const at=list.scrollLeft;draw();list.scrollLeft=at}}
  const mark=under(e);if(mark){held={...mark,id:grip.id};paint();say()}
 }
 view.onpointercancel=()=>{grip=held=null}
 view.onpointerup=()=>{
  if(!held)return
  const mark=held;held=null
  setSpot(mark.id,mark);const at=list.scrollLeft;draw();list.scrollLeft=at;paint()
 }
 view.onclick=e=>{
  const dragged=grip?.moved;grip=null
  if(dragged||mode!=='live'||!frame)return
  const on=dotAt(e)
  if(!chosen){
   if(!on)return tell('Pick a scent below first')
   chosen=on;const at=list.scrollLeft;draw();list.scrollLeft=at;return
  }
  const mark=under(e)
  early=null
  if(mark)return placed(mark)
  // Touched before the arm was found. It counts as soon as it is.
  if(!Object.keys(frame.spots).length){early={clientX:e.clientX,clientY:e.clientY,until:performance.now()+2000};return tell('Hold still for a moment')}
  tell(front?'Tap somewhere on you':'Tap your arm or hand. For the rest, switch the camera.')
 }
 const shut=()=>{cancelAnimationFrame(asked);grip=held=early=null;for(const t of stream?.getTracks()||[])t.stop();stream=null;frame=null;video.srcObject=null}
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
 flip.onclick=()=>{front=!front;clear=held=early=null;dots=[];tracker?.reset();layer.replaceChildren();camera()}
 // Without a camera, or on a phone that can't follow a body, places are picked by name.
 let why=''
 const fallBack=text=>{if(mode==='byName'||!d.isConnected)return;shut();tracker?.close();tracker=null;mode='byName';why=text;d.classList.add('noCamera');draw()}
 const byName=()=>{
  layer.innerHTML=`<p class=muted>${why}</p><div class=mapPlaces>${Object.entries(spotNames).map(([k,n])=>`<button type=button class=chip data-spot=${k} aria-pressed="${!!chosen&&spotOf(chosen)?.spot===k}">${n}</button>`).join('')}</div>`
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
