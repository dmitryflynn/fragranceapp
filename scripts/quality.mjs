import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const src=p=>fs.readFileSync((p.startsWith('data/')?'.compiled/':'public/')+p,'utf8')
const ctx=vm.createContext({koloneSession:{id:'test'},console,addEventListener(){},setInterval(){},matchMedia:()=>({addEventListener(){}}),navigator:{},document:{querySelector(){},documentElement:{dataset:{}},addEventListener(){}}})
for(const m of src('index.html').matchAll(/<script[^>]* src=([^ >]+)/g)){
 if(['client-session.js','dock.js','gsap.min.js'].includes(m[1]))continue
 vm.runInContext(src(m[1]).replace('\nstart()',''),ctx,{filename:m[1]})
}
const run=code=>vm.runInContext(code,ctx)
run(src('data/featured.json')+'.forEach(register)')
assert.match(run('home()'),/View fragrance/)
assert.match(run('profile()'),/Scent DNA/)
run("state.Shelf=['472'];state.inventory[472]={size:100,left:40,cost:125};detail='472'")
assert.match(run('details()'),/400 sprays/)
assert.match(run('home()'),/What to wear/)
assert(run('validState(state)'))
assert(!run("validState({...state,Shelf:['invalid']})"))
assert(run("fit(map['6458'])?.score>50"))
console.log('Rendered Home, Profile and details for new and returning users')
const backend=(await import('../dist/server/index.js')).default
const cache=new Map()
let version=0
const env={BUCKET:{async get(key){return cache.get(key)},async put(key,raw,{onlyIf}){
 const current=cache.get(key)
 if(onlyIf.etagDoesNotMatch&&current||onlyIf.etagMatches&&current?.etag!==onlyIf.etagMatches)return null
 const entry={etag:String(++version),json:async()=>JSON.parse(raw)}
 cache.set(key,entry);return entry
}}}
const call=(who,data,path='/api/vault')=>backend.fetch(new Request('https://test.example'+path,{method:data?'POST':'GET',headers:{origin:'https://test.example','x-kolone':'1',...(who?{'oai-authenticated-user-id':who}:{})},body:JSON.stringify(data)}),env,{})
const record=run('state')
assert.equal((await call(null)).status,401)
const first=await call('alice',{record,revision:''})
assert.equal(first.status,200)
assert.equal((await (await call('bob')).json()).record,null)
assert.equal((await call('alice',{record,revision:''})).status,409)
const {revision}=await first.json()
const simultaneous=await Promise.all(['One','Two'].map(name=>call('alice',{record:{...record,name},revision})))
assert.deepEqual(simultaneous.map(x=>x.status).sort(),[200,409])
const current=await (await call('alice')).json()
assert.equal(current.hasPrevious,true)
assert.equal((await call('alice',{revision:current.revision,record:{Shelf:[]}})).status,400)
assert.deepEqual((await (await call('alice',undefined,'/api/vault?version=previous')).json()).record,JSON.parse(JSON.stringify(record)))
assert.equal((await (await call('bob',undefined,'/api/vault?version=previous')).json()).record,null)
const query=async args=>(await call('alice',{custom:[],...args},'/api/catalog')).json()
const day=await query({mode:'daily',weights:[['acitrus',7]],exclude:['472'],day:42})
assert.equal(day.out.length,4)
assert(!day.out.includes('472'))
assert.notDeepEqual(day.out,(await query({mode:'daily',weights:[['awoody',7]],exclude:[],day:43})).out)
assert.equal((await query({mode:'search',q:'Creed Aventus',start:0})).out[0][0],'Aventus')
assert((await query({mode:'brands',custom:[['Name','New House','','','','','',[],'123','men']]})).out.some(([name])=>name==='New House'))
console.log('Account isolation, stale and simultaneous edits, daily discovery, custom brands and server search passed')
import {add,load,row,problem} from './library.mjs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const dir=fs.mkdtempSync(join(tmpdir(),'kolone-test-'))
try{
 fs.cpSync('library',dir,{recursive:true})
 const before=load(dir),facts={for:'unisex',top:['lemon'],accords:['citrus'],proof:['https://example.com/scent']}
 const [fresh]=add([{name:'Test Scent',house:'Test House',year:2026,...facts}],dir)
 assert.equal(fresh.id,'10000000')
 // Researching a borrowed record replaces its facts and keeps its id.
 const [owned]=add([{name:'Aventus',house:'Creed',year:2010,...facts}],dir)
 const old=before.records.find(d=>d.name==='Aventus'&&d.house==='Creed')
 assert(owned.id===old.id&&old.from!=='kolone'&&!owned.base)
 const after=load(dir)
 assert.equal(after.records.length,before.records.length+1)
 assert.deepEqual(after.records.slice(0,-1).map(d=>d.id),before.records.map(d=>d.id))
 assert.deepEqual(row(after.records.at(-1)).slice(0,4),['Test Scent','Test House','2026','lemon'])
 assert.throws(()=>add([{name:'Test Scent',house:'Test House',year:2026,...facts}],dir),/already/)
 assert.throws(()=>add([{name:'Other',house:'Test House',...facts,proof:undefined}],dir),/proof/)
 assert.throws(()=>add([{name:'Other',house:'Test House',...facts,proof:['https://www.fragrantica.com/x']}],dir),/another fragrance database/)
 assert(problem({...fresh,rating:4},before.sources).includes('rating'))
}finally{fs.rmSync(dir,{recursive:true})}
{
 const {parse,match}=await import('./photos.mjs')
 const feed=parse('Product Name,Brand,Image URL\n"Aventus Cologne by Creed, 3.3 oz Eau De Parfum Spray",Creed,https://x.test/a.jpg\nCreed Aventus Eau De Parfum Spray 3.3 oz,Creed,https://x.test/right.jpg\nBlack Orchid Perfume by Tom Ford,Tom Ford,https://x.test/orchid.jpg\nCreed Aventus Gift Set,Creed,https://x.test/set.jpg\nLight Blue,Unknown House,https://x.test/b.jpg\n')
 const {records}=load(),found=match(feed,records),id=(name,house)=>records.find(d=>d.name===name&&d.house===house).id
 // "Aventus Cologne" is also its own release, so that title is ambiguous.
 assert.deepEqual([...found].map(([k,v])=>[k,v.url]),[[id('Aventus','Creed'),'https://x.test/right.jpg'],[id('Black Orchid','Tom Ford'),'https://x.test/orchid.jpg']])
}
console.log('Library additions, ownership, proof and stable ids passed')
const memory=new Map([['accord1',JSON.stringify({...run('state'),name:'Previous device owner'})],['kolone.other.accord1',JSON.stringify({...run('state'),name:'Another collector'})]])
ctx.localStorage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)}
assert.equal(run('initialCollection().name'),'')
assert.equal(run("local.get('cloud')"),null)
ctx.clearTimeout=()=>{}
ctx.location={reload:()=>{}}
run("checkpoint();state.name='Test';checkpoint()")
assert.equal(JSON.parse(memory.get('kolone.test.previous')).name,'')
assert.equal(run('initialCollection().name'),'Test')
const prior=memory.get('kolone.test.accord1')
memory.set('kolone.test.accord1','{bad')
assert.equal(run('initialCollection().name'),'')
assert.equal(run('checkpoint()'),false)
assert.equal(memory.get('kolone.test.accord1'),'{bad')
memory.set('kolone.test.accord1',prior)
run("applyRecord(state,'newer')")
assert.equal(memory.get('kolone.test.revision'),'newer')
assert.equal(memory.get('kolone.test.dirty'),'0')
run("state.Shelf.push('98765432')")
assert.match(run('home()'),/What to wear/)
assert.match(run('profile()'),/Scent DNA/)
console.log('Previous-save fallback, restore and incomplete shelves passed')

