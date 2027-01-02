// The wear moment: what someone sees after they add a scent or log today's, and the quiet
// "On you now" card that Home shows for the rest of the day.
// It should feel like closing a good journal. No points, no confetti, no streaks.

// Rough hours after spraying at which a scent usually reaches each stage. Skin and
// strength change this, so the screen never gives exact times.
const stageHours=[0,.5,4]
const wearVerbs=['Opening with','At its heart','Settled into']
const ordinals=['','First','Second','Third','Fourth','Fifth','Sixth','Seventh','Eighth','Ninth','Tenth']
const nth=n=>ordinals[n]||n+(n%100>10&&n%100<14?'th':['th','st','nd','rd'][n%10]||'th')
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
// A small film shot, lit in one shader. Catalog photos were taken in a white studio,
// so white in the photo means "the light behind shows here". Multiplying the photo by
// this room's light puts the room inside the glass, the way it would really look.
// No light moves across the bottle. The photo is flat, and that would give it away.
const filmVertex='attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'
const filmLight=`precision highp float;
uniform vec2 size;uniform vec4 box;uniform vec2 foot;uniform float time,has;uniform vec3 tone;uniform sampler2D photo,form;
uniform float spread;
float ease(float a,float b){float x=clamp((time-a)/(b-a),0.,1.);return x*x*x*(x*(x*6.-15.)+10.);}
float grain(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// The light behind starts off to the left and drifts in. The glass, the shadow and the
// surface all read it from here, so they change together.
float drift(){return -.62*(1.-ease(0.,5.2))*has+.06*has;}
// The wall behind, lit by one wide soft source just above the surface.
vec3 wall(vec2 p){
 vec2 c=vec2(box.x+box.z*.5+drift()*box.w*.8,box.y+box.w*mix(.94,.60,has)),d=(p-c)/vec2(box.w*mix(.95,.58,has)*spread,box.w*mix(.42,.62,has));
 float r=dot(d,d),up=ease(.1,3.2);
 vec3 hot=mix(tone,vec3(dot(tone,vec3(.33))),.30);
 return up*(hot*.66*exp(-r*2.2)+tone*.085*exp(-r*.7))+tone*.003;
}
vec4 bottle(vec2 uv){return uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.?vec4(0.):texture2D(photo,uv);}
// The bottle in this room. Bright glass fills with light first, then the rest follows,
// so it comes up like a dimmer instead of being uncovered.
vec3 lit(vec2 uv,vec4 b){
 vec3 c=pow(b.rgb,vec3(2.2));
 vec2 p=box.xy+uv*box.zw;
 float front=ease(1.5,4.6);
 float l=dot(c,vec3(.25,.6,.15));
 float glow=pow(clamp(l,0.,1.),2.4);
 vec3 behind=wall(p)*c*mix(glow,1.,front);
 // A little soft light from the front keeps labels readable. It has the room's color.
 vec3 room=mix(vec3(1.),tone/max(max(tone.r,tone.g),tone.b),.45);
 float soft=mix(.75,1.,smoothstep(1.,.35,uv.y));
 return behind*1.05+c*room*front*.17*soft;
}
float lift(float x){return texture2D(form,vec2(clamp(x,0.,1.),.5)).g*.12;}
void main(){
 vec2 p=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y);
 // A very slow move toward the bottle.
 float push=mix(1.05,1.,1.-exp(-time*.38));
 vec2 mid=vec2(box.x+box.z*.5,box.y+box.w*.62);p=(p-mid)*push+mid;
 float h=box.w,ground=box.y+h;
 vec2 uv=(p-box.xy)/box.zw;
 // The surface runs back behind the bottle and out of focus.
 float horizon=ground-h*.115,floorMask=smoothstep(-.040,.040,(p.y-horizon)/h);
 float deep=max(0.,p.y-horizon)/h;
 vec2 m=vec2(p.x,2.*horizon-p.y);
 vec3 sheen=(wall(m)*.6+wall(m+vec2(h*.12,-h*.10))*.2+wall(m-vec2(h*.12,h*.10))*.2);
 vec3 o=mix(wall(p),sheen*.40*exp(-deep*3.1),floorMask);
 if(has>.5){
  float base=ground-lift(uv.x)*h,below=(p.y-base)/h;
  // Lit from behind, the bottle's shadow falls toward us and spreads.
  float spread=.022+max(0.,below)*.42,x=uv.x-(foot.x+foot.y)*.5+drift()*max(0.,below)*.9*h/box.z,edge=(foot.y-foot.x)*.5*box.z/h;
  float across=smoothstep(edge+spread,edge-spread*1.4,abs(x)*box.z/h);
  float shade=across*exp(-max(0.,below)*2.0)*smoothstep(-.055,.004,below);
  o*=1.-.80*shade;
  if(below>0.){
   // The reflection starts at the curve of the base, column by column, and
   // softens quickly, because polished stone is not a mirror.
   vec4 sum=vec4(0.);
   for(int i=0;i<20;i++){
    float n=float(i)+.5,a=n*2.39996+grain(gl_FragCoord.xy)*6.283;
    vec2 k=vec2(cos(a),sin(a)*2.2)*sqrt(n/20.)*(.003+below*.11);
    vec2 q=vec2(uv.x+k.x*h/box.z,1.-lift(uv.x)-below+k.y);
    vec4 b=bottle(q);sum+=vec4(lit(q,b)*b.a,b.a);
   }
   sum/=20.;
   float see=.42*exp(-below*6.5);
   o=mix(o,o*.55+sum.rgb*.9,see*sum.a*1.6);
   // The dark line where it touches.
   o*=1.-.75*across*exp(-below*55.);
  }
  vec4 b=bottle(uv);
  o=mix(o,lit(uv,b),b.a);
 }
 vec2 v=gl_FragCoord.xy/size-.5;o*=1.-dot(v,v)*.8;
 o=o*(1.+o*.25)/(1.+o*.55);
 o=pow(max(o,0.),vec3(1./2.2));
 o+=(grain(gl_FragCoord.xy+floor(time*24.)*17.)-.5)*(.016+.016*o.g);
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
  const a=Math.max(0,Math.min(1,(soft[(i-3)/4]-.34)/.36));d[i]=Math.round(a*a*(3-2*a)*255)
  if(d[i]>128){const n=(i-3)/4,x=n%w,y=(n-x)/w;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
 }
 if(x1-x0<20||y1-y0<20)return null
 g.putImageData(data,0,0)
 const cw=x1-x0+1,ch=y1-y0+1,plate=document.createElement('canvas');plate.width=cw;plate.height=ch
 plate.getContext('2d',{willReadFrequently:true}).drawImage(c,x0,y0,cw,ch,0,0,cw,ch)
 // How far the base curves up in each column, so a round bottle gets a round
 // reflection. Columns that hang well above the surface, like a heel's arch, don't count.
 const n=64,form=new Uint8Array(n*4),px=plate.getContext('2d').getImageData(0,0,cw,ch).data
 let lift=Array.from({length:n},(_,i)=>{
  const x=Math.min(cw-1,Math.round((i+.5)/n*cw));let y=ch-1
  while(y>ch*.88&&px[(y*cw+x)*4+3]<128)y--
  return y>ch*.88?(ch-1-y)/ch:0
 })
 // Where it actually touches, which can be much narrower than the bottle.
 const touching=lift.map((_,i)=>i).filter(i=>{const x=Math.min(cw-1,Math.round((i+.5)/n*cw));for(let y=ch-1;y>ch*.955;y--)if(px[(y*cw+x)*4+3]>=128)return true})
 const foot=touching.length?[touching[0]/n,(touching.at(-1)+1)/n]:[0,1]
 for(let pass=0;pass<2;pass++)lift=lift.map((v,i)=>((lift[i-1]??v)+v+(lift[i+1]??v))/3)
 lift.forEach((v,i)=>{form[i*4+1]=Math.round(Math.min(1,v/.12)*255);form[i*4+3]=255})
 return {plate,form,n,foot}
}
// Draws until the light has settled, then stops, so it costs nothing afterward.
function film(canvas,image,{w=canvas.clientWidth,h=canvas.clientHeight,ratio=Math.min(2,devicePixelRatio||1),ground=.605,most=.45,across=.62,spread=1}={}){
 // `ground` is how far down the surface sits. `most` and `across` cap the bottle's size.
 // `spread` widens the light, for a row of bottles.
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
  texture(1,()=>gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,plates.n,1,0,gl.RGBA,gl.UNSIGNED_BYTE,plates.form))
 }
 gl.uniform1i(u('photo'),0);gl.uniform1i(u('form'),1);gl.uniform1f(u('has'),plates?1:0)
 gl.uniform3fv(u('tone'),image?filmTone(image):[.62,.44,.28])
 canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);gl.viewport(0,0,canvas.width,canvas.height)
 // The base stands at a fixed line, so every bottle lands on the same surface.
 const shapeOf=plates?plates.plate.width/plates.plate.height:.6,tall=Math.min(h*most,w*across/shapeOf),wide=tall*shapeOf
 gl.uniform1f(u('spread'),spread)
 gl.uniform2f(u('size'),canvas.width,canvas.height)
 gl.uniform4f(u('box'),(w-wide)/2*ratio,(h*ground-tall)*ratio,wide*ratio,tall*ratio)
 gl.uniform2fv(u('foot'),plates?plates.foot:[0,1])
 const time=u('time'),draw=t=>{gl.uniform1f(time,t);gl.drawArrays(gl.TRIANGLES,0,3)}
 return draw
}

// ---------- The sound ----------
// A soft ding, like a fingertip on a crystal bottle. It is made here, so there is no
// recording to license or download.
function dingInto(ctx,start=ctx.currentTime){
 const out=ctx.createGain(),soft=ctx.createBiquadFilter(),room=ctx.createConvolver(),wet=ctx.createGain()
 // Takes the sharp edge off, so it reads as glass and not as an alert.
 soft.type='lowpass';soft.frequency.value=5200;soft.Q.value=.3
 const rate=ctx.sampleRate,tail=ctx.createBuffer(2,rate*1.8,rate)
 for(let c=0;c<2;c++){const d=tail.getChannelData(c);let last=0;for(let i=0;i<d.length;i++){last+=.45*((Math.random()*2-1)-last);d[i]=last*Math.pow(1-i/d.length,3)}}
 room.buffer=tail;wet.gain.value=.22
 // [pitch, loudness, ring in seconds]. The upper tones sit off the scale and die
 // first, which is what makes struck glass sound like glass. The pair at the main
 // pitch drifts very slightly for a gentle shimmer.
 for(const [pitch,level,ring] of [[523.3,.13,.75],[1046.5,.50,1.15],[1048,.16,1.3],[2093,.09,.55],[2884,.075,.30],[5655,.022,.10]]){
  const tone=ctx.createOscillator(),gain=ctx.createGain()
  tone.frequency.value=pitch
  gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(level,start+.004);gain.gain.setTargetAtTime(0,start+.004,ring/2.2)
  tone.connect(gain).connect(soft);tone.start(start);tone.stop(start+4.5)
 }
 soft.connect(out);soft.connect(room).connect(wet).connect(out)
 out.gain.value=.34;out.connect(ctx.destination)
 return out
}
// Call this straight from a tap. iPhones refuse sound that starts any later.
function openSound(){
 const Sound=globalThis.AudioContext||globalThis.webkitAudioContext
 if(!Sound||local.get('sound')==='no')return null
 try{
  // Mix with their music, and stay quiet when the phone is on silent.
  if(navigator.audioSession)navigator.audioSession.type='ambient'
  const ctx=new Sound();ctx.resume?.()?.catch(()=>{})
  let out,done
  return {
   play(){try{out??=dingInto(ctx,ctx.currentTime+.02)}catch{}},
   stop(){
    if(done)return
    done=true
    out?.gain.setTargetAtTime(0,ctx.currentTime,.14)
    setTimeout(()=>ctx.close().catch(()=>{}),out?700:0)
   }
  }
 }catch{return null}
}
function toggleSound(button){
 const on=button.getAttribute('aria-checked')!=='true'
 local.put('sound',on?'yes':'no')
 button.setAttribute('aria-checked',String(on))
}

// ---------- The card people share ----------
const momentDate=()=>new Date().toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'})
// The finished shot at story size, with the same words. Made only when asked for.
async function drawMoment(r,image,date){
 await document.fonts?.ready
 const W=1080,H=1920,shot=document.createElement('canvas'),c=document.createElement('canvas'),g=c.getContext('2d')
 c.width=W;c.height=H;g.fillStyle='#050506';g.fillRect(0,0,W,H)
 film(shot,image,{w:390,h:390*H/W,ratio:W/390})(30)
 if(shot.width===W)g.drawImage(shot,0,0)
 shot.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext()
 drawMark(g,80,96,.8,'#f7f2ea')
 g.fillStyle='#f7f2ea';g.textBaseline='alphabetic'
 const font=(size,weight)=>{g.font=weight+' '+size+'px DM, system-ui, sans-serif';if('letterSpacing' in g)g.letterSpacing=(weight>500?-.043:-.015)*size+'px'}
 // Two lines at most, smaller when the name is long.
 let size=128,lines
 for(;;size-=6){
  font(size,570)
  const wrap=room=>r[0].split(' ').reduce((all,word)=>{const next=all.length?all.at(-1)+' '+word:word;if(all.length&&g.measureText(next).width<=room)all[all.length-1]=next;else all.push(word);return all},[])
  lines=wrap(W-160)
  // Even out the lines, so a short last word is never left alone.
  for(let room=W-180;room>300;room-=20){const tighter=wrap(room);if(tighter.length>lines.length||tighter.some(l=>g.measureText(l).width>room))break;lines=tighter}
  if(size<=56||lines.length<3&&lines.every(l=>g.measureText(l).width<=W-160))break
 }
 lines.slice(0,3).forEach((l,i,all)=>g.fillText(l,76,1652-(all.length-1-i)*size*1.08))
 const fit=(text,y,from,color)=>{let s=from;font(s,450);while(g.measureText(text).width>W-160&&s>26)font(s-=2,450);g.fillStyle=color;g.fillText(text,80,y)}
 fit(r[1],1742,46,'#f7f2ea');fit(date,1804,40,'#f7f2eaa6')
 return c
}

// `added` is true when the scent has just joined the shelf.
async function wearMoment(id,added=false){
 const r=map[id]
 if(!r||document.querySelector('dialog[open]'))return
 const sound=openSound(),date=momentDate()
 const d=document.createElement('dialog'),still=matchMedia('(prefers-reduced-motion: reduce)').matches
 d.className='moment';d.setAttribute('aria-label',(added?'Added ':'Wearing ')+r[0]+' by '+r[1]);d.tabIndex=-1;d.autofocus=true
 d.innerHTML=`<canvas aria-hidden=true></canvas><div class="momentText${r[0].length>18?' long':''}"><h2>${esc(r[0])}</h2><p>${esc(r[1])}</p><p class=when>${esc(date)}</p></div>
 <div class=momentEnd><button data-share>Share</button><button data-done>Close</button></div>`
 let frame=0,image=null,card,rest
 // Fade out, then leave. The whole screen closes it, so it never holds anyone up.
 const leave=()=>{clearTimeout(rest);if(d.classList.contains('closing'))return;d.classList.add('closing');sound?.stop();setTimeout(()=>d.close(),still?0:450)}
 const share=d.querySelector('[data-share]')
 share.onclick=async e=>{
  e.stopPropagation()
  if(share.disabled)return
  clearTimeout(rest) // Someone who shares decides when it closes.
  share.disabled=true
  try{
   // Kept, so a second tap shares at once if the phone wanted a fresh one.
   card??=new File([await new Promise(async(done,fail)=>{try{(await drawMoment(r,image,date)).toBlob(b=>b?done(b):fail(Error('Card')),'image/jpeg',.93)}catch(x){fail(x)}})],r[0].replace(/[^\p{L}\p{N} ._-]/gu,'').trim()+' KOLONE.jpg',{type:'image/jpeg'})
   if(navigator.canShare?.({files:[card]}))await navigator.share({files:[card]})
   else{
    const url=URL.createObjectURL(card),link=document.createElement('a')
    link.href=url;link.download=card.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);share.textContent='Saved'
   }
  }catch(error){
   if(error.name==='NotAllowedError')share.textContent='Tap to share'
   else if(error.name!=='AbortError'){share.textContent='Try again';issue('Share card')}
  }finally{share.disabled=false}
 }
 d.onclick=leave
 d.oncancel=e=>{e.preventDefault();leave()}
 d.onclose=()=>{clearTimeout(rest);cancelAnimationFrame(frame);sound?.stop();image?.close();image=null;d.remove()}
 document.body.append(d);d.showModal();markPaged();d.focus({preventScroll:true})
 try{
  const cut=await filmPhoto(id)
  if(!d.isConnected)return cut?.close()
  image=cut
  const canvas=d.querySelector('canvas'),text=d.querySelector('.momentText').offsetTop/d.clientHeight,
   // A long name on a small phone reaches higher, so the bottle stands above it.
   ground=Math.max(.3,Math.min(.605,text-.035)),draw=film(canvas,image,{ground,most:Math.min(.45,ground-.115)}),start=performance.now()
  canvas.film=draw;d.classList.add('lit');sound?.play()
  const step=now=>{const t=(now-start)/1000*1.8;draw(t);if(t<9&&d.isConnected&&!canvas.held)frame=requestAnimationFrame(step)}
  still?draw(30):step(start)
 }catch{d.classList.add('lit');issue('Wear moment')} // The words still show on black.
 // It is a nod, not a stop. It leaves by itself, so nobody has to close it.
 if(d.isConnected)rest=setTimeout(()=>{if(!card&&!share.disabled&&!d.querySelector('canvas').held)leave()},4200)
}
// The cut-out bottle, or null for scents with no usable photo. Never waits long.
async function filmPhoto(id){
 const img=new Image()
 img.src='/bottle/'+id+'/768?v='+(revisions[id]||0)
 const late=new Promise(r=>setTimeout(r,2500))
 const loads=()=>Promise.race([img.decode().then(()=>true,()=>false),late])
 if(!await loads()){
  if(!map[id])return null
  img.src=drawnBottle(map[id])
  if(!await loads())return null
 }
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
function wearingCard(){
 const w=wearingNow()
 if(!w)return ''
 const r=map[w.id]
 // The evening question sits in this card, so one bottle never fills two.
 return `<section id=rotation class=wearing>${wearPhoto(w.id)}<div class=wearTop><h2>On you now</h2></div>
 <div class=wearBody><button class=wearName onclick="openItem('${w.id}')">${brandRef(r[1])}${scentTitle(r[0],r[1])}<p>${esc(w.line)}</p></button>${wearAsks()?`<div class=wearAsk role=group aria-label="How was ${esc(r[0])}?"><p>How was it?</p>${feelingButtons(openCheckin())}</div>`:''}
 <div class="duo wearLinks"><button class=chip onclick="openLogger()">Wear another</button><button class=chip onclick="openScentMap(['${w.id}'])">Mark on skin</button><button class=chip onclick="logWear('${w.id}','${localDay()}')">Undo</button></div>${askLine()}</div></section>`
}
