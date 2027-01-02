const fs=require('fs'),assert=require('assert'),vm=require('vm')
const read=k=>JSON.parse(fs.readFileSync((k.startsWith('data/')?'.compiled/':'public/')+k))
const shards=Array.from({length:128},(_,i)=>read('data/'+i+'.json'))
const model=fs.readFileSync('public/frequency.js','utf8')+'\n'+fs.readFileSync('public/model.js','utf8')+'\n'+fs.readFileSync('public/stock.js','utf8')
let response
const ctx={importScripts(){},fetch:async k=>({json:async()=>read(k)}),postMessage:d=>response=d}
vm.createContext(ctx);vm.runInContext(model+'\n'+fs.readFileSync('public/search.js','utf8'),ctx)
const [words,items]=read('data/index.json')
const row=id=>shards[Number(id)%128][id]
for(let [id,name,b,y,g,a,n,p] of items){
 const r=row(id)
 assert(r&&r[0]===name&&r[1]===words[b]&&r[9]===g&&r[8]===id)
 assert.deepStrictEqual(r[7],a.map(i=>words[i]))
 assert.deepStrictEqual(Array.from(ctx.notesOf(r)),n.map(i=>words[i]))
 assert(ctx.seasonOf(r).length<=2)
 assert(!r[2]||/^(1[7-9]|20)\d\d$/.test(r[2]),r[2])
 assert(!/\p{L}\?\p{L}/u.test(r[6])||r[6].includes('(Pr?Se)'),'A letter was lost from '+r[6])
}
console.log('Validated records:',items.length)
async function ask(m){await ctx.onmessage({data:{mode:'search',custom:[],q:'',start:0,...m}});assert(!response.error);return response}
;(async()=>{
 const houses=await ask({mode:'brands'})
 assert.equal(houses.out.length,new Set(items.map(r=>r[2])).size)
 const dip=await ask({mode:'house',house:'Diptyque'})
 assert.equal(dip.out.length,houses.out.find(v=>v[0]==='Diptyque')[1])
 assert(dip.notes.length===4&&dip.noses.length&&dip.out.every(r=>r[1]==='Diptyque'))
 const studio=vm.createContext({state:{Shelf:['472']},map:{472:row('472')}})
 vm.runInContext(model+'\n'+fs.readFileSync('public/studio.js','utf8'),studio)
 assert.equal(studio.shelfCheck(row('6458')).closest,'472')
 assert(!studio.shelfCheck(row('472')).closest)
 console.log('Checked brands and shelf comparison',houses.out.length)
 // Supermarket and drugstore brands step back in suggestions, unless someone owns one.
 {
  const everyday=vm.runInContext('everydayHouses',ctx),known=new Set(houses.out.map(v=>v[0]))
  for(const name of everyday)assert(known.has(name),'Unknown everyday brand '+name)
  const accords=['woody','citrus','aromatic','sweet','fresh spicy','warm spicy','vanilla','musky','aquatic','floral','amber','powdery']
  const count=async shelf=>{
   let n=0
   for(const a of accords)for(const b of accords)if(a<b){
    const d=await ask({mode:'taste',taste:{weights:[['a'+a,2],['a'+b,1.4]],prefs:[a,b]},shelf,hidden:[],exclude:shelf})
    n+=d.out.filter(x=>everyday.has(x.r[1])).length
   }
   return n
  }
  const names=[...everyday],after=await count([])
  // One bottle from each of these brands lifts the rule, which shows it is the rule at work.
  const lifted=await count(names.map(name=>items.find(i=>words[i[2]]===name)[0]))
  console.log('Everyday brands in 66 sets of picks',after,'and when owned',lifted)
  assert(after===0)
 }
 const exact=await ask({q:'rose',exactNote:'rose'});assert(exact.out.length===30&&exact.out.every(r=>ctx.notesOf(row(r[8])).includes('rose')))
 // A note filters by what a scent is made with, never by its name.
 const mango=await ask({exactNote:'mango'}),named=await ask({q:'mango'})
 assert(mango.count>30&&mango.out.every(r=>ctx.notesOf(row(r[8])).includes('mango'))&&named.note==='mango'&&named.count>=mango.count)
 const both=await ask({q:'creed',exactNote:'rose'});assert(both.count>0&&both.out.every(r=>/creed/i.test(r[1]+r[0].replace(/\W/g,''))&&ctx.notesOf(row(r[8])).some(n=>/rose/.test(n))))
 // Every brand's whole line can be looked up. The rare part of it is never offered as a pick.
 {
  const rare=new Set(items.filter(i=>i[10]).map(i=>i[0]))
  assert(items.length>95000&&rare.size>30000&&items.length-rare.size>55000)
  const seen=new Set();for(const i of items){const k=[words[i[2]],i[1],i[3],i[0]].join('|');assert(!seen.has(i[0]),k);seen.add(i[0])}
  for(const [q,want] of [['le labo gaiac 10','Gaiac 10 Tokyo'],['chanel allure eau de parfum','Allure Eau de Parfum'],['serge lutens datura noir','Datura Noir'],['myslf mylk','MYSLF MYLK']])assert((await ask({q})).out.some(r=>r[0].toLowerCase()===want.toLowerCase()),q)
  const [id]=[...rare],own=row(id)
  assert((await ask({q:own[0]+' '+own[1]})).out.some(r=>r[8]===id))
  for(const taste of [{loves:['nvanilla'],support:1},{loves:['nagarwood (oud)','arose'],support:3}])for(let day=20000;day<20008;day++)
   for(const pick of (await ask({mode:'daily',taste,day,exclude:[],shelf:[]})).out)assert(!rare.has(pick),row(pick)[0])
  for(const x of (await ask({mode:'find',want:['vanilla'],taste:{},exclude:[]})).out)assert(!rare.has(x.r[8]))
 }
 // One house, one name.
 {
  const plain=s=>s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
  const houses=[...new Set(items.map(i=>words[i[2]]))]
  assert.equal(new Set(houses.map(plain)).size,houses.length)
 }
 // Scents known only by name can be found by it, and make no claim about how they smell.
 {
  const lines=['newest','shops'].flatMap(f=>fs.readFileSync('catalog/'+f+'.txt','utf8').split('\n')).filter(l=>/^\d/.test(l)).map(l=>l.split('\t'))
  assert(lines.length>1000&&lines.every(l=>l.length>2&&l.length<9&&l.slice(0,3).every(Boolean)&&/^(\d{4})?$/.test(l[3]||'')&&/^(men|women|unisex)?$/.test(l[4]||'')))
  assert.equal(new Set(lines.map(l=>l[0])).size,lines.length)
  // Ours are twelve digits, so the app never asks Fragrantica for a photo of them.
  assert(lines.every(([id])=>id.length<10||/^8\d{11}$/.test(id)))
  // Their photos come from shop pages instead. A few have none yet.
  const pages=read('data/shop-pages.json')
  assert(items.filter(r=>r[0].length===12&&!pages[r[0]]?.length).length<10)
  assert(Object.entries(pages).every(([id,list])=>row(id)&&list.length<4&&list.every(v=>/^([a-z\d-]+\.)+[a-z]{2,}\/\S+$/.test(v))))
  const [id,name,brand]=lines.find(([id])=>!ctx.notesOf(row(id)).length)
  assert((await ask({q:name+' '+brand})).out.some(r=>r[8]===id))
  assert.deepEqual([...ctx.seasonOf(row(id))],[])
  assert((await ask({q:'pineward'})).count>40)
 }
 // The way people really type: slips, short names, strengths and joined words.
 {
  const plain=vm.runInContext('clean',ctx),first=async q=>{const d=await ask({q});return d.out.length?[...d.out[0].slice(0,2).map(plain),!!d.fixed].join():''}
  for(const [q,name,house,fixed=false] of [['sauvge','sauvage','dior',true],['savage dior','sauvage','dior',true],['bacarat rouge','baccaratrouge540','maisonfranciskurkdjian',true],['ysl black opium','blackopium','yvessaintlaurent'],['dior sauvage edp','sauvageeaudeparfum','dior'],['poison dior','poison','dior'],['tf oud wood','oudwood','tomford'],['chanel number 5','chanelno5eaudeparfum','chanel'],['br540','baccaratrouge540','maisonfranciskurkdjian'],['one million','1million','pacorabanne'],['creed adventus','aventus','creed',true]])assert.equal(await first(q),[name,house,fixed].join(),q)
  // What is spelled right, or is a note, is left as it was typed. So is nonsense.
  for(const q of ['vanilla rose','creed','chan','oud','sauvage elixir'])assert(!(await ask({q})).fixed,q)
  assert.equal((await ask({q:'zzqqxx'})).count,0)
  // A filter that leaves nothing is no reason to change the words.
  assert(!(await ask({q:'aventus',gender:'women',season:'Winter',family:'coconut'})).fixed)
  const all=await ask({q:'sauvge'}),men=await ask({q:'sauvge',gender:'men'}),next=await ask({q:'savage',start:30});assert(men.fixed==='sauvage'&&men.count<all.count&&!next.fixed)
 }
 const a=await ask({q:'creed aventus',gender:'men'}),id=a.out[0][8]
 assert.equal(row(id)[0],'Aventus')
 const b=await ask({season:'Summer',gender:'unisex',family:'citrus'})
 assert(b.out.length===30&&b.out.every(r=>r[9]==='unisex'&&r[7].includes('citrus')&&ctx.seasonOf(row(r[8])).includes('Summer')))
 const c=await ask({mode:'similar',seed:[row(id)],exclude:[id],prefs:[]})
 assert(c.out.length===6&&c.out.every(x=>x.r[8]!==id&&x.shared.length>=2))
 // Two scents of one perfumer are more alike than their notes tell, and so are two for the same people.
 {
  const seed=row('2145')||row(id),{out}=await ask({mode:'similar',seed:[seed],exclude:[seed[8]]}),flip={men:'women',women:'men'}[seed[9]]
  assert(out.length===6&&(!flip||out.filter(x=>x.r[9]===flip).length<2))
 }
 console.log('Matches:',c.out[0].r[0],c.out[0].shared.slice(0,3))
 assert.equal((await ask({start:30})).out.length,30)
})()
const notesCtx=vm.createContext({esc:String})
const iconCode=fs.readFileSync("public/identity.js","utf8").split("function decorateAccords")[0]+"\n"+fs.readFileSync("public/ingredients.js","utf8")
vm.runInContext(iconCode,notesCtx)
for(const i of new Set(items.flatMap(item=>item[6])))assert(notesCtx.noteTile(words[i]).includes("<svg"))

