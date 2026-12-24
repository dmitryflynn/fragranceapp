// The wear moment: what someone sees after they log today's scent, and the quiet
// "On you now" card that Home shows for the rest of the day.
// It should feel like closing a good journal. No points, no confetti, no streaks.

// Rough hours after spraying at which a scent usually reaches each stage. Skin and
// strength change this, so the screen never gives exact times.
const stageHours=[0,.5,4]
const wearVerbs=['Opening with','At its heart','Settled into']
const ordinals=['','First','Second','Third','Fourth','Fifth','Sixth','Seventh','Eighth','Ninth','Tenth']
const nth=n=>ordinals[n]||n+(n%100>10&&n%100<14?'th':['th','st','nd','rd'][n%10]||'th')
const listed=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a.at(-1)
const daysApart=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/86400000)
// The two or three notes to name for each stage. Empty stages are left out.
const wearStory=(r,max=3)=>stageNotes(r).map((notes,i)=>({i,notes:notes.slice(0,max)})).filter(x=>x.notes.length)

// One true line about this wear, the most personal first. Every number comes from
// the diary, so nothing here can be invented.
function wearLine(id,day=localDay()){
 const all=state.wears,mine=all.filter(w=>w.id===id&&w.day<=day),n=mine.length
 if(!n)return ''
 if(all.length===1)return 'The first page of your diary.'
 if(n===1)return 'The first time you’ve worn it.'
 const before=mine.filter(w=>w.day<day).sort((a,b)=>b.day.localeCompare(a.day))[0],gap=before?daysApart(day,before.day):0
 if(gap>=60)return 'Back on your skin after '+Math.floor(gap/30)+' months.'
 if(gap>=21)return 'Back on your skin after '+Math.floor(gap/7)+' weeks.'
 if([10,25,50,75,100,150,200,250,300,365].includes(n))return nth(n)+' time wearing it. It’s part of you now.'
 // Said only when it is clearly ahead, never on a tie.
 const now=mine.find(w=>w.day===day),sky={Warm:'on warm days',Cool:'on cool days',Rain:'in the rain'}[now?.weather]
 const leads=list=>{const [a,b]=ranking(list.map(w=>w.id));return a?.[0]===id&&a[1]>=3&&a[1]>(b?.[1]||0)}
 if(sky&&leads(all.filter(w=>w.weather===now.weather)))return 'The one you reach for '+sky+'.'
 const month=mine.filter(w=>w.day.slice(0,7)===day.slice(0,7)).length
 if(leads(all))return n>=5?'Your signature. '+nth(n)+' time wearing it.':'Your most worn scent.'
 if(month>2)return nth(month)+' time this month.'
 if(gap===1)return 'Two days in a row.'
 if(before?.feel===1)return 'You loved it last time.'
 return nth(n)+' time wearing it.'
}