const other=JSON.stringify({...run('state'),name:'More recent edits'})
memory.set('kolone.test.accord1',other)
assert(!run("checkpoint()"))
assert.equal(memory.get('kolone.test.accord1'),other)
memory.set('kolone.test.accord1',run('lastLocal'))
ctx.setTimeout=()=>{}
run("render=()=>{};message=()=>{};state.Samples=['6458'];state.trials={'6458':{stage:'Testing',opening:'Bright',dry:'Soft',projection:'Strong',hours:4}};toggle('Samples','6458')")
assert.equal(run("state.trials['6458'].stage"),'Archived')
assert.equal(run("state.trials['6458'].hours"),4)
assert(!run("state.Samples.includes('6458')"))
run("toggle('Samples','6458')")
assert.equal(run("state.trials['6458'].stage"),'Sampled')
run("commitTrial('6458',{...state.trials['6458'],stage:'Passed'});state.rating3865=1;state.Samples=['33519'];deck=featured.slice()")
assert.equal(run("availablePicks(featured).length"),0)
assert(!run("home().includes('Featured fragrances')"))
assert.match(run("home()"),/What to wear/)
run("state.Wishlist=['6458'];commitTrial('6458',{...state.trials['6458'],stage:'Testing'})")
assert(!run("state.Wishlist.includes('6458')"))
run("commitTrial('6458',{...state.trials['6458'],stage:'Purchased'})")
assert(run("state.Shelf.includes('6458')&&!state.Samples.includes('6458')"))
assert(run("validState(state)"))
console.log('Stale tab, sample lifecycle, exclusions and empty discovery passed')
const recordFor=id=>JSON.parse(src('data/'+Number(id)%128+'.json'))[id]
for(const id of ['9828','27352','34696','1825','1018'])ctx.register(recordFor(id))
run("state={Shelf:[],Wishlist:[],Samples:[],custom:[],prefs:[],inventory:{},wears:[],rating9828:5,name:''}")
assert.equal(run("fit(map[9828])"),null)
const favorite=run("fit(map[27352]).score")
assert(favorite>run("fit(map[1825]).score"))
assert(favorite>run("fit(map[1018]).score"))
const payload=run("tasteProfile()")
const result=await query({mode:'taste',taste:payload,exclude:['9828']})
assert(result.out.length===6)
for(const {r,score} of result.out){
 ctx.register(recordFor(r[8]))
 assert.equal(run("fit(map["+r[8]+"]).score"),score)
}
run('state.rating9828=1')
assert(run("fit(map[27352]).score")<50)
run("state.rating9828=5;state.avoidedNotes=['pineapple']")
assert(run("fit(map[27352]).blocked"))
const filtered=await query({mode:'daily',taste:run('tasteProfile()'),exclude:['9828'],day:123})
assert.equal(filtered.out.length,4)
for(const id of filtered.out)assert(!ctx.notesOf(recordFor(id)).includes('pineapple'))
assert(new Set(filtered.out.map(id=>recordFor(id)[1])).size>=3)
console.log('Self-exclusion, fit parity, contrasting ratings, avoided notes and discovery diversity passed')

