const revisions={}
function bottleImage(id,row,hero=false){
 const w=detail===id?768:page==='Discover'||page==='Add'?128:384
 const alt=esc(row[1]+' '+row[0])
 return `<div class="art bottle"><img src="/bottle/${id}/${w}?v=${revisions[id]||0}" data-id="${id}" decoding="async" loading="${hero||w===768?'eager':'lazy'}" fetchpriority="${hero?'high':'auto'}" alt="${alt}" referrerpolicy="no-referrer" onerror="retryPhoto(this)" onload="revealBottle(this)"><b aria-hidden="true">${esc(row[1].slice(0,1))}</b></div>`
}
function retryPhoto(img){
 let id=img.dataset.id
 const tries=Number(img.dataset.retry||0)
 if(tries<2&&id.length<12){
 img.dataset.retry=String(tries+1)
 img.src='https://fimgs.net/mdimg/perfume/'+(tries?'m.':'375x500.')+id+'.jpg'
 return
 }
 img.parentElement.classList.add('missing')
 img.remove()
}
function photoControls(){
 return `<div class=phototools><button aria-label="View photo" onclick="document.querySelector('#viewer').showModal()"><svg viewBox="0 0 24 24"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg></button><button aria-label="Add my photo" onclick="document.querySelector('#photoFile').click()"><svg viewBox="0 0 24 24"><path d="M3 7h5l2-3h4l2 3h5v13H3Z"/><circle cx="12" cy="13" r="4"/></svg></button></div>
 <input hidden id=photoFile type=file accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onchange="preparePhoto(this.files[0])">
 <dialog id=viewer aria-label="Fragrance photo"><button class=close onclick="this.parentElement.close()">Close</button>${bottleImage(detail,map[detail]).replace('/768?','/1536?')}<div class=dialogScent>${scentRef(map[detail])}</div></dialog>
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
 dialog.showModal()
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
function revealBottle(img){
 const art=img.parentElement
 if(!art)return
 art.classList.add('ready')
 const surface=img.closest('.campaign,.portrait,.tileImage')
 if(!surface)return
 // Keep cross-origin fallback images visible even when their pixels aren't readable.
 try{
  const canvas=document.createElement('canvas')
  canvas.width=40;canvas.height=52
  const context=canvas.getContext('2d')
  context.drawImage(img,0,0,40,52)
  const tone=bottleTone(context.getImageData(0,0,40,52).data,40)
  if(!tone)return
  const {hue,saturation}=tone
  surface.style.setProperty('--wash','hsl('+hue+' '+saturation+'% 92%)')
  surface.style.setProperty('--halo','hsl('+hue+' '+saturation+'% 82%)')
  surface.style.setProperty('--ink-wash','hsl('+hue+' 24% 15%)')
 }catch{/* Neutral surfaces also cover browsers with canvas privacy protection. */}
}