// ---------- The picture ----------
// A small film shot, lit in one shader. The bottle stands on black glass. Light
// comes up behind it, then a soft key light crosses it from the left and stays.
// Catalog photos are only 500 pixels tall and evenly lit, so the light has to do
// the work that the photo doesn't.
const filmVertex='attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'
const filmLight=`precision highp float;
uniform vec2 size;uniform vec4 box;uniform float time,has;uniform vec3 tone;uniform sampler2D photo,form;
float ease(float a,float b){float x=clamp((time-a)/(b-a),0.,1.);return x*x*x*(x*(x*6.-15.)+10.);}
float grain(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// The wall behind: a wide soft source, low and slightly right of center.
vec3 wall(vec2 p){
 vec2 c=vec2(box.x+box.z*mix(.5,.10,has),box.y+box.w*mix(1.02,.60,has)),d=(p-c)/vec2(box.w*mix(.95,.56,has),box.w*mix(.40,.62,has));
 float r=dot(d,d),up=ease(.1,2.4);
 return tone*up*(.36*exp(-r*3.4)+.075*exp(-r*.85))+tone*.004;
}
vec4 bottle(vec2 uv){return uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.?vec4(0.):texture2D(photo,uv);}
float shape(vec2 uv){return texture2D(form,clamp(uv,0.,1.)).r;}
vec3 lit(vec2 uv,vec4 b){
 vec3 c=pow(b.rgb,vec3(2.2));
 vec2 e=vec2(.012,0.);
 // How the surface turns away, read from the softened outline.
 float turn=(shape(uv-e)-shape(uv+e))*2.6,body=shape(uv);
 float key=ease(.9,3.5),x=uv.x+turn*.30;
 float reach=mix(-.35,1.55,key);
 float window=smoothstep(reach+.10,reach-.42,x);
 float fall=mix(1.,.20,smoothstep(.12,1.,uv.x+turn*.22))*mix(.62,1.,smoothstep(1.02,.25,uv.y));
 vec3 warm=mix(vec3(1.),tone/max(max(tone.r,tone.g),tone.b),.20);
 vec3 o=c*warm*window*fall*.92;
 // The key light itself, seen in the glass as it passes. It leaves a trace behind.
 float strip=exp(-pow((x-reach+.16)/.055,2.))*(1.-ease(2.7,3.7))+.16*exp(-pow((x-.17)/.022,2.))*ease(2.4,3.8);
 o+=warm*strip*.20*smoothstep(.25,.95,body);
 // Light from the wall wraps round the edges.
 // Thin, and mostly on the far side, where the light behind is not blocked.
 float edge=pow(clamp(1.-body,0.,1.),3.2),side=smoothstep(-.05,-.5,-turn)*.9+smoothstep(.05,.5,-turn)*.22;
 o+=tone*edge*side*ease(.3,2.)*1.5;
 return o;
}
void main(){
 vec2 p=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y);
 // A very slow move toward the bottle.
 float push=mix(1.045,1.,1.-exp(-time*.42));
 vec2 mid=vec2(box.x+box.z*.5,box.y+box.w*.62);p=(p-mid)*push+mid;
 float ground=box.y+box.w;vec3 o;
 vec2 uv=(p-box.xy)/box.zw;
 if(p.y<ground){
  o=wall(p);
  if(has>.5){vec4 b=bottle(uv);o=mix(o,lit(uv,b),b.a);}
 }else{
  // Black glass: a dim mirror that blurs with distance.
  float far=(p.y-ground)/box.w;vec2 m=vec2(p.x,2.*ground-p.y);
  o=wall(m)*.22;
  vec4 sum=vec4(0.);
  if(has>.5)for(int i=0;i<16;i++){
   // Sixteen points in a spiral, turned per pixel, give an even blur.
   float n=float(i)+.5,a=n*2.39996+grain(gl_FragCoord.xy)*6.283;
   vec2 q=(m-box.xy+vec2(cos(a),sin(a)*1.6)*sqrt(n/16.)*(box.w*(.002+far*.055)))/box.zw;
   vec4 b=bottle(q);sum+=vec4(lit(q,b)*b.a,b.a);
  }
  sum/=16.;
  o=(o*(1.-sum.a)+sum.rgb*.36)*exp(-far*7.5)*smoothstep(0.,.006,far);
 }
 vec2 v=gl_FragCoord.xy/size-.5;o*=1.-dot(v,v)*.75;
 o=o*(1.+o*.18)/(1.+o*.42);
 o=pow(max(o,0.),vec3(1./2.2));
 o+=(grain(gl_FragCoord.xy+floor(time*24.)*17.)-.5)*(.020+.018*o.g);
 gl_FragColor=vec4(o,1.);
}`
// The light takes a little color from the bottle. Neutral bottles get candlelight.
function filmTone(image){
 const c=document.createElement('canvas');c.width=40;c.height=52
 const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(image,0,0,40,52)
 const t=bottleTone(g.getImageData(0,0,40,52).data,40)
 // Dim yellow turns olive, so gold bottles get amber light.
 const hue=t&&t.saturation>18?t.hue:32,h=(hue>36&&hue<80?34:hue)/360,s=t&&t.saturation>18?.46:.40
 return [0,8,4].map(n=>{const k=(n+h*12)%12,v=.62-s*.38*Math.max(-1,Math.min(k-3,9-k,1));return Math.pow(v,2.2)*1.55})
}
// Twice the size, with a clean soft edge in place of the photo's pale fringe.
function filmPlates(image){
 const w=image.width*2,h=image.height*2,c=document.createElement('canvas');c.width=w;c.height=h
 const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.drawImage(image,0,0,w,h)
 const data=g.getImageData(0,0,w,h),d=data.data
 // Average the edge over a small square first, or the photo's steps would show.
 let soft=Float32Array.from({length:w*h},(_,i)=>d[i*4+3]/255)
 for(let pass=0;pass<2;pass++)for(const s of [1,w]){
  const b=new Float32Array(w*h)
  for(let i=0;i<b.length;i++){let sum=0;for(let k=-2;k<=2;k++)sum+=soft[i+k*s]||0;b[i]=sum/5}
  soft=b
 }
 let x0=w,x1=0,y0=h,y1=0
 for(let i=3;i<d.length;i+=4){
  const a=Math.max(0,Math.min(1,(soft[(i-3)/4]-.5)/.34));d[i]=Math.round(a*a*(3-2*a)*255)
  if(d[i]>128){const n=(i-3)/4,x=n%w,y=(n-x)/w;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
 }
 if(x1-x0<20||y1-y0<20)return null
 g.putImageData(data,0,0)
 const cw=x1-x0+1,ch=y1-y0+1,plate=document.createElement('canvas');plate.width=cw;plate.height=ch
 plate.getContext('2d',{willReadFrequently:true}).drawImage(c,x0,y0,cw,ch,0,0,cw,ch)
 // The outline, softened by shrinking it and blurring twice. It stands in for depth.
 const n=64,small=document.createElement('canvas');small.width=small.height=n
 const sg=small.getContext('2d',{willReadFrequently:true});sg.imageSmoothingQuality='high'
 let step=plate
 for(let s=Math.max(cw,ch)/2;s>n*2;s/=2){const t=document.createElement('canvas');t.width=Math.max(n,cw*s/Math.max(cw,ch)|0);t.height=Math.max(n,ch*s/Math.max(cw,ch)|0);t.getContext('2d').drawImage(step,0,0,t.width,t.height);step=t}
 sg.drawImage(step,0,0,n,n)
 let a=new Float32Array(n*n)
 const px=sg.getImageData(0,0,n,n).data;for(let i=0;i<n*n;i++)a[i]=px[i*4+3]/255
 for(let pass=0;pass<3;pass++)for(const [dx,dy] of [[1,0],[0,1]]){
  const b=new Float32Array(n*n)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){let sum=0;for(let k=-1;k<=1;k++){const xx=x+k*dx,yy=y+k*dy;sum+=xx<0||yy<0||xx>=n||yy>=n?0:a[yy*n+xx]}b[y*n+x]=sum/3}
  a=b
 }
 const form=new Uint8Array(n*n*4);for(let i=0;i<n*n;i++){form[i*4]=Math.min(255,Math.max(0,(a[i]-.42)/.42)*255);form[i*4+3]=255}
 return {plate,form,n}
}
// Draws until the light has settled, then stops, so it costs nothing afterward.
function film(canvas,image){
 const gl=canvas.getContext('webgl',{alpha:false,antialias:false,preserveDrawingBuffer:true,powerPreference:'low-power'})
 if(!gl)return ()=>{}
 const shader=(type,text)=>{const s=gl.createShader(type);gl.shaderSource(s,text);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('Light shader');return s}
 const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,filmVertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,filmLight));gl.linkProgram(program);gl.useProgram(program)
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW)
 const at=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,2,gl.FLOAT,false,0,0)
 const u=k=>gl.getUniformLocation(program,k),plates=image&&filmPlates(image)
 const texture=(unit,load)=>{
  gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  for(const [k,v] of [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v)
  load()
 }
 if(plates){
  texture(0,()=>gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,plates.plate))
  texture(1,()=>gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,plates.n,plates.n,0,gl.RGBA,gl.UNSIGNED_BYTE,plates.form))
 }
 gl.uniform1i(u('photo'),0);gl.uniform1i(u('form'),1);gl.uniform1f(u('has'),plates?1:0)
 gl.uniform3fv(u('tone'),image?filmTone(image):[.62,.44,.28])
 const w=canvas.clientWidth,h=canvas.clientHeight,ratio=Math.min(2,devicePixelRatio||1)
 canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);gl.viewport(0,0,canvas.width,canvas.height)
 // The base stands at a fixed line, so every bottle lands on the same surface.
 const shapeOf=plates?plates.plate.width/plates.plate.height:.6,tall=Math.min(h*.45,w*.62/shapeOf),wide=tall*shapeOf
 gl.uniform2f(u('size'),canvas.width,canvas.height)
 gl.uniform4f(u('box'),(w-wide)/2*ratio,(h*.605-tall)*ratio,wide*ratio,tall*ratio)
 const time=u('time'),draw=t=>{gl.uniform1f(time,t);gl.drawArrays(gl.TRIANGLES,0,3)}
 return draw
}