{
 const buckets=new Map()
 const caches={
  keys:async()=>[...buckets.keys()],
  delete:async key=>buckets.delete(key),
  async open(key){
   if(!buckets.has(key))buckets.set(key,new Map())
   const rows=buckets.get(key)
   return {match:async p=>rows.get(p),put:async(p,v)=>rows.set(p,v)}
  }
 }
 const path='/data/index.json'
 const activate=async release=>{
  const self={addEventListener(){},clients:{claim(){}}}
  vm.runInNewContext(src('sw.js').replace('__BUILD__',release),{self,caches})
  await self.onactivate({waitUntil:promise=>promise})
 }
 await (await caches.open('kolone-old')).put(path,'saved')
 await activate('next')
 const offline=await caches.open('kolone.catalog.v1')
 assert.equal(await offline.match(path),'saved')
 assert(!buckets.has('kolone-old'))
 await (await caches.open('kolone-next')).put(path,'stale')
 await activate('later')
 assert.equal(await offline.match(path),'saved')
 console.log('Offline catalog survives successive releases')
}

// Isolate notes from the rest of the catalog and score only unseen IDs.
run(`
state={Shelf:[],Wishlist:[],Samples:[],custom:[],prefs:[],inventory:{},wears:[],rating1:1,rating2:5,name:''}
for(const [i,n] of ['amber','lily','mint','lily','amber'].entries())register(['Test','Test','','pineapple, coffee, '+n,'','','',[],String(i+1),''])
`)
const neutral=run("fit(map[3])")
assert.match(run("dna()"),/Mixed reactions/)
assert(Math.abs(neutral.score-50)<=2)
assert(!neutral.negative.length)
assert.equal(run("fit(map[4]).positive.join()"),"lily")
assert.equal(run("fit(map[5]).negative.join()"),"amber")
assert.equal(run("fit(map[5]).confidence"),"Early estimate")
assert(run("!tasteProfile().pairs.length"))
const contrastScore=run("tasteWeights().get('nlily')")
run("delete state.rating1")
assert(contrastScore>run("tasteWeights().get('nlily')"))
run("state.rating1=5")
assert(run("tasteProfile().pairs.some(([a,b,w])=>a==='ncoffee'&&b==='npineapple'&&w>0)"))
assert(run("fit(map[3]).positive.includes('coffee + pineapple')"))
run("state.rating1=1;state.rating2=1")
assert(run("fit(map[3]).negative.includes('coffee + pineapple')"))
run("delete state.rating2;state.feedback={'1':{reasons:['Intensity']}}")
assert.equal(run("fit(map[5])"),null)
run("state.trials={1:{projection:'Strong',stage:'Purchased',opening:'',dry:''},3:{projection:'Strong',stage:'Purchased',opening:'',dry:''}}")
assert(run("contextBonus(map[3]).boost<contextBonus(map[4]).boost"))
run("state.feedback[1]={reasons:['Sweetness']}")
assert(run("tasteWeights().get('asweet')<0&&!tasteWeights().has('ncoffee')"))
run("state.feedback[1]={notes:['coffee'],loud:['coffee']}")
assert(run("tasteWeights().get('ncoffee')<0&&!tasteWeights().has('namber')"))
assert(run("scentVector([],notesOf(map[1]),['coffee']).get('ncoffee')>scentVector([],notesOf(map[1])).get('ncoffee')"))
assert(run("scentVector(['coffee','fruity'],notesOf(map[1])).get('ncoffee')>scentVector(['fruity','coffee'],notesOf(map[1])).get('ncoffee')"))
run("state.feedback[1]={reasons:['Blend'],seasons:{Winter:1,Summer:-1}};state.fitSeason='Fall'")
assert(run("!tasteProfile().weights.length&&tasteProfile().pairs.length===3"))
run("state.Shelf=['1'];state.fitSeason='Winter'")
assert(run("fit(map[5]).score>50&&rotationOptions().length===1"))
run("state.fitSeason='Summer'")
assert(run("fit(map[5]).score<50&&rotationOptions().length===0"))
assert(run("validState(JSON.parse(JSON.stringify(state)))"))
assert(!run("validState({...state,feedback:{1:{seasons:{Winter:9}}}})"))
assert.match(run("feedbackPanel('1')"),/What didn’t work/)
run("changeRating('1',5)")
assert(run("!state.feedback[1].reasons&&state.feedback[1].seasons.Winter===1"))
run("changeRating('1',5)")
assert(run("!state.feedback[1]"))
console.log("Contrasts, repeated blends, prominence, intensity, seasonal reversals and feedback persistence passed")
run("state.Shelf=[];state.trials={};state.rating9828=5;state.rating27352=5;state.feedback={9828:{loud:['pineapple'],seasons:{Summer:1}}}")
const paired=run('tasteProfile()')
assert(paired.pairs.length)
const recommended=await query({mode:'taste',taste:paired,exclude:['9828','27352']})
assert.equal(recommended.out.length,6)
for(const {r,score} of recommended.out){
 ctx.register(recordFor(r[8]))
 assert.equal(run("fit(map["+r[8]+"]).score"),score)
}
console.log('Catalog and detail scores agree with seasonal and pair evidence')
run("state.feedback={9828:{reasons:['Intensity'],projection:'Strong'},27352:{projection:'Strong'}}")
assert(run("validState(state)&&projectionTaste().get('Strong')===1&&!projectionTaste('9828').size"))
assert.match(run("feedbackPanel('9828')"),/How far did it project/)
assert(run("!validState({...state,feedback:{9828:{projection:'bad'}}})"))
run("state.feedback={9828:{reasons:['Blend'],loud:['pineapple','bergamot']}};delete state.rating27352")
assert.equal(run('tasteProfile().pairs.length'),1)
console.log('Direct projection, self-exclusion and targeted blend checks passed')