const user={Shelf:['472','6458','3865','33519'],prefs:['woody'],wears:[{id:'472',day:'2026-12-21'}],inventory:{'3865':{left:0}},rating33519:2,Samples:[]}
const rotation=vm.createContext({todayContext:()=>({}),state:user,map:Object.fromEntries(user.Shelf.map(k=>[k,row(k)]))})
vm.runInContext(['frequency','model','studio','rotation'].map(k=>fs.readFileSync('public/'+k+'.js','utf8')).join('\n'),rotation)
const picks=rotation.rotationOptions('2026-12-21')
assert.deepStrictEqual(Array.from(picks,x=>x.id),['6458','472'])
assert.equal(picks[1].days,0)
assert.equal(rotation.rotationOptions('2026-12-22')[1].days,1)
assert(rotation.editorialPenalty('33519')>rotation.editorialPenalty('472'))
assert.equal(vm.runInContext('dollars(120.5)',rotation),'$120.50')
assert.equal(JSON.parse(fs.readFileSync('public/app.webmanifest')).name,'KOLONE')
assert(fs.readFileSync('public/index.html','utf8').includes('KOLONE home'))
console.log('KOLONE rotation, inventory and branding checks passed')
const brandCtx=vm.createContext({esc:String})
vm.runInContext(fs.readFileSync('public/frequency.js','utf8')+'\n'+fs.readFileSync('public/model.js','utf8')+'\n'+fs.readFileSync('public/brand-marks.js','utf8')+'\n'+fs.readFileSync('public/marks.js','utf8'),brandCtx)
const brandFiles=vm.runInContext('houseMarks',brandCtx)
const brandNames=new Set(items.map(row=>words[row[2]]))
const sources=JSON.parse(fs.readFileSync('mark-sources.json'))
for(const [name,file] of Object.entries(brandFiles)){
 assert(brandNames.has(name)&&sources[name].startsWith('https://'))
 const data=fs.readFileSync('public/marks/'+file)
 assert(file.endsWith('.svg')?data.toString().includes('<svg'):data.toString('ascii',8,12)==='WEBP')
 assert(brandCtx.wordmark(name).includes('marks/'+file))
}
assert.equal(brandCtx.wordmark('My custom house'),'My custom house')
const example={Shelf:['1','1'],Wishlist:['1','2'],Samples:['1','2'],rating1:4,note1:'Keep',wears:[{id:'1'}]}
brandCtx.normalizeCollection(example)
assert.deepEqual([...example.Wishlist],['2'])
assert.deepEqual([...example.Samples],['2'])
assert(!brandCtx.setCollection(example,'Wishlist','1'))
assert(brandCtx.setCollection(example,'Shelf','2'))
assert.equal(example.Shelf.length,2)
assert(!example.Wishlist.length&&!example.Samples.length)
assert(!brandCtx.setCollection(example,'Wishlist','2'))
assert(brandCtx.setCollection(example,'Shelf','1'))
assert(brandCtx.setCollection(example,'Wishlist','1'))
assert(example.rating1===4&&example.note1==='Keep'&&example.wears.length===1)
console.log('Verified mark assets and ownership changes:',Object.keys(brandFiles).length)
const remoteMarks=vm.runInContext('externalMarks',brandCtx)
for(const [name,url] of Object.entries(remoteMarks)){
 assert(brandNames.has(name)&&url.startsWith('https://')&&brandCtx.markSource(name)==='/brand-art/store/'+encodeURIComponent(name))
}
const catalogMarks=vm.runInContext('catalogMarks',brandCtx)
for(const [name,[id,shape,x=50,y=50]] of Object.entries(catalogMarks)){
 assert(Number.isInteger(id)&&id>0&&(shape===undefined||shape>.1&&shape<40)&&x>=0&&x<=100&&y>=0&&y<=100,name)
 assert(!Object.hasOwn(brandFiles,name)&&brandCtx.markSource(name)==='/brand-art/'+id,name)
}
// Two brands never share one picture, which is how a brand ends up with someone else's logo.
const artwork=Object.values(catalogMarks).map(([id])=>id)
assert.equal(new Set(artwork).size,artwork.length)
// No logo may come from Fragrantica again.
assert(!/fimgs|fragrantica/i.test(fs.readFileSync('mark-sources.json','utf8')+fs.readFileSync('public/marks.js','utf8')+fs.readFileSync('public/brand-marks.js','utf8').replace(/^\/\/.*$/gm,'')))
// A mark without a stored shape is measured on the phone. Two made-up marks stand in for real ones.
vm.runInContext('catalogMarks.Trudon=[1];catalogMarks.Fragonard=[2,3]',brandCtx)
assert(brandCtx.wordmark('Trudon',true).includes('data-measure="Trudon"')&&brandCtx.cardMark('Trudon').includes('withName'))
const paper=(w,h,ink)=>{const d=new Uint8ClampedArray(w*h*4).fill(255);for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(ink(x,y))d.fill(0,(y*w+x)*4,(y*w+x)*4+3);return vm.runInContext('measureMark',brandCtx)(d,w,h)}
const strip=paper(200,200,(x,y)=>x>=20&&x<180&&y>=120&&y<150&&x%2)
assert(strip[0]>4&&strip[0]<5&&strip[2]>70&&strip[2]<85,strip)
assert.equal(paper(200,200,()=>false),null);assert.equal(paper(200,200,()=>true),null);assert.equal(paper(200,200,(x,y)=>x>50&&x<150&&y>50&&y<150),null)
assert(brandCtx.wordmark('Fragonard',true).includes('data-trim')&&brandCtx.brandRef('Fragonard').includes('data-trim'))
assert(brandCtx.wordmark('My Custom House',true).includes('>MC<'))
assert.equal(brandCtx.initials('The Harmonist'),'H')
vm.runInContext('delete catalogMarks.Trudon;delete catalogMarks.Fragonard',brandCtx)
console.log('Catalog marks and initials passed:',Object.keys(catalogMarks).length)
const titleMap=vm.runInContext('titleStyle',brandCtx)
for(const name of titleMap.keys())assert(brandNames.has(name),name)
for(const [id,title,house] of items){
 const name=words[house],r=[title,name],file=brandFiles[name]
 for(const html of [brandCtx.scentRef(r),brandCtx.scentRef(r,'','h1'),brandCtx.inlineScent(r)]){
  assert(html.includes(title)&&html.includes(brandCtx.tidyName(name)))
  assert(html.includes('data-type="'+(titleMap.get(name)||'modern')+'"'))
  if(file)assert(html.includes('marks/'+file))
  else if(!remoteMarks[name]&&!catalogMarks[name])assert(!html.includes('<img'))
 }
}
console.log('Checked all catalog titles, logo mappings and fallback labels in three layouts')
for(const name of brandNames){
 const slot=brandCtx.cardMark(name)
 assert(/class="cardMark/.test(slot)&&slot.includes(brandCtx.tidyName(name)))
 assert.equal(slot.includes('<img'),!!brandCtx.compactSource(name))
 // The name shows whenever there is no artwork, or the artwork is too square to read.
 assert.equal(!slot.includes('class=markFallback hidden'),!brandCtx.compactSource(name)||brandCtx.tallMark(name),name)
}
console.log('Checked compact card artwork and fallback labels for all houses')
const detailUI=vm.createContext({esc:String,icon:()=>'',tones:{}})
vm.runInContext(model+'\n'+iconCode+'\n'+fs.readFileSync('public/detail.js','utf8'),detailUI)
const leMale=row('430')
assert.deepEqual([...detailUI.seasonOf(leMale)],['Winter','Fall'])
const chart=detailUI.accordChart(leMale)
assert.equal((chart.match(/class=accordLine/g)||[]).length,5)
assert(chart.indexOf('aromatic')<chart.indexOf('warm spicy'))
assert.equal((detailUI.seasonGallery(detailUI.seasonOf(leMale)).match(/class="ideal"/g)||[]).length,2)
{
 const shown=detailUI.seasonGallery(detailUI.seasonOf(leMale),leMale)
 assert.match(shown,/Best in (fall|winter)( and |, good in )(fall|winter)/)
 assert.equal((shown.match(/data-level="(Best|Good)"/g)||[]).length,2);assert.equal((shown.match(/<circle/g)||[]).length,2)
 for(const s of detailUI.seasonOf(leMale))assert(detailUI.seasonReasons(leMale,s).length)
}
assert.equal(detailUI.accordChart([,,,,,,,[]]),'')
assert(!detailUI.seasonGallery([]).includes('class="ideal"'))
assert(!fs.readFileSync('public/mobile.css','utf8').includes('.detail .compact{'))
console.log('Accord ranking, season suggestions and empty states passed')