async function wearMoment(id){
 const r=map[id]
 if(!r||document.querySelector('dialog[open]'))return
 const d=document.createElement('dialog'),still=matchMedia('(prefers-reduced-motion: reduce)').matches
 d.className='moment';d.setAttribute('aria-label','Wearing '+r[0]+' by '+r[1]);d.tabIndex=-1;d.autofocus=true
 d.innerHTML=`<canvas aria-hidden=true></canvas><div class="momentText${r[0].length>22?' long':''}"><h2>${esc(r[0])}</h2><p>${esc(wearLine(id))}</p></div>
 <div class=momentEnd><button data-undo>Undo</button><button data-done>Close</button></div>`
 let frame=0
 // Fade out, then leave. The whole screen closes it, so it never holds anyone up.
 const leave=()=>{if(d.classList.contains('closing'))return;d.classList.add('closing');setTimeout(()=>d.close(),still?0:450)}
 d.querySelector('[data-undo]').onclick=e=>{e.stopPropagation();d.close();logWear(id);if(detail)render()}
 d.onclick=leave
 d.oncancel=e=>{e.preventDefault();leave()}
 d.onclose=()=>{cancelAnimationFrame(frame);d.remove()}
 document.body.append(d);d.showModal();d.focus({preventScroll:true})
 try{
  const image=await filmPhoto(id)
  if(!d.isConnected)return image?.close()
  const canvas=d.querySelector('canvas'),draw=film(canvas,image),start=performance.now()
  image?.close();canvas.film=draw;d.classList.add('lit')
  const step=now=>{const t=(now-start)/1000;draw(t);if(t<9&&d.isConnected&&!canvas.held)frame=requestAnimationFrame(step)}
  still?draw(30):step(start)
 }catch{d.classList.add('lit');issue('Wear moment')} // The name and line still show on black.
}
// The cut-out bottle, or null for scents with no usable photo. Never waits long.
async function filmPhoto(id){
 const img=new Image()
 img.src='/bottle/'+id+'/768?v='+(revisions[id]||0)
 const late=new Promise(r=>setTimeout(r,2500))
 if(!await Promise.race([img.decode().then(()=>true,()=>false),late]))return null
 return await Promise.race([cutOut(img),late])||null
}

// Which stage today's scent is in. Wears logged before this existed have no time.
function wearingNow(now=Date.now()){
 const w=state.wears.find(x=>x.day===localDay()&&map[x.id])
 if(!w)return null
 const hours=Number.isFinite(w.at)?(now-w.at)/3600000:-1
 const story=hours>=0?wearStory(map[w.id]).filter(x=>hours>=stageHours[x.i]).at(-1):null
 return {id:w.id,line:story?wearVerbs[story.i]+' '+listed(story.notes):wearLine(w.id)}
}
let choosingAnother=false
function wearingCard(){
 const w=choosingAnother?null:wearingNow()
 if(!w)return ''
 const r=map[w.id]
 return `<section id=rotation class=wearing><div class=row><small>Today</small><button class=link onclick="choosingAnother=true;rotationIndex=0;updateRotation()">Wear another</button></div>
 <h2>On you now</h2><button class=rotpick onclick="openItem('${w.id}')">${bottleImage(w.id,r)}<span>${scentRef(r)}<p>${esc(w.line)}</p></span></button></section>`
}