// Check startup before deferred scripts run, including restricted local storage.
const startup=src('index.html').match(/<script>([\s\S]*?)<\/script>/)[1]
for(const [saved,system,expected] of [['Dark',false,'Dark'],['Light',true,'Light'],['System',true,'Dark'],[null,false,'Light'],['denied',true,'Dark']]){
 const root={dataset:{}},meta={}
 vm.runInNewContext(startup,{document:{documentElement:root,querySelector:()=>meta},
  localStorage:{getItem(){if(saved==='denied')throw Error();return saved}},matchMedia:()=>({matches:system})})
 assert.equal(root.dataset.theme,expected)
 assert.equal(meta.content,expected==='Dark'?'#0c1014':'#f6fbff')
}
assert.match(run("family='woody';browse()"),/aria-pressed="true" data-family="woody"/)
assert.match(run("profile()"),/dialog id=settings aria-labelledby=profileTitle/)
const chips=[{},{}]
for(const chip of chips)Object.assign(chip,{parentNode:{querySelectorAll:()=>chips},classList:{toggle:(k,v)=>chip.active=v},setAttribute:(k,v)=>chip[k]=v})
for(const active of chips){
 ctx.selectFamily(active)
 for(const chip of chips){
  assert.equal(chip.active,chip===active)
  assert.equal(chip['aria-pressed'],String(chip===active))
 }
}
console.log('Theme startup, unavailable storage, dialog naming and filter states passed')
const additions=await query({mode:'search',q:'Vulcan Feu',start:0})
assert.equal(additions.out[0][8],'105520')
assert.equal((await query({mode:'search',q:'Новая Заря',start:0})).out[0][1],'Новая Заря (The New Dawn)')
// Crowd standouts stay out of the score.
assert(run("scentVector([],['rose','pear'],[],['rose']).get('nrose')===scentVector([],['rose','pear']).get('nrose')"))
assert(run("noteArt('pineapple').includes('/ingredient/')&&noteArt('missing xyz').includes('<svg')"))
const [dict,all]=JSON.parse(src('data/index.json'))
const keys=new Set(all.flatMap(r=>r[6].map(i=>dict[i])))
const missing=[...keys].filter(n=>!ctx.noteArt(n).includes('<img'))
console.log('Catalog photo lookup coverage',keys.size-missing.length,'of',keys.size,missing.slice(0,12))
assert(missing.length<10)
console.log('Expanded catalog, international search and recovery snapshot isolation passed')
assert.equal(run("unitCost('125','50')"),2.5)
assert.equal(run("unitCost('12,50','2.5')"),5)
for(const bad of ['','0','-1','1e2','5 ml'])assert.equal(ctx.unitCost('100',bad),null)
const sourcing=run('details()')
assert(sourcing.indexOf('Where to get')>sourcing.indexOf('Similar fragrances'))
assert.equal((sourcing.match(/rel="noopener noreferrer"/g)||[]).length>=3,true)
const shop=(title,brand)=>{ctx.__shop=[title,brand];return run('shopName(__shop)')}
for(const [title,brand,want] of [['J Adore','Dior',"Dior J'Adore"],['Terre D Hermes','Hermes',"Terre D'Hermes"],['La Nuit De L Homme','Yves Saint Laurent',"Yves Saint Laurent La Nuit De L'Homme"],['Halfeti','Penhaligon S',"Penhaligon's Halfeti"],['Dior Homme Intense 2011','Dior','Dior Homme Intense'],['D G Anthology','Dolce Gabbana','Dolce Gabbana D G Anthology'],['1881','Cerruti','Cerruti 1881'],['Bal d’Afrique','Byredo','Byredo Bal d’Afrique']])assert.equal(shop(title,brand),want)
assert(sourcing.includes('google.com/search?udm=28'))
assert(run('brandNotice()').includes('not affiliated with, sponsored by or endorsed by'))
assert(run("wordmark('Chanel',true).includes('class=initial hidden')"))
assert(!run("cardMark('Sean John').includes('<img')"))
console.log('Logo fallback, retailer links and unit price checks passed')
assert(['oud','agarwood (oud)'].every(n=>run('noteArt('+JSON.stringify(n)+')').includes('botanicals/oud.webp'))&&run("noteArt('haitian vetiver')").includes('botanicals/vetiver.webp'))
assert(fs.existsSync('public/botanicals/oud.webp')&&fs.existsSync('public/botanicals/vetiver.webp'))
{
 // The breakdown must explain the number, to the point.
 const kept=run('JSON.stringify(state)')
 run("Object.assign(state,{lovedNotes:['vanilla'],avoidedNotes:['oud'],prefs:['sweet'],avoid:['powdery'],Shelf:['430'],rating430:5,rating9828:2,rating472:4})")
 let checked=0
 for(const id of run('Object.keys(map)')){
  ctx.__id=id
  const m=run('fit(map[__id])')
  if(!m)continue
  const total=Object.values(m.parts).reduce((n,p)=>n+p.points,0)+(m.projectionPoints||0)
  assert(Math.abs(50+total-m.raw)<1e-9)
  const card=run('fitCard(map[__id])'),points=[...card.matchAll(/<span class="(?:down)?">([+−]?)(\d+)<\/span><\/li>/g)].reduce((n,x)=>n+(x[1]==='−'?-1:1)*x[2],0)
  if(!/Capped at/.test(card))assert.equal(50+points,m.score,id)
  checked++
 }
 assert(checked>10)
 run('state='+kept)
}
console.log('Drawn notes and scent fit breakdown passed')
run("state.wears=[];state.Shelf=['9828']")
const emptyReport=run("monthlyReport()")
assert(emptyReport.includes('Log today’s scent')&&!emptyReport.includes('Last month ·'))
run("state.wears=[{id:'9828',day:localDay()},{id:'472',day:localDay()}]")
const activeReport=run('monthlyReport()')
assert.equal((activeReport.match(/class="worn"/g)||[]).length,1)
assert(activeReport.includes('Most worn accord')&&!activeReport.includes('Log today’s scent'))
assert.equal(run("noteSymbol('vetyver')"),run("noteSymbol('vetiver')"))
console.log('Monthly empty, same-day and note fallback checks passed')
assert(!/offlineAction|Collection backup|Device diagnostics|seasonPref|Haptics/.test(run('profile()')))
assert(run("['Overview','Taste','Activity'].every(k=>profile().includes('data-section='+k))"))
assert.match(run('settingsPage()'),/role=switch aria-label="Haptics"/)
assert.match(run('settingsPage()'),/Collection backup/)
assert.match(run('settingsPage()'),/seasonPref/)
console.log('Profile sections and settings separation passed')
assert(run("families.every(f=>familyTile(f,false).includes('<img'))"))
assert(run("starterNotes.every(n=>noteCard(n,{lovedNotes:new Set(),avoidedNotes:new Set()}).includes('<img'))"))
assert(run("hasNote(['vetyver'],['vetiver'])&&hasNote(['vetiver'],['vetyver'])"))
assert(run("hasNote(['bulgarian rose'],['rose'])&&!hasNote(['rose'],['bulgarian rose'])"))
assert(run("!hasNote(['rock rose','baie rose','rose geranium','rose hip'],['rose'])"))
assert(run("!sameLine(lineOf(['Euphoria','H'],['rose','mint']),lineOf(['Euphoria EDT','H'],['coffee','iris']))"))
assert(run("sameLine(lineOf(['Euphoria','H'],['rose','vetyver']),lineOf(['Euphoria EDT','H'],['vetiver','iris']))"))
console.log('First-run photography, aliases, false families and distinct reformulations passed')

