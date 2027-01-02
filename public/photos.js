const revisions={}
// Each bottle has one color, worked out from its photo the first time it's seen anywhere.
// Every size of the photo then uses it, so opening a bottle never changes the color
// behind it. A new photo of their own starts over. `false` means it has no clear color.
const tones=new Map(),toneKey=id=>id+'.'+(revisions[id]||0)
const toneVars=t=>t?[['--wash','hsl('+t.hue+' '+t.saturation+'% 92%)'],['--halo','hsl('+t.hue+' '+t.saturation+'% 82%)'],['--ink-wash','hsl('+t.hue+' 24% 15%)']]:[]
const toneStyle=id=>{const v=toneVars(tones.get(toneKey(id)));return v.length?` style="${v.map(x=>x.join(':')).join(';')}"`:''}
function bottleImage(id,row,hero=false){
 const w=detail===id?768:page==='Add'||page==='Discover'&&!onLanding()?128:384
 const alt=esc(row[1]+' '+row[0])
 // The color found the first time is on the bottle before its photo even loads.
 return `<div class="art bottle"${toneStyle(id)}><img src="/bottle/${id}/${w}?v=${revisions[id]||0}" data-id="${id}" decoding="async" loading="${hero||w===768?'eager':'lazy'}" fetchpriority="${hero?'high':'auto'}" alt="${alt}" referrerpolicy="no-referrer" onerror="retryPhoto(this)" onload="revealBottle(this)"><b aria-hidden="true">${esc(row[1].slice(0,1))}</b></div>`
}
// Product photos belong to the brands and shops, so a scent without a photo we may show gets
// a bottle drawn here. Its shape follows the house and its color follows how it smells.
const bottleShapes=[
 ['M108 190q0-18 18-18h123q18 0 18 18v232q0 16-16 16H124q-16 0-16-16Z',150,75,46],
 ['M96 214q0-34 34-34h115q34 0 34 34v190q0 34-34 34H130q-34 0-34-34Z',152,71,52],
 ['M128 168h119l12 20v236q0 14-14 14H130q-14 0-14-14V188Z',146,83,40],
 ['M187 170c62 0 104 48 104 128 0 92-36 140-104 140S83 390 83 298c0-80 42-128 104-128Z',154,67,48],
 ['M92 200h191v222q0 16-16 16H108q-16 0-16-16Z',144,87,62]
]
function drawnBottle(row){
 const [name,house]=row,seed=[...String(house)].reduce((n,c)=>(n*31+c.codePointAt(0))>>>0,7)
 const [body,x,w,cap]=bottleShapes[seed%bottleShapes.length],shades=(row[7]||[]).map(accordShade),one=shades[0]||'#6f8496',two=shades.find(c=>c!==one)||one
 const label=(text,y,size,weight)=>{const t=text.length>19?text.slice(0,18).trimEnd()+'…':text;return `<text x="187.5" y="${y}" text-anchor="middle" font-family="Georgia,serif" font-size="${Math.min(size,Math.floor(250/Math.max(9,t.length)))}" font-weight="${weight}" fill="#1c2730">${esc(t)}</text>`}
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="375" height="500" viewBox="0 0 375 500"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${two}" stop-opacity=".55"/><stop offset=".55" stop-color="${one}" stop-opacity=".8"/><stop offset="1" stop-color="${one}"/></linearGradient><linearGradient id="c" x1="0" x2="1"><stop offset="0" stop-color="#2a333b"/><stop offset=".35" stop-color="#6b7882"/><stop offset="1" stop-color="#1b2228"/></linearGradient></defs><path fill="#fff" d="M0 0h375v500H0z"/><path fill="url(#c)" d="M${x} ${166-cap-40}h${w}v${cap+20}h-${w}z"/><path fill="#aab4bc" d="M${x+10} 146h${w-20}v32h-${w-20}z"/><path fill="#dfe6eb" d="${body}"/><path fill="url(#g)" d="${body}"/><path fill="none" stroke="#33414c" stroke-opacity=".45" stroke-width="2.5" d="${body}"/><path fill="#fff" fill-opacity=".92" d="M117 268h141v96H117z"/>${label(String(house).toUpperCase(),300,12,400)}${label(String(name),334,19,700)}</svg>`
 return 'data:image/svg+xml,'+encodeURIComponent(svg)
}
function retryPhoto(img){
 const row=map[img.dataset.id]
 if(row&&!img.src.startsWith('data:')){img.src=drawnBottle(row);return}
 drainSea(img.parentElement)
 img.parentElement.classList.add('missing')
 img.remove()
}
function photoControls(){
 return `<div class=phototools><button aria-label="View photo" onclick="present(document.querySelector('#viewer'),'page')"><svg viewBox="0 0 24 24"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg></button><button aria-label="Add my photo" onclick="document.querySelector('#photoFile').click()"><svg viewBox="0 0 24 24"><path d="M3 7h5l2-3h4l2 3h5v13H3Z"/><circle cx="12" cy="13" r="4"/></svg></button></div>
 <input hidden id=photoFile type=file accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onchange="preparePhoto(this.files[0])">
 <dialog id=viewer aria-label="Fragrance photo" tabindex=-1 autofocus>${bottleImage(detail,map[detail]).replace('/768?','/1536?')}<div class=viewerInfo><div>${scentRef(map[detail])}</div><button class=circle aria-label="Close photo" onclick="this.closest('dialog').close()">${icon('close',18)}</button></div></dialog>
 <dialog id=review aria-labelledby=reviewTitle><h2 id=reviewTitle>Use this photo?</h2><img id=preview alt="Bottle preview"><p>Replaces the photo for ${inlineScent(map[detail])} in this private app. Use a photo you own or have permission to use.</p><button class="pill wide" id=upload>Save photo</button><button class=wide onclick="this.parentElement.close()">Cancel</button></dialog>`
}
async function preparePhoto(file){
 if(!file)return
 const id=detail,dialog=$('#review'),input=$('#photoFile')
 input.value=''
 if(file.size>20000000)return message('Choose a photo under 20 MB')
 const url=URL.createObjectURL(file),image=new Image()
 image.src=url
 try{
 await image.decode()
 if(detail!==id||!dialog.isConnected){URL.revokeObjectURL(url);return}
 $('#preview').src=url
 dialog.onclose=()=>URL.revokeObjectURL(url)
 present(dialog)
 const button=$('#upload')
 button.onclick=async()=>{
 button.disabled=true;button.textContent='Saving…'
 try{
 const chunks=[]
 for(const width of [128,384,768,1536]){
 const canvas=document.createElement('canvas'),scale=Math.min(1,width/Math.max(image.width,image.height))
 canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale))
 const g=canvas.getContext('2d')
 g.fillStyle='white';g.fillRect(0,0,canvas.width,canvas.height)
 g.drawImage(image,0,0,canvas.width,canvas.height)
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.86))
 const header=new DataView(new ArrayBuffer(4));header.setUint32(0,blob.size)
 chunks.push(header.buffer,blob);canvas.width=1
 }
 const r=await fetch('/bottle/'+id+'/1536',{method:'POST',headers:{...scopeHeaders,'X-Accord':'photo'},body:new Blob(chunks)})
 if(r.status===410){button.textContent='Resume backup in Account to upload';return}
 if(r.status===413){button.textContent='Photo limit reached · manage in Account';return}
 if([401,403].includes(r.status)){button.textContent='Reopen KOLONE to verify your account';return}
 if(!r.ok||!(await r.json()).saved)throw Error()
 revisions[id]=Date.now();dialog.close()
 // The browser keeps the catalog's picture for up to a day. Replace it now, or that one would
 // be back the next time the app opens.
 for(const width of [128,384,768,1536])fetch('/bottle/'+id+'/'+width+'?v=0',{cache:'reload'}).catch(()=>{})
 if(detail===id)render()
 message('Photo saved')
 }catch{button.textContent='Could not save · Retry';button.disabled=false}
 }
 }catch{URL.revokeObjectURL(url);message('Try a JPEG or PNG photo')}
}
// Cluster similar hues so a glass edge and the liquid behind it vote together.
// Opacity, chroma and distance from the sides reduce the influence of the studio backdrop.
function bottleTone(pixels,width){
 const votes=new Float64Array(36)
 let visible=0
 for(let i=0;i<pixels.length;i+=4){
  const r=pixels[i],g=pixels[i+1],b=pixels[i+2],alpha=pixels[i+3]/255
  const hi=Math.max(r,g,b),lo=Math.min(r,g,b),range=hi-lo
  if(!alpha||lo>241)continue
  visible+=alpha
  if(range<14||hi<34)continue
  const sector=hi===r?(g-b)/range:hi===g?2+(b-r)/range:4+(r-g)/range
  const bin=Math.round((sector+6)*6)%36
  const x=((i/4)%width+.5)/width
  const weight=alpha*(1-Math.abs(x-.5))*Math.min(112,range-10)
  votes[bin]+=weight
  votes[(bin+35)%36]+=weight*.55
  votes[(bin+1)%36]+=weight*.55
 }
 const peak=Math.max(...votes)
 if(peak<Math.max(60,visible*1.6))return null
 const hue=10*votes.indexOf(peak)
 return {hue,saturation:Math.round(Math.min(78,43+peak/visible*1.8))}
}
// Clear the white studio backdrop that touches the frame. White inside a bottle or label stays.
// Returns false, leaving the pixels alone, when the photo has no plain white backdrop.
function clearBackdrop(pixels,width,height){
 const size=width*height,outside=new Uint8Array(size),queue=new Int32Array(size)
 const low=i=>Math.min(pixels[i*4],pixels[i*4+1],pixels[i*4+2])
 let end=0
 const add=(i,white)=>{if(!outside[i]&&low(i)>=white){outside[i]=1;queue[end++]=i}}
 const spread=(i,white)=>{
  const x=i%width
  if(x)add(i-1,white)
  if(x<width-1)add(i+1,white)
  if(i>=width)add(i-width,white)
  if(i<size-width)add(i+width,white)
 }
 for(let x=0;x<width;x++){add(x,252);add(size-1-x,252)}
 for(let y=0;y<height;y++){add(y*width,252);add(y*width+width-1,252)}
 if(end<(width+height)*1.3)return false
 for(let n=0;n<end;n++)spread(queue[n],252)
 // JPEG grain leaves near-white specks beside the bottle. Go only a few pixels, so clear glass isn't hollowed out.
 for(let step=0,from=0;step<6;step++){const to=end;for(let n=from;n<to;n++)spread(queue[n],244);from=to}
 // Then drop marks too small to be part of the bottle.
 const seen=outside.slice()
 for(let first=0;first<size;first++)if(!seen[first]){
  const group=[first];seen[first]=1
  for(let n=0;n<group.length;n++){
   const i=group[n],x=i%width
   for(const j of [x?i-1:-1,x<width-1?i+1:-1,i-width,i+width])if(j>=0&&j<size&&!seen[j]){seen[j]=1;group.push(j)}
  }
  if(group.length<size*.004)for(const i of group){outside[i]=1;queue[end++]=i}
 }
 if(end>size*.985)return false
 // Edge pixels mix bottle and paper. Compare each with the bottle just inside it and remove the paper.
 let ring=queue.slice(0,end)
 const depth=new Uint8Array(size),rim=[]
 for(let level=1;level<=2;level++){
  const next=[]
  for(const i of ring){
   const x=i%width
   for(const j of [x?i-1:-1,x<width-1?i+1:-1,i-width,i+width])if(j>=0&&j<size&&!outside[j]&&!depth[j]){depth[j]=level;next.push(j)}
  }
  rim.push(...next);ring=next
 }
 const mixed=rim.map(i=>{
  const x=i%width,y=i/width|0
  let dark=low(i)
  for(let b=Math.max(0,y-2);b<=Math.min(height-1,y+2);b++)for(let a=Math.max(0,x-2);a<=Math.min(width-1,x+2);a++)if(!outside[b*width+a])dark=Math.min(dark,low(b*width+a))
  return Math.min(1,(255-low(i))/Math.max(1,255-dark))
 })
 rim.forEach((i,n)=>{
  const alpha=mixed[n]
  for(let c=0;c<3;c++)pixels[i*4+c]=Math.max(0,Math.min(255,255-(255-pixels[i*4+c])/Math.max(.05,alpha)))
  pixels[i*4+3]=Math.round(alpha*255)
 })
 for(let n=0;n<end;n++)pixels[queue[n]*4+3]=0
 return true
}
// Where the bottle ends inside its photo, as parts of the whole. Faint specks don't count.
function bottleBounds(pixels,width,height){
 const rows=new Uint16Array(height),columns=new Uint16Array(width)
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(pixels[(y*width+x)*4+3]>90){rows[y]++;columns[x]++}
 const few=Math.max(2,width*.02),top=rows.findIndex(n=>n>few),left=columns.findIndex(n=>n>few)
 if(top<0||left<0)return null
 return {top:top/height,bottom:(rows.findLastIndex(n=>n>few)+1)/height,left:left/width,right:(columns.findLastIndex(n=>n>few)+1)/width}
}
// Photo grain leaves the cut a little ragged, with traces of white paper that would glow
// against a dark sky. Each edge follows the average of its surroundings instead.
function smoothEdge(pixels,width,height,reach=3){
 const size=width*height,span=reach*2+1,across=new Float32Array(size),soft=new Float32Array(size)
 for(let y=0;y<height;y++){let sum=0;for(let x=-reach;x<width;x++){if(x+reach<width)sum+=pixels[(y*width+x+reach)*4+3];if(x-reach-1>=0)sum-=pixels[(y*width+x-reach-1)*4+3];if(x>=0)across[y*width+x]=sum/span}}
 for(let x=0;x<width;x++){let sum=0;for(let y=-reach;y<height;y++){if(y+reach<height)sum+=across[(y+reach)*width+x];if(y-reach-1>=0)sum-=across[(y-reach-1)*width+x];if(y>=0)soft[y*width+x]=sum/span}}
 for(let i=0;i<size;i++){const k=Math.max(0,Math.min(1,(soft[i]/255-.52)/.3));pixels[i*4+3]=Math.min(pixels[i*4+3],Math.round(255*k*k*(3-2*k)))}
}
// One bitmap in flight keeps memory bounded on long brand pages.
let cutWorker,cutQueue=Promise.resolve(),cutUnavailable=false
// The bottle without its backdrop, as an image, or null when it can't be cut out.
// One at a time. `current` says whether anyone still wants the answer. It comes with a `box`
// that says where the bottle stands. `soft` smooths its edge, for a dark background. All of
// it is worked out in public/cutout.js, so scrolling never waits for a photo.
function cutOut(img,current=()=>true,most=512,soft=false){
 if(!globalThis.Worker||!globalThis.OffscreenCanvas||!globalThis.createImageBitmap)return Promise.resolve(null)
 const job=cutQueue.then(async()=>{
  if(cutUnavailable||!current())return null
  const scale=Math.min(1,most/Math.max(img.naturalWidth,img.naturalHeight))
  const bitmap=await createImageBitmap(img,{resizeWidth:Math.max(1,Math.round(img.naturalWidth*scale)),resizeHeight:Math.max(1,Math.round(img.naturalHeight*scale))})
  try{
   if(!current())return null
   return await new Promise((resolve,reject)=>{
    const worker=cutWorker??=new Worker('/cutout.js')
    const finish=value=>{clearTimeout(timer);resolve(value)}
    const timer=setTimeout(()=>worker.onerror(),10000)
    worker.onerror=worker.onmessageerror=()=>{
     cutUnavailable=true
     worker.terminate()
     finish(null)
    }
    worker.onmessage=e=>{const {bitmap:cut,box}=e.data||{};if(cut)cut.box=box;finish(cut||null)}
    try{worker.postMessage({bitmap,soft},[bitmap])}catch(error){clearTimeout(timer);reject(error)}
   })
  }finally{bitmap.close()}
 }).catch(()=>null) // Cross-origin or unsupported images keep their photo.
 cutQueue=job
 return job
}
// Bottles already cut out for the shelf and Discover. Going back to a page shows them at
// once, instead of cutting every photo again while the page is trying to open.
const tileCuts=new Map()
// Marked on the tile and its card too, because a style rule that has to look inside every
// card is slow on a full shelf.
function standUp(art){for(const el of [art,art.closest('.tileImage'),art.closest('.card')])el?.classList.add(el===art?'cut':'onFloor')}
// The bottle's faint reflection on the paper. It is drawn, because Safari's own reflection
// can ignore the fade and show a second bottle upside down.
function mirrorOf(canvas){
 const m=document.createElement('canvas'),w=m.width=canvas.width,h=m.height=Math.max(1,Math.round(canvas.height*.2)),g=m.getContext('2d'),fade=g.createLinearGradient(0,0,0,h)
 fade.addColorStop(0,'#00000038');fade.addColorStop(1,'#0000')
 g.setTransform(1,0,0,-1,0,canvas.height);g.drawImage(canvas,0,0)
 g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='destination-in';g.fillStyle=fade;g.fillRect(0,0,w,h)
 m.className='mirror';m.setAttribute('aria-hidden','true')
 return m
}
function placeCut(art,key){
 const canvas=tileCuts.get(key)
 if(!canvas)return false
 // Always a fresh copy. Safari can show nothing at all for a canvas that was taken off one
 // page and put back on another, and the same bottle can be on a page twice.
 const mine=document.createElement('canvas')
 mine.width=canvas.width;mine.height=canvas.height;mine.getContext('2d').drawImage(canvas,0,0);mine.setAttribute('aria-hidden','true')
 tileCuts.delete(key);tileCuts.set(key,canvas)
 for(const old of art.querySelectorAll('canvas'))old.remove()
 art.append(mine,mirrorOf(canvas))
 standUp(art)
 return true
}
function placeCuts(){
 for(const img of document.querySelectorAll('.tileImage .art.bottle:not(.cut)>img'))placeCut(img.parentElement,toneKey(img.dataset.id))
}
async function cutBottle(img,art){
 const key=toneKey(img.dataset.id)
 if(img.closest('.tileImage')&&(art.classList.contains('cut')||placeCut(art,key)))return
 const src=img.currentSrc
 const current=()=>img.isConnected&&img.parentElement===art&&img.currentSrc===src
 const tile=!!img.closest('.tileImage'),result=await cutOut(img,current,tile?420:512)
 if(!result)return
 try{
  if(!current())return
  const canvas=document.createElement('canvas')
  canvas.width=result.width;canvas.height=result.height
  const g=canvas.getContext('2d')
  if(!tile)g.drawImage(result,0,0)
  else{
   // Trimmed to the bottle itself, so every bottle on a page stands on the same line.
   const {width:w,height:h}=canvas,{box}=result
   if(!box)return
   const x=Math.floor(box.left*w),y=Math.floor(box.top*h),cw=Math.ceil(box.right*w)-x,ch=Math.ceil(box.bottom*h)-y
   canvas.width=cw;canvas.height=ch;g.drawImage(result,-x,-y)
  }
  canvas.setAttribute('aria-hidden','true')
  for(const old of art.querySelectorAll('canvas'))old.remove()
  art.append(canvas);if(tile)art.append(mirrorOf(canvas))
  standUp(art)
  if(tile){if(tileCuts.size>=60)tileCuts.delete(tileCuts.keys().next().value);tileCuts.set(key,canvas)}
 }finally{result.close()}
}
function revealBottle(img){
 const art=img.parentElement
 if(!art)return
 art.classList.add('ready')
 if(img.closest('.house,.tileImage'))cutBottle(img,art)
 else if(!img.closest('dialog'))floatBottle(img)
 const surface=img.closest('.campaign,.portrait,.tileImage,.wearPhoto'),id=img.dataset.id,key=toneKey(id)
 // Keep cross-origin fallback images visible even when their pixels aren't readable.
 if(!tones.has(key))try{
  const canvas=document.createElement('canvas')
  canvas.width=40;canvas.height=52
  // Read back at once, so it stays out of the graphics chip. Fetching it from there made
  // every photo that arrived hold up the page.
  const context=canvas.getContext('2d',{willReadFrequently:true})
  context.drawImage(img,0,0,40,52)
  const tone=bottleTone(context.getImageData(0,0,40,52).data,40)
  if(id){if(tones.size>600)tones.clear();tones.set(key,tone||false)}
 }catch{/* Neutral surfaces also cover browsers with canvas privacy protection. */}
 for(const [name,value] of toneVars(tones.get(key))){art.style.setProperty(name,value);surface?.style.setProperty(name,value)}
}
