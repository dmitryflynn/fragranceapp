const revisions={}
function bottleImage(id,row,hero=false){
 const w=detail===id?768:page==='Discover'||page==='Add'?128:384
 const alt=esc(row[1]+' '+row[0])
 return `<div class="art bottle"><img src="/bottle/${id}/${w}?v=${revisions[id]||0}" data-id="${id}" decoding="async" loading="${hero||w===768?'eager':'lazy'}" fetchpriority="${hero?'high':'auto'}" alt="${alt}" referrerpolicy="no-referrer" onerror="retryPhoto(this)" onload="this.parentElement.classList.add('ready')"><b aria-hidden="true">${esc(row[1].slice(0,1))}</b></div>`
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