// An explicit exclusion takes precedence over a favorable season or a thin shelf.
run("state={Shelf:['472'],Samples:[],Wishlist:[],wears:[],custom:[],inventory:{},name:'Test',prefs:[],avoidedNotes:['bergamot'],feedback:{472:{seasons:{Winter:1}}},fitSeason:'Winter'}")
assert.equal(run("rotationOptions().length"),0)
run("state.avoidedNotes=[];state.avoid=['citrus']")
assert.equal(run("rotationOptions().length"),0)
run("state.avoid=[];state.feedback[472]={projection:'Strong',reasons:['Intensity']}")
assert.doesNotThrow(()=>run("projectionTaste()"))
assert.equal(run("rotationOptions().length"),1)
run("state.feedback={};detail='';page='Home';dailyKey='';dailySet=[];dailyPending='';let settleOld;requestCatalog=()=>new Promise(resolve=>settleOld=resolve)")
const pendingDaily=run('planDaily()')
run("invalidatePicks();settleOld({out:['6458']})")
await pendingDaily
assert.equal(run("dailySet.length"),0)
ctx.document.getElementById=()=>null
ctx.AbortSignal=AbortSignal
run("local.put('cloud','on');local.put('revision','old');unsaved=false;cloudCopy=null")
ctx.fetch=async()=>({status:410})
await run('syncVault()')
assert.equal(run("local.get('cloud')"),'off')
assert(!run("local.get('revision')"))
console.log('Shelf exclusions, incomplete feedback, stale daily response and backup deletion passed')

