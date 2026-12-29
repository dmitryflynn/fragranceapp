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
function retryPhoto(img){
 let id=img.dataset.id
 const tries=Number(img.dataset.retry||0)
 if(tries<2&&id.length<12){
 img.dataset.retry=String(tries+1)
 img.src='https://fimgs.net/mdimg/perfume/'+(tries?'m.':'375x500.')+photoOf(id)+'.jpg'
 return
 }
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
// One bitmap in flight keeps memory bounded on long brand pages.
let cutWorker,cutQueue=Promise.resolve(),cutUnavailable=false
// The bottle without its backdrop, as an image, or null when it can't be cut out.
// One at a time. `current` says whether anyone still wants the answer.
function cutOut(img,current=()=>true,most=512){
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
    worker.onmessage=e=>finish(e.data)
    try{worker.postMessage(bitmap,[bitmap])}catch(error){clearTimeout(timer);reject(error)}
   })
  }finally{bitmap.close()}
 }).catch(()=>null) // Cross-origin or unsupported images keep their photo.
 cutQueue=job
 return job
}
async function cutBottle(img,art){
 const src=img.currentSrc
 const current=()=>img.isConnected&&img.parentElement===art&&img.currentSrc===src
 const tile=!!img.closest('.tileImage'),result=await cutOut(img,current,tile?420:512)
 if(!result)return
 try{
  if(!current())return
  const canvas=document.createElement('canvas')
  canvas.width=result.width;canvas.height=result.height
  const g=canvas.getContext('2d',{willReadFrequently:true});g.drawImage(result,0,0)
  if(tile){
   // Trimmed to the bottle itself, so every bottle on a page stands on the same line.
   const {width:w,height:h}=canvas,box=bottleBounds(g.getImageData(0,0,w,h).data,w,h)
   if(!box)return
   const x=Math.floor(box.left*w),y=Math.floor(box.top*h),cw=Math.ceil(box.right*w)-x,ch=Math.ceil(box.bottom*h)-y
   canvas.width=cw;canvas.height=ch;g.drawImage(result,-x,-y)
  }
  canvas.setAttribute('aria-hidden','true')
  art.querySelector('canvas')?.remove()
  art.append(canvas);art.classList.add('cut')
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
  const context=canvas.getContext('2d')
  context.drawImage(img,0,0,40,52)
  const tone=bottleTone(context.getImageData(0,0,40,52).data,40)
  if(id){if(tones.size>600)tones.clear();tones.set(key,tone||false)}
 }catch{/* Neutral surfaces also cover browsers with canvas privacy protection. */}
 for(const [name,value] of toneVars(tones.get(key))){art.style.setProperty(name,value);surface?.style.setProperty(name,value)}
}
