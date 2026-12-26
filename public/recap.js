// The monthly recap card. It is drawn on this device and never uploaded. It uses
// colors made from accords instead of bottle photos or logos, because people will
// post it publicly and those images belong to other companies.
const recapTypes=[
 [/\boud\b|leather|tobacco|smoky|animalic/,'Night Owl',['#3b2417','#a4572b','#d9a066']],
 [/vanilla|sweet|caramel|cacao|honey|almond|coconut/,'Sweet Tooth',['#5b3422','#e0a878','#f7dfc1']],
 [/amber|warm spicy|cinnamon|balsamic/,'Golden Hour',['#5a2a12','#d9822b','#f6c667']],
 [/citrus|tropical/,'Sun Chaser',['#e8a317','#f7d64a','#fff0b3']],
 [/aquatic|marine|ozonic|salty/,'Ocean Soul',['#0b3a5b','#2f8fc4','#a9e0f2']],
 [/floral|rose|tuberose|iris|violet/,'Garden Party',['#7a2f55','#e58fb1','#fbd9e4']],
 [/fruity|cherry/,'Fruit Stand',['#7d1f3a','#e8596b','#ffc0a1']],
 [/woody|patchouli|earthy|mossy|conifer/,'Forest Walker',['#23382b','#5f8a5a','#c9b98a']],
 [/green|aromatic|fresh|lavender|herbal|soapy/,'Fresh Air',['#1f5a4a','#6fbf9c','#d8f3e2']],
 [/powdery|musky/,'Soft Focus',['#5d5470','#b9aecb','#ece6f2']]
]
// This month once there are three wears to talk about, otherwise the last one.
function recapData(now=new Date()){
 const pick=date=>{
  const key=localDay(date).slice(0,7),wears=state.wears.filter(w=>w.day.startsWith(key))
  return {wears,month:date.toLocaleString('en',{month:'long',year:'numeric'})}
 }
 const current=pick(now),last=pick(new Date(now.getFullYear(),now.getMonth()-1,1))
 const {wears,month}=current.wears.length>=3?current:last
 if(wears.length<3)return null
 const top=ranking(wears.map(w=>w.id))[0],row=map[top[0]]||[wears.find(w=>w.id===top[0]).name,'']
 const accords=ranking(wears.flatMap(w=>map[w.id]?.[7].slice(0,3)||[])).slice(0,3).map(x=>x[0])
 const [,type,colors]=recapTypes.find(([rx])=>rx.test(accords[0]||''))||recapTypes[8]
 return {now:wears===current.wears,month,type,colors,accords,top:row[0],house:row[1],times:top[1],wears:wears.length,scents:new Set(wears.map(w=>w.id)).size,loved:wears.filter(w=>w.feel===1).length}
}
const recapButton=()=>recapData()?`<button class="chip wide" onclick="openRecap()">See my month</button>`:''
// The KOLONE mark from the header, for pictures people share.
function drawMark(g,x,y,scale,color='#fff'){
 const logo=document.querySelector('header .logo')
 if(!logo)return
 g.save();g.translate(x,y);g.scale(scale,scale);g.strokeStyle=g.fillStyle=color;g.lineWidth=8
 for(const p of logo.querySelectorAll('path')){const path=new Path2D(p.getAttribute('d'));p.getAttribute('fill')==='currentColor'?g.fill(path):g.stroke(path)}
 g.beginPath();g.roundRect(173,21,39,35,11);g.stroke();g.restore()
}
async function drawRecap(d){
 await document.fonts?.ready
 const c=document.createElement('canvas'),g=c.getContext('2d');c.width=1080;c.height=1920
 g.fillStyle='#0b1016';g.fillRect(0,0,1080,1920)
 // Three soft lights stand for the top accords.
 for(const [i,[x,y,r]] of [[250,560,620],[900,840,560],[420,1240,640]].entries()){
  const light=g.createRadialGradient(x,y,0,x,y,r);light.addColorStop(0,d.colors[i]+'e6');light.addColorStop(1,d.colors[i]+'00')
  g.fillStyle=light;g.fillRect(0,0,1080,1920)
 }
 const shade=g.createLinearGradient(0,900,0,1920);shade.addColorStop(0,'#0b101600');shade.addColorStop(.75,'#0b1016f2')
 g.fillStyle=shade;g.fillRect(0,900,1080,1020)
 const font=(size,weight=500)=>{g.font=weight+' '+size+'px DM, system-ui, sans-serif'}
 // Shrink long names until they fit on the card.
 const line=(text,x,y,size,weight=600,color='#fff')=>{font(size,weight);while(g.measureText(text).width>990-x&&size>30)font(size-=4,weight);g.fillStyle=color;g.fillText(text,x,y)}
 drawMark(g,90,150,1.05)
 const quiet='#ffffffb8'
 line(d.month,90,330,44,500,quiet)
 line('My scent type',90,1060,54,500,quiet);line(d.type,90,1190,132,650)
 line('Most worn',90,1330,40,500,quiet);line(d.top,90,1410,76,650);line([d.house,d.times+(d.times===1?' wear':' wears')].filter(Boolean).join(' · '),90,1470,40,500,quiet)
 const stats=[[d.wears,'wears'],[d.scents,d.scents===1?'scent':'scents'],...d.loved?[[d.loved,'loved']]:[]]
 stats.forEach(([n,text],i)=>{line(String(n),90+i*300,1650,92,650);line(text,90+i*300,1700,38,500,quiet)})
 line(d.accords.join('  ·  '),90,1810,40,500,quiet)
 return c
}
// The same colors on Profile, as a poster that opens the page.
const recapSky=d=>`<span class=recapSky aria-hidden=true>${d.colors.map(c=>`<i style="--light:${c}"></i>`).join('')}</span>`
const monthPoster=d=>`<button class="monthCard monthPoster" onclick="openRecap()">${recapSky(d)}<span id=reportTitle>${esc(d.month)}</span><strong>${esc(d.type)}</strong><span>${d.wears} wears · ${d.scents} ${d.scents===1?'scent':'scents'} ${icon('right',19)}</span></button>`
// Their month as a whole screen of color, made from the accords they wore. The picture
// people share is drawn behind it, ready by the time they reach the button.
function openRecap(){
 const data=recapData();if(!data||document.querySelector('dialog[open]'))return
 const id=map&&Object.values(map).find(r=>r[0]===data.top&&r[1]===data.house)?.[8]
 const d=sheet(data.month,`${recapSky(data)}
 <div class=recapWords><p>Your scent type</p><h3>${esc(data.type)}</h3>
 <p>Most worn</p><button type=button class=recapTop ${id?'':'disabled'}><strong>${esc(data.top)}</strong><span>${esc([data.house&&tidyName(data.house),data.times+(data.times===1?' wear':' wears')].filter(Boolean).join(' · '))}</span></button>
 <div class=recapStats>${[[data.wears,'wears'],[data.scents,data.scents===1?'scent':'scents'],...data.loved?[[data.loved,'loved']]:[]].map(([n,text])=>`<span><b>${n}</b>${text}</span>`).join('')}</div>
 <p class=recapAccords>${esc(data.accords.join(' · '))}</p></div><button type=button class="pill wide" data-share>Share my month</button>`,'page')
 d.classList.add('recap')
 d.querySelector('.recapTop').onclick=()=>{d.close();openItem(id)}
 const ready=drawRecap(data).then(c=>new Promise((done,fail)=>c.toBlob(b=>b?done(new File([b],'KOLONE '+data.month+'.png',{type:'image/png'})):fail(Error('Card')),'image/png')))
 ready.catch(()=>issue('Recap'))
 const share=d.querySelector('[data-share]')
 share.onclick=async()=>{
  if(share.disabled)return
  share.disabled=true
  try{
   const file=await ready
   // The phone's share menu can save the picture too. Without one, download it.
   if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file]})
   else{
    const url=URL.createObjectURL(file),link=document.createElement('a')
    link.href=url;link.download=file.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);share.textContent='Saved'
   }
  }catch(error){if(error.name==='NotAllowedError')share.textContent='Tap to share';else if(error.name!=='AbortError')message('Could not make your picture')}
  finally{share.disabled=false}
 }
}