// White studio borders, black caps and chrome highlights must not win a hue vote.
const swatch=(...colors)=>ctx.bottleTone(colors.flatMap(rgb=>[...rgb,255]),colors.length)
const whites=Array(12).fill([255,255,255])
assert.equal(swatch(...whites,[32,32,32],[200,202,201]),null)
const violet=swatch(...whites,[155,159,213],[100,105,167],[220,220,222],...whites)
assert(violet.hue>=220&&violet.hue<=260)
assert.equal(swatch([189,68,68],[196,70,70]).hue,0)
assert.equal(ctx.bottleTone([255,0,0,0],1),null)
{
 // A dark bottle with a white label on white paper: the paper clears, the label and glass stay.
 const w=60,h=80,px=new Uint8ClampedArray(w*h*4).fill(255)
 const paint=(x0,x1,y0,y1,v)=>{for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)px.fill(v,(y*w+x)*4,(y*w+x)*4+3)}
 paint(15,45,10,70,40);paint(22,38,30,50,255);paint(3,5,3,5,90)
 // Run the worker entry point with a canvas stand-in and verify bitmap ownership.
 let closed=false,reply
 const pixels=px.slice()
 const surface={drawImage(){},getImageData(){return {data:pixels}},putImageData(){}}
 const sandbox=vm.createContext({self:{},importScripts:file=>vm.runInContext(src(file),sandbox),
  OffscreenCanvas:class{getContext(){return surface}transferToImageBitmap(){return pixels}},
  postMessage:output=>{reply=output}})
 vm.runInContext(src('cutout.js'),sandbox)
 sandbox.self.onmessage({data:{width:w,height:h,close(){closed=true}}})
 assert(closed&&reply===pixels)
 assert.equal(ctx.clearBackdrop(px,w,h),true)
 assert.deepEqual(pixels,px)
 const alpha=(x,y)=>px[(y*w+x)*4+3]
 assert.deepEqual([alpha(0,0),alpha(10,40),alpha(30,40),alpha(20,20),alpha(15,40),alpha(3,3)],[0,0,255,255,255,0])
 const room=new Uint8ClampedArray(w*h*4).fill(120),before=room.slice()
 assert.equal(ctx.clearBackdrop(room,w,h),false);assert.deepEqual(room,before)
}
run("state.Shelf=[];state.Wishlist=[];state.Samples=[]")
for(const section of ['Shelf','Wishlist','Samples']){
 const html=run("page='"+section+"';collection()")
 assert.equal((html.match(/catalog=1/g)||[]).length,3)
 assert(!html.includes('190 106'))
}
console.log('Photo-driven color, neutral fallback and empty collection views passed')

{
 const vector=ctx.scentVector(['sweet'],['vanilla'])
 for(const key of ['loves','avoids']){
  const explicit=ctx.evaluateFit(vector,ctx.makeProfile({[key]:['asweet','nvanilla'],support:2}),true)
  assert.equal(explicit.parts.learned.points,0)
  assert(Math.abs(explicit.parts.chosen.points+50-explicit.raw)<1e-8)
 }
 const examples=[[.25,['sweet'],['vanilla'],[],'weak'],[1,['sweet'],['vanilla'],[],'strong'],[-.6,['sweet'],['vanilla'],[],'negative']]
 const match=ctx.evaluateFit(vector,ctx.makeProfile({examples,support:3}),true)
 assert.equal(match.parts.similar.bestId,'strong')
 assert.equal(match.parts.similar.worstId,'negative')
 console.log('Explicit preferences and weighted comparison attribution passed')
}

// Shelf ownership alone can contribute, even without a single rating.
{
 const saved=run('JSON.stringify(state)')
 run("map.testShelf=['Test','House','','lily','','','',['floral'],'testShelf'];state={Shelf:['testShelf'],Samples:[],Wishlist:[],wears:[],prefs:[],feedback:{},fitSeason:'Winter'}")
 const card=run("fitCard([...map.testShelf.slice(0,8),'unrated'])")
 assert(card.includes('Patterns in your activity')&&!card.includes('usually rate'))
 run('delete map.testShelf;state='+saved)
}

// Stages are independent of overall stars and never turn into global note bans.
{
 const saved=run('JSON.stringify(state)')
 run(`state={Shelf:[],Samples:[],Wishlist:[],name:'',prefs:[],wears:[],custom:[],inventory:{},rating90:2,feedback:{90:{stages:{0:1,2:-1}}}}
 register(['Trial','Test','','lemon','jasmine','vanilla','',[], '90',''])
 register(['Same','Test','','lemon','jasmine','vanilla','',[], '91',''])
 register(['Swap','Test','','vanilla','jasmine','lemon','',[], '92',''])`)
 assert(run('validState(state)'))
 assert(!run("validState({...state,feedback:{90:{stages:{3:1}}}})"))
 assert.match(run('feedbackPanel("90")'),/How did it develop/)
 assert.equal(run('fit(map[90])'),null)
 assert.equal(run('fit(map[92])'),null)
 assert(run('fit(map[91]).parts.development.notes.length===2'))
 assert.equal(run('tasteProfile().weights.length'),0)
 const result=await query({mode:'taste',taste:run('tasteProfile()')})
 assert.equal(result.out.length,6)
 for(const {r,score} of result.out){
  ctx.register(recordFor(r[8]))
  assert.equal(run('fit(map['+r[8]+']).score'),score)
 }
 const without=await query({mode:'taste',taste:run('tasteProfile()'),hidden:[result.out[0].r[8]]})
 assert(!without.out.some(x=>x.r[8]===result.out[0].r[8]))
 run(`local.put('views',JSON.stringify([{day:10,id:'90',lead:true},{day:11,id:'91',lead:true},{day:3,id:'92',lead:true}]))
 local.put('hiddenPicks','["90"]')`)
 assert.equal(run('viewSignals(11).recent.join()'),'90')
 assert.equal(run("availablePicks(['90','91']).join()"),'91')
 run("local.put('hiddenPicks','[]');local.put('views','[]')")
 run('state='+saved)
 console.log('Stage direction, held-out fit, hidden picks and history windows passed')
}
