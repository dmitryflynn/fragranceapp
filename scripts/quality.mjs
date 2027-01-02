import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const src=p=>fs.readFileSync((p.startsWith('data/')?'.compiled/':'public/')+p,'utf8')
const ctx=vm.createContext({koloneSession:{id:'test'},console,addEventListener(){},setInterval(){},matchMedia:()=>({addEventListener(){}}),navigator:{},document:{querySelector(){},documentElement:{dataset:{}},addEventListener(){}}})
for(const m of src('index.html').matchAll(/<script[^>]* src=([^ >]+)/g)){
 if(['client-session.js','dock.js'].includes(m[1]))continue
 vm.runInContext(src(m[1]).replace('\nstart()',''),ctx,{filename:m[1]})
}
const run=code=>vm.runInContext(code,ctx)
run(src('data/featured.json')+'.forEach(register)')
run('picksFailed=true') // Most checks below look at Home with its built-in scents.
assert.match(run('home()'),/View fragrance/)
assert.match(run('profile()'),/class="?tasteLead/)
run("state.Shelf=['472'];state.inventory[472]={size:100,left:40,cost:125};detail='472'")
assert.match(run('details()'),/>100<small>wears left/)
assert.match(run('home()'),/What to wear/)
assert(run('validState(state)'))
// Scent map marks are checked like the rest of a saved shelf, and two phones' marks join.
assert(run("validState({...state,spots:[{id:'1',day:'2026-12-29',at:1,spot:'wristL',u:.1,v:0}]})"))
assert(!run("validState({...state,spots:[{id:'1',day:'2026-12-29',at:1,spot:'wristL',u:null,v:0}]})"))
assert(run("combineCollections({...state,spots:[{id:'1',day:'d',spot:'wristL'}]},{...state,spots:[{id:'1',day:'d',spot:'chest'},{id:'2',day:'d',spot:'neckL'}]}).spots.map(s=>s.id+s.spot).join()")==='1wristL,2neckL')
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
import {update} from './catalog-update.mjs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const dir=fs.mkdtempSync(join(tmpdir(),'kolone-test-'))
try{
 fs.cpSync('.compiled/data',dir,{recursive:true})
 const first=JSON.parse(src('data/featured.json'))[0]
 const extra=[...first];extra[8]='9876543210';extra[0]='Test'
 const patch={source:'test',rightsReference:'local fixture',records:[first,extra]}
 assert.equal(update(dir,patch,true).total,JSON.parse(src('data/index.json'))[1].length+1)
 assert.equal(update(dir,patch,true).total,update(dir,patch,false).total)
 assert.throws(()=>update(dir,{...patch,records:[extra,extra]},true))
}finally{fs.rmSync(dir,{recursive:true})}
console.log('Incremental catalog update, duplicate rejection and stable IDs passed')
const memory=new Map([['accord1',JSON.stringify({...run('state'),name:'Previous device owner'})],['kolone.other.accord1',JSON.stringify({...run('state'),name:'Another collector'})]])
ctx.localStorage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)}
assert.equal(run('initialCollection().name'),'')
ctx.setTimeout??=()=>0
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
assert.match(run('profile()'),/class="?tasteLead/)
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

// A saved catalog page opens without the network. Scripts, styles and the search index still
// check for a newer copy first.
{
 const asked=[],rows=new Map([['/data/5.json','saved'],['/app.js','old'],['/data/index.json','old']]),self={addEventListener(){}}
 vm.runInNewContext(src('sw.js'),{self,URL,Response,location:{origin:'https://k.app'},caches:{open:async()=>({match:async p=>rows.get(p),put:async()=>{}})},fetch:async(r,o)=>{asked.push({url:r.url,...o});return {status:200,ok:false}}})
 const get=path=>new Promise(done=>self.onfetch({request:{url:'https://k.app'+path,method:'GET'},respondWith:done}))
 assert.equal(await get('/data/5.json'),'saved');assert.equal(asked.length,0)
 for(const path of ['/app.js','/data/index.json','/data/6.json'])await get(path)
 assert.equal(asked.length,3)
 // A copy the browser kept from the last release must be checked before this one stores it.
 assert.equal(asked.find(x=>x.url.endsWith('/data/6.json')).cache,'no-cache')
}
// Drawing the water never asks the page for sizes or goes through a style that has to look
// inside everything. Both made the whole app wait, on every frame or for every photo.
{
 const draw=src('sea.js').split('function drawSea(')[1]
 assert(!/clientWidth|offset(Top|Left|Width|Height)|getBoundingClientRect|getComputedStyle/.test(draw),'drawSea measures the page')
 for(const file of fs.readdirSync('public').filter(f=>f.endsWith('.css')))assert(!/(html|body)(\[[^\]]*\])*:has\(|\.card:has\(/.test(fs.readFileSync('public/'+file,'utf8')),file+' has a :has() that covers the whole app')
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
// Clearing the stars takes the reasons for them away. Seasons are their own answer.
assert(run("!state.rating1&&!state.feedback[1].reasons&&state.feedback[1].seasons.Winter===1"));assert.match(run("feedbackPanel('1')"),/by season/)
run("state.feedback={1:{reasons:['Blend']}};state.rating1=5;changeRating('1',5)")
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
  localStorage:{getItem(){if(saved==='denied')throw Error();return saved}},matchMedia:()=>({matches:system}),navigator:{},addEventListener(){}})
 assert.equal(root.dataset.theme,expected)
 assert.equal(meta.content,expected==='Dark'?'#0c1014':'#f6fbff')
}
// The background may run behind the clock on iOS 26 and later only. The tag is in the page as
// it is served, because iOS reads it when the icon is added.
// A script lost on the way: load again once, then ask. A lost photo is no reason.
{
 const open=(tag,store)=>{
  const on={},did=[];vm.runInNewContext(startup,{Date,document:{documentElement:{dataset:{}},querySelector:()=>({}),createElement:()=>({setAttribute(){},lastChild:{}}),body:{append:()=>did.push('asks')}},localStorage:{getItem:()=>null},
   sessionStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v},location:{reload:()=>did.push('reloads')},matchMedia:()=>({matches:false}),navigator:{},addEventListener:(k,f)=>(on[k]??=[]).push(f)})
  if(tag)on.error[0]({target:{tagName:tag}});for(const f of on.load)f();return did.join()
 },store={}
 assert.equal(open(null,store),'');assert.equal(open('IMG',store),'');assert.equal(open('SCRIPT',store),'reloads');assert.equal(open('SCRIPT',store),'asks');assert.equal(open(null,store),'')
}
for(const tag of ['capable" content="yes','status-bar-style" content="black-translucent'])assert(src('index.html').split('<script>')[0].includes('apple-mobile-web-app-'+tag))
for(const [phone,modern,gone] of [[{standalone:false},true,0],[{standalone:false},false,1],[{},true,0]]){
 let removed=0
 vm.runInNewContext(startup,{addEventListener(){},navigator:phone,CSS:{supports:()=>modern},localStorage:{getItem:()=>null},matchMedia:()=>({matches:false}),
  document:{documentElement:{dataset:{}},querySelector:()=>({remove:()=>removed++})}})
 assert.equal(removed,gone)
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
const sourcing=run('details()')
// Someone who owns it wants look-alikes first. Everyone else wants to know where to buy it.
assert.equal(sourcing.indexOf('Where to get')>sourcing.indexOf('Similar fragrances'),run('state.Shelf.includes(detail)'))
assert.equal((sourcing.match(/rel="noopener noreferrer"/g)||[]).length>=3,true)
const shop=(title,brand)=>{ctx.__shop=[title,brand];return run('shopName(__shop)')}
for(const [title,brand,want] of [['J Adore','Dior',"Dior J'Adore"],['Terre D Hermes','Hermes',"Terre D'Hermes"],['La Nuit De L Homme','Yves Saint Laurent',"Yves Saint Laurent La Nuit De L'Homme"],['Halfeti','Penhaligon S',"Penhaligon's Halfeti"],['Dior Homme Intense 2011','Dior','Dior Homme Intense'],['D G Anthology','Dolce Gabbana','Dolce Gabbana D G Anthology'],['1881','Cerruti','Cerruti 1881'],['Bal d’Afrique','Byredo','Byredo Bal d’Afrique']])assert.equal(shop(title,brand),want)
assert(sourcing.includes('google.com/search?udm=28'))
// Shelf items carry one line, two facts at most. Saying no to a pick never sits on the photo.
{
 const lines=run("(()=>{const was=page;page='Shelf';const had=state.Shelf;state.Shelf=[detail];const html=storeItems();state.Shelf=had;page=was;return html})()").match(/<span class=tileCopy>.*?<\/span><\/button>/gs)||[]
 assert(lines.length&&lines.every(v=>(v.match(/<p>/g)||[]).length===1&&(v.match(/ · /g)||[]).length<=1))
 const level=run("(()=>{const was=page,had=state.Shelf,kept=state.inventory[detail];page='Shelf';state.Shelf=[detail];state.inventory[detail]={left:42};const html=storeItems();state.Shelf=had;page=was;if(kept)state.inventory[detail]=kept;else delete state.inventory[detail];return html})()")
 assert(level.includes('42% left'))
 const cover=run('todaysCover()');if(cover.includes('skipPick'))assert(cover.indexOf('skipPick')>cover.indexOf('heroActions'))
}
assert(run('brandNotice()').includes('not affiliated with, sponsored by or endorsed by'))
// The letters stand in only when there is no logo. test-catalog.cjs checks the side with logos.
assert(run("wordmark('Chanel',true).includes('class=initial hidden')===!!markSource('Chanel')"))
assert(!run("cardMark('Sean John').includes('<img')"))
console.log('Logo fallback, retailer links and unit price checks passed')
assert(['oud','agarwood (oud)'].every(n=>run('noteArt('+JSON.stringify(n)+')').includes('botanicals/oud.webp'))&&run("noteArt('haitian vetiver')").includes('botanicals/vetiver.webp'))
assert(fs.existsSync('public/botanicals/oud.webp')&&fs.existsSync('public/botanicals/vetiver.webp'))
{
 // Weather and occasion move What to Wear in the direction people expect.
 const kept=run('JSON.stringify(state)')
 const lead=(ctxValue)=>{ctx.__day=ctxValue;return run("(()=>{plannedDay=__day;const f=a=>dayFit(['x','y',2020,'','','','',a,'1']).points,n=f(['citrus','aquatic','fresh'])-f(['amber','vanilla','warm spicy']);plannedDay=null;return n})()")}
 assert(lead({weather:'Warm'})>20&&lead({weather:'Cool'})<-20)
 assert(lead({occasion:'Work'})>10&&lead({occasion:'Evening'})<-10)
 // The temperature counts, not only the word for it, and rain doesn't turn summer into winter.
 assert(lead({weather:'Rain',high:88})>10&&lead({weather:'Rain',high:35})<-10)
 assert(lead({weather:'Warm',high:90})>lead({weather:'Warm',high:71}));assert(lead({weather:'Cool',high:30})<lead({weather:'Cool',high:54}))
 {
  // Two warm vanillas and a fresh one, all rated the same. After one vanilla, the other waits.
  run("state={Shelf:['91','92','93'],Samples:[],Wishlist:[],custom:[],inventory:{},prefs:[],feedback:{},trials:{},wears:[]};for(const [id,n,a] of [['91','vanilla, tonka bean, amber',['vanilla','amber']],['92','vanilla, tonka bean, amber, musk',['vanilla','amber']],['93','iris, cedar, tea',['iris','woody']]])map[id]=['T'+id,'H'+id,'2020',n,'','','',a,id,'unisex']")
  const order=wears=>{ctx.__w=JSON.stringify(wears);return JSON.parse(run("(()=>{state.wears=JSON.parse(__w);plannedDay={weather:'Cool'};try{return JSON.stringify(rotationOptions('2026-12-31',false).map(x=>[x.id,x.points]))}finally{plannedDay=null}})()"))},of=(list,id)=>list.find(x=>x[0]===id)[1]
  const before=order([]),after=order([{id:'91',day:'2026-12-30'}])
  assert(of(after,'92')<of(before,'92')-3&&of(after,'93')===of(before,'93'))
  assert(of(order([{id:'91',day:'2026-12-26'}]),'92')===of(before,'92'),'it passes after a few days')
  // "Not today" in the heat hardly counts on a cold day. At the same kind of plan it counts more.
  const bad=weather=>of(order([{id:'91',day:'2026-12-01',feel:-1,weather}]),'91')
  assert(bad('Warm')>bad('Cool'))
  // A bottle without stars is judged by the ones that have them.
  run("state.wears=[];map[94]=['T94','H94','2020','vanilla, tonka bean','','','',['vanilla','amber'],'94','unisex'];map[95]=['T95','H95','2020','iris, cedar','','','',['iris','woody'],'95','unisex'];Object.assign(state,{rating91:5,rating94:5,rating95:1,rating93:1})")
  const guess=JSON.parse(run("JSON.stringify(['92'].map(likelyStars()))"));assert(guess[0]>.2,guess)
  run("delete state.rating94;delete state.rating95;delete state.rating93");assert.equal(run("likelyStars()('92')"),0,'one rating is too few')
  run("for(const id of ['91','92','93','94','95'])delete map[id]")
 }
 ctx.__saved=kept;run('state=JSON.parse(__saved)')
}
{
 // The breakdown must explain the number, to the point.
 const kept=run('JSON.stringify(state)')
 run("Object.assign(state,{lovedNotes:['vanilla'],avoidedNotes:['oud'],prefs:['sweet'],avoid:['powdery'],Shelf:['430'],rating430:5,rating9828:2,rating472:4})")
 // No number until five ratings, then the full breakdown.
 assert(!/\/100/.test(run("fitCard(map['6458'])"))&&run('ratingsLeft()')===2&&run("fitCard(map['6458'])").includes('Rate 2 more'))
 run("Object.assign(state,{rating33519:4,rating3865:2})")
 assert.equal(run('ratingsLeft()'),0)
 let checked=0
 for(const id of run('Object.keys(map)')){
  ctx.__id=id
  const m=run('fit(map[__id])')
  if(!m||run("state['rating'+__id]"))continue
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
assert(!emptyReport.includes('Log today’s scent')&&!emptyReport.includes('Last month ·'))
run("state.wears=[{id:'9828',day:localDay()},{id:'472',day:localDay()}]")
const activeReport=run('monthlyReport()')
assert.equal((activeReport.match(/class="worn"/g)||[]).length,1)
assert(activeReport.includes('Most worn accord')&&!activeReport.includes('Log today’s scent'))
assert.equal(run("noteSymbol('vetyver')"),run("noteSymbol('vetiver')"))
console.log('Monthly empty, same-day and note fallback checks passed')
assert(!/offlineAction|Collection backup|Device diagnostics|seasonPref|Haptics/.test(run('profile()')))
assert(run("['Taste','Activity'].every(k=>profile().includes('data-section='+k))"))
assert.match(run('settingsPage()'),/role=switch aria-label="Haptics"/)
assert.match(run('settingsPage()'),/role=switch aria-label="Backup"/)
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
{
 // A phone that misses the answer to a save must know its own copy. Someone in the middle of
 // something is asked later, and backup carries on.
 const kept=run('JSON.stringify(state)'),realDocument=ctx.document
 let saved=null,rev=0,busy=false,lose=false,open
 ctx.fetch=async(url,o={})=>{
  if(o.method!=='POST')return Response.json({record:saved&&JSON.parse(saved),revision:rev?'r'+rev:''})
  const body=JSON.parse(o.body);assert.equal(body.revision||'',rev?'r'+rev:'','saved over a newer copy')
  saved=JSON.stringify(body.record);rev++
  if(lose){lose=false;throw Error('offline')}
  return Response.json({revision:'r'+rev})
 }
 const look=realDocument.querySelector
 realDocument.querySelector=s=>/dialog\[open\]/.test(s)?(busy?{}:null):look?.call(realDocument,s)
 run("globalThis.__v=askVersion;globalThis.__asked=0;askVersion=()=>{__asked++};globalThis.__t=setTimeout;local.put('cloud','on');local.put('revision','');local.put('sent','');cloudCopy=null;state={...state,name:'One'};checkpoint()")
 await run('syncVault()');assert.equal(rev,1)
 lose=true;run("state.name='Two';checkpoint()");await run('syncVault()');assert.equal(rev,2);assert.equal(run("local.get('revision')"),'r1')
 run("state.name='Three';checkpoint()");await run('syncVault()')
 assert.equal(run('__asked'),0,'asked about its own copy');assert.equal(JSON.parse(saved).name,'Three')
 saved=JSON.stringify({...JSON.parse(saved),name:'Other phone'});rev++;run("state.name='Four';checkpoint()")
 busy=true;await run('syncVault()');assert(run('!cloudCopy&&__asked===0'),'a question nobody could see stops backup')
 busy=false;await run('syncVault()');assert(run('!!cloudCopy&&__asked===1'))
 run("clearTimeout(syncDelay);askVersion=__v;cloudCopy=null;for(const k of ['revision','sent','dirty'])local.put(k,'');local.put('cloud','off')")
 realDocument.querySelector=look;ctx.__kept=kept;run('state=JSON.parse(__kept)')
 console.log('Lost save answers and busy screens passed')
}

{
 // A damaged save costs one entry, not the shelf, and never replaces the online copy.
 const kept=run('JSON.stringify(state)'),raw=memory.get('kolone.test.accord1'),older=memory.get('kolone.test.previous'),put=v=>memory.set('kolone.test.accord1',v)
 const whole={Shelf:['472','6458'],Wishlist:[],Samples:[],custom:[],prefs:[],name:'T',inventory:{472:{size:50}},wears:[{id:'472',day:'2026-12-01',name:'a',brand:'b'}],rating472:5,note472:'Mine'}
 memory.set('kolone.test.previous','');memory.set('kolone.test.revision','r1');memory.set('kolone.test.sent','s')
 put(JSON.stringify(whole));assert.equal(run("initialCollection().note472+local.get('revision')"),'Miner1')
 put(JSON.stringify({...whole,wears:[...whole.wears,{id:'472',day:'2026-12-02',name:'a',brand:'b',feel:9}],inventory:{...whole.inventory,6458:{size:'big'}},rating6458:7}))
 const mended=JSON.parse(run('JSON.stringify(initialCollection())'));assert.deepEqual(mended,whole)
 assert(run("!local.get('revision')&&!local.get('sent')"),'the online copy is joined, not replaced')
 put('{"Shelf":["47');memory.set('kolone.test.previous',JSON.stringify(whole));assert.equal(run('initialCollection().Shelf.length'),2);assert.equal(run('lastLocal=local.get("accord1");staleTab()'),false)
 // The page takes a moment to reload. A tap in that time belongs to the new copy.
 ctx.__new={...whole,note472:'From the other phone'};run("state=JSON.parse(JSON.stringify(__new));state.note472='Old';applyRecord(__new,'r2');state.rating6458=4;checkpoint()")
 assert.equal(JSON.parse(memory.get('kolone.test.accord1')).note472,'From the other phone')
 run("keepNote({dataset:{note:'472'},value:'Old',defaultValue:'Old'})");assert.equal(run('state.note472'),'From the other phone','a note nobody touched is not put back')
 // Any alphabet can be searched. A word used to come out empty and match everything.
 assert(run("norm('Красная Москва').includes(norm('москва'))&&!norm('Dior Sauvage').includes(norm('москва'))&&norm('J’Adore')===norm('j adore')"))
 // A wear test that was typed but not saved waits for its scent.
 ctx.__f=ctx.FormData;ctx.FormData=class{constructor(f){return Object.entries(f.elements).map(([k,x])=>[k,x.value])}}
 const form=(id,opening,edited)=>({dataset:{test:id,...(edited?{edited}:{})},elements:{opening:{value:opening}},closest:()=>({})})
 ctx.__one=form('472','Smoky','true');ctx.__two=form('6458','');ctx.__three=form('472','')
 run('keepTest(__one);keepTest(__two);returnTest(__two);returnTest(__three)');assert.deepEqual([ctx.__two,ctx.__three].map(x=>x.elements.opening.value),['','Smoky']);run('testDraft=null');ctx.FormData=ctx.__f
 run("state.trials={472:{stage:'Testing',opening:'a',dry:'',projection:'',later:1}};commitTrial('472',{stage:'Testing',opening:'b',dry:'',projection:''})");assert.equal(run("state.trials[472].later+state.trials[472].opening"),'1b')
 // Leap days, and a flight that makes the last wear tomorrow's.
 run("state.wears=[{id:'472',day:'2028-02-29',name:'a',brand:'b',memo:'Leap'}]");assert.deepEqual(['2029-02-28','2032-02-28','2032-02-29'].map(d=>run("memoryToday('"+d+"')?.memo")),['Leap',undefined,'Leap'])
 run("state.feedback={};state.avoid=[];state.avoidedNotes=[];state.Shelf=['472'];state.wears=[{id:'472',day:'2027-01-01',name:'a',brand:'b'}]");assert.match(run("rotationOptions('2026-12-31')[0].reason"),/Worn yesterday/)
 // The logger was opened before midnight. "Today" is the day of the tap.
 const part=x=>({setAttribute(){},querySelectorAll:()=>[],...x}),seen=[],grid=part(),panel={classList:{add(){}},addEventListener(){},close(){},querySelector:q=>q==='.logGrid'?grid:q==='.logSearch'?null:part(),querySelectorAll:()=>[]}
 ctx.__panel=panel;ctx.__logged=seen;run("globalThis.__k=[sheet,logWear,localDay,render];sheet=()=>__panel;render=()=>{};logWear=(id,day)=>__logged.push(day||localDay());state.wears=[];openLogger();localDay=()=>'2031-01-01'")
 grid.onclick({target:{closest:()=>part({dataset:{id:'472'}})}});assert.deepEqual(seen,['2031-01-01']);run('[sheet,logWear,localDay,render]=__k')
 // A cancelled form starts over, a late search can't replace the add form, and someone's own
 // photo replaces the one the browser kept.
 assert.match(src('surface.js'),/addEventListener\('close',[^\n]*form\.reset\(\);delete form\.dataset\.edited/);assert.match(src('experience.js'),/addMissing=q=>\{\s*clearTimeout\(timer\);asked\+\+/);assert.match(src('photos.js'),/\?v=0',\{cache:'reload'\}/)
 for(const k of ['revision','sent','notice','dirty'])memory.set('kolone.test.'+k,'')
 memory.set('kolone.test.previous',older||'');put(raw);ctx.__kept=kept;run("clearTimeout(syncDelay);lastLocal=local.get('accord1');state=JSON.parse(__kept)")
 console.log('Damaged saves, late taps, unsaved words, alphabets and odd days passed')
}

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
 sandbox.self.onmessage({data:{bitmap:{width:w,height:h,close(){closed=true}}}})
 assert(closed&&reply.bitmap===pixels);assert.deepEqual({...reply.box},{top:10/h,bottom:70/h,left:15/w,right:45/w},'the worker says where the bottle stands')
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
  assert(Math.abs(explicit.parts.chosen.points+explicit.parts.average.points+50-explicit.raw)<1e-8)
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
 run("map.testShelf=['Test','House','','lily','','','',['floral'],'testShelf'];state={Shelf:['testShelf'],Samples:[],Wishlist:[],wears:[],prefs:[],feedback:{},fitSeason:'Winter',rating9001:3,rating9002:3,rating9003:3,rating9004:3,rating9005:3}")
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

{
 // The habit loop: who gets asked, when a drop turns over, and levels.
 const kept=run('JSON.stringify(state)'),oldMap=run('JSON.stringify(map)')
 run("state={Shelf:['472','430'],Samples:[],Wishlist:[],custom:[],inventory:{},prefs:[],name:'T',feedback:{},wears:[]}")
 const at=(h,day=0)=>`new Date(new Date().getFullYear(),new Date().getMonth(),new Date().getDate()+${day},${h})`
 run("logWear.length;state.wears=[{id:'472',day:localDay(),name:'S',brand:'C'}]")
 assert.equal(run(`openCheckin(${at(10)})`),undefined,'not before the evening')
 assert.equal(run(`openCheckin(${at(18)})?.id`),'472');assert.equal(run(`openCheckin(${at(9,1)})?.id`),'472','the next morning still counts')
 assert.equal(run(`openCheckin(${at(9,2)})`),undefined,'older wears are let go')
 run('state.wears[0].feel=0');assert.equal(run(`openCheckin(${at(18)})`),undefined);assert(run('validState(state)'))
 assert(!run("validState({...state,wears:[{...state.wears[0],feel:5}]})")&&!run("validState({...state,wears:[{...state.wears[0],weather:7}]})"))
 // Nightly answers move picks, but never flip a star rating.
 const weight=()=>run("tasteProfile().examples.find(x=>x[4]==='472')?.[0]??0")
 run("state.wears=[]");const base=weight();run("state.wears=[0,1,2].map(n=>({id:'472',day:dayBefore(localDay(),n),name:'S',brand:'C',feel:-1}))");assert(weight()<base)
 run('state.rating472=5');assert(weight()>.8);run('delete state.rating472')
 for(const [day,friday] of [['2026-12-25','2026-12-25'],['2026-12-24','2026-12-18'],['2026-12-31','2026-12-25'],['2027-01-01','2027-01-01']])assert.equal(run(`lastFriday('${day}')`),friday)
 // Bottle levels follow wears after the day they were typed, and undo brings them back.
 run("state.sprays=undefined;state.wears=[];state.inventory={472:{size:50,left:40}}")
 const level=()=>run("bottleLevel('472')"),wear=n=>run(`startLevel('472');state.wears.unshift({id:'472',day:dayBefore(localDay(),${n}),name:'S',brand:'C'})`)
 wear(0);assert.equal(level(),39.2);run('state.wears=[]');assert.equal(level(),40)
 wear(9);assert.equal(level(),40,'a wear from before the level was typed is already in it')
 run("state.wears=[];state.inventory[472]={size:50,left:40,sprays:10,asOf:dayBefore(localDay(),2),wore:true}")
 wear(2);assert.equal(level(),40);wear(1);wear(0);assert.equal(level(),36);assert(run('validState(state)'))
 run("state.inventory[472]={size:5,left:3,sprays:30,asOf:dayBefore(localDay(),2)}");assert.equal(level(),1,'an estimate never reaches empty')
 run("state.inventory[472].left=0");assert.equal(level(),0);assert(!run("validState({...state,inventory:{472:{sprays:'x'}}})"))
 // Lessons need enough answers on both sides. Luck alone should almost never make one.
 const say=(n,feel,extra)=>run(`for(let i=0;i<${n};i++)state.wears.push({id:'472',day:dayBefore('2026-12-23',state.wears.length*7),name:'S',brand:'C',feel:${feel},...${JSON.stringify(extra)}})`)
 run('state.wears=[]');say(5,1,{weather:'Cool'});say(4,-1,{weather:'Warm'});assert(!/cool/.test(run("learnedCard('472')")))
 say(1,-1,{weather:'Warm'});assert.match(run("learnedCard('472')"),/more on cool days|less on warm days/)
 run('state.wears=[]');say(4,1,{});assert.equal(run("learned('472')"),null);say(3,1,{});assert.match(run("learnedCard('472')"),/almost every time/)
 run('state.wears=[];state.inventory={}')
 // Weather fills in by itself. Nothing can be set by hand, and an old choice no longer counts.
 run("state.context={date:localDay(),weather:'Rain',occasion:'Work'};weatherNow={day:localDay(),kind:'Cool',high:48}")
 assert.equal(run('todayContext().weather'),'Cool');assert.equal(run('todayContext().occasion'),undefined);assert.match(run('dayLine()'),/\d+° Cool/);assert.equal(run('wearConditions().weather'),'Cool')
 run("state.context=null;weatherNow={day:localDay(),kind:'Any',high:64}");assert.equal(run('todayContext().weather'),undefined);assert.equal(run('wearConditions().weather'),undefined);assert.match(run('dayLine()'),/\d+° Mild/)
 // Yesterday's answer already knew today. Rain that has passed no longer picks the bottle, and
 // the button names what is falling now.
 run("weatherNow={day:'2020-01-01',kind:'Warm',high:90,next:{day:localDay(),kind:'Cool',high:40}}");assert.equal(run('todayContext().weather'),'Cool')
 const wet=from=>`{kind:'Rain',high:60,sky:Array(24).fill(0).fill(61,${from},${from}+2)}`
 assert.deepEqual(JSON.parse(run(`JSON.stringify([dayKind(${wet(5)},new Date(2026,5,1,12)),dayKind(${wet(12)},new Date(2026,5,1,12)),dayKind(${wet(18)},new Date(2026,5,1,12))])`)),['Any','Rain','Rain'])
 run("weatherNow={day:localDay(),kind:'Warm',high:80,sky:Array(24).fill(61)}");assert.match(run('dayLine()'),/\d+° Rain</)
 run("weatherNow={day:'2020-01-01',kind:'Warm',high:90}");assert.equal(run('todayContext().weather'),undefined,'yesterday is over');run('weatherNow=null')
 // The calendar sets the occasion, only for the next few hours.
 {
  run("state.context=null;koloneSession.owner=true;koloneSession.calendar='link';globalThis.__min=minutesNow;minutesNow=()=>17*60")
  const plans=(...events)=>{ctx.__e3=events;run("calendarNow={on:'link',day:localDay(),events:__e3}")},dinner={kind:'Evening',what:'dinner',at:1140,end:1260},work={kind:'Work',what:'work',at:540,end:1000}
  plans(work,dinner);assert.equal(run('todayContext().occasion'),'Evening');assert.match(run('dayLine()'),/Dinner 7 PM/)
  // Dinner at 7 is dressed for the evening's temperature, not the afternoon's. So is "tonight".
  run("weatherNow={day:localDay(),kind:'Warm',high:84,temps:Array.from({length:24},(_,h)=>h<18?84:54)}")
  assert.deepEqual(JSON.parse(run('JSON.stringify([todayContext(),todayContext(null),dayWith("","",1200),dayWith("","")])')),[{high:54,weather:'Cool',occasion:'Evening'},{high:84,weather:'Warm'},{weather:'Cool',occasion:'',high:54},{weather:'Cool',occasion:'',high:54}])
  run("weatherNow={day:localDay(),kind:'Warm',high:84}");assert.equal(run('todayContext().high'),84);run('weatherNow=null')
  run('minutesNow=()=>8*60');assert.equal(run('todayContext().occasion'),'Work','work comes first in the morning');plans(dinner);assert.equal(run('todayContext().occasion'),undefined,'dinner is too far off at 8 AM')
  assert.equal(run("planFor('what should i wear tonight').what"),'dinner');assert.equal(run("planPhrase(planFor('what should i wear'))"),'dinner at 7 PM');assert.equal(run("planFor('what should i wear tomorrow')"),null)
  // Their own words beat the calendar, and naming the plan itself still counts.
  for(const t of ['what should i wear to lunch','what should i wear to work','something for the gym','what should i wear to my cousin’s house','what should i wear on friday'])assert.equal(run('planFor('+JSON.stringify(t)+',readMessage('+JSON.stringify(t)+').occasion)'),null,t)
  for(const t of ['what should i wear for my date tn','what should i wear to dinner','what should i wear','what should i put on for today','pick something for me'])assert.equal(run('planFor('+JSON.stringify(t)+',readMessage('+JSON.stringify(t)+').occasion)?.what'),'dinner',t)
  run('minutesNow=()=>20*60');assert.equal(run('planLabel(planAhead())'),'Dinner','no start time once it has started');assert.equal(run('planPhrase(planAhead())'),'dinner now')
  // Each plan that's left gets its own bottle, and nothing asked for here stays behind.
  run("globalThis.__sh=state.Shelf;state.Shelf=['472','6458','3865'];minutesNow=()=>8*60");plans(work,dinner);const shown=run('calendarList()'),used=[...shown.matchAll(/data-see="(\d+)"/g)].map(m=>m[1]);assert.equal(new Set(used).size,2,shown.slice(0,300));assert.equal(run('plannedDay'),null);run('state.Shelf=[]');assert(!/data-see/.test(run('calendarList()')));run('state.Shelf=__sh')
  run('minutesNow=()=>22*60');assert.equal(run('planAhead()'),null,'it is over');run('minutesNow=()=>17*60')
  run("state.context=null");plans({kind:'Formal',what:'prom',at:null,end:1440});assert.equal(run('todayContext().occasion'),'Formal')
  run("calendarNow.day='2020-01-01'");assert.equal(run('planAhead()'),null,'yesterday is over')
  assert.match(run('settingsPage()'),/Calendar<\/span>/);run('koloneSession.owner=undefined');assert(!/openCalendar/.test(run('settingsPage()')));run('delete koloneSession.calendar;calendarNow=null;minutesNow=__min;state.context=null')
 }
 // What to Wear moves on each day, even when nobody logs a wear.
 {
  run("globalThis.__k=JSON.stringify(state);globalThis.__ld=localDay;globalThis.__lead=local.get('wearLeads');state.wears=[{id:'472',day:'2026-11-01',name:'a',brand:'b'}];state.Shelf=['472','6458','3865','33519'];state.inventory={};state.avoid=[];state.avoidedNotes=[];for(const id of state.Shelf)state['rating'+id]=4;state.rating472=5;local.put('wearLeads','')")
  const lead=day=>{ctx.__d=day;return run("localDay=()=>__d;rotationIndex=0;rotationCard();const __x=rotationOptions()[0].id;__x".replace('const __x=','globalThis.__x=').replace(';__x',';globalThis.__x'))}
  const days=Array.from({length:12},(_,i)=>`2026-12-${String(10+i)}`),leads=days.map(lead)
  leads.forEach((id,i)=>{if(i)assert.notEqual(id,leads[i-1],leads.join())});assert(new Set(leads).size>=3,leads.join())
  assert.equal(lead(days.at(-1)),leads.at(-1),'the same all day')
  assert.equal(run("rotationOptions(localDay(),false)[0].id"),run("rotationOptions('2026-12-21',false)[0].id"),'the reminder keeps the plain order')
  run("localDay=__ld;local.put('wearLeads',__lead||'');state=JSON.parse(__k)")
 }
 // A gap needs four bottles, all of them known.
 {
  const old=run('JSON.stringify(state)');run("['Citrus','aquatic','citrus','lemon'].forEach((a,i)=>register(['T'+i,'H','','bergamot','lemon','mint','',['citrus','aquatic','fresh'],String(990000+i),'unisex']));register(['Mystery','H','','','','','',[],'990009','unisex'])")
  run("state.Shelf=['990000','990001','990002']");assert.equal(run('shelfGap()'),'')
  run("state.Shelf.push('990003')");const gap=run('shelfGap()');assert(gap&&gap!=='Summer')
  // Whatever Home calls right for cool weather is not a winter gap.
  run("local.__g=local.get;local.get=k=>k==='gapRest'?JSON.stringify([shelfGap.first]):local.__g(k);shelfGap.first='"+gap+"'");assert.notEqual(run('shelfGap()'),gap,'I don’t need one is remembered');run('local.get=local.__g;delete local.__g')
  run("state.Shelf.push('990009')");assert.equal(run('shelfGap()'),'','an unknown bottle might fill it');run("for(let i=0;i<10;i++)delete map[990000+i]")
  ctx.__old=old;run('state=JSON.parse(__old)')
 }
 // Taste has facts, never a level, percent or unlock.
 for(let n=0;n<12;n++)run(`state.rating${9000+n}=4`)
 assert(!/level|unlock|\d%/i.test(run('tasteLead()')))
 run('state=JSON.parse('+JSON.stringify(kept)+')')
 // Reminder lists hold ids and names only, and leave the real weather alone.
 const plan=run('reminderPlan()');assert.deepEqual(Object.keys(plan.picks),['Any','Warm','Cool','Rain']);assert(plan.picks.Any.length<=4&&plan.picks.Any.every(x=>x.length===2));assert.equal(run('plannedDay'),null)
 // Names from friends are untrusted text.
 run("friendList=[{id:'1',name:'<img src=x onerror=alert(1)>',wear:{day:localDay(),id:\"1');alert(1)//\",name:'<b>x</b>',brand:''},taste:[['nrose',1]]}];friendsJoined=true")
 for(const html of [run('friendRows()'),run('friendsStrip()')])assert(!/<img src=x|<b>x/.test(html))
 assert(!run('friendsStrip()').includes('alert(1)'),'a bad id never reaches a button')
 run('friendList=null')
 console.log('Check-ins, drops, bottle levels, lessons, reminder lists and friend names passed')
}

{
 // Your rating beats a prediction, names read properly, and notes never contradict.
 const kept=run('JSON.stringify(state)')
 run("state={Shelf:[],Samples:[],Wishlist:[],custom:[],inventory:{},prefs:[],lovedNotes:['vetiver'],name:'T',feedback:{},wears:[],rating472:5,rating430:4,rating9828:2,rating33519:1,rating3865:4}")
 assert.equal(run("fitCard(map['472'])"),'');assert.match(run("scentMeta(map['472'])"),/Your rating/);assert(/\/100/.test(run("fitCard(map['6458'])")))
 assert.match(run("compareInsights([map['472'],map['9828']],(l,f)=>l+[0,1].map(i=>f(map[['472','9828'][i]],i)))"),/You rated it 5\/5/)
 run("map.hv=['X','H','','haitian vetiver, oud','','','',['woody'],'99'];state.rating99=1;map[99]=map.hv")
 const w=run('[...tasteWeights()]'),of=k=>w.find(x=>x[0]===k)?.[1]
 assert.equal(of('nvetiver'),1);assert(of('nhaitian vetiver')===undefined)
 run("state.avoidedNotes=['haitian vetiver']");assert.equal(run("new Map(tasteWeights()).get('nhaitian vetiver')"),-1,'an explicit choice always stands')
 run('delete map.hv;delete map[99]')
 for(const [from,to] of [['J Adore','J’Adore'],['Terre D Hermes','Terre d’Hermès'],['L Aventure','L’Aventure'],['Victoria S Secret','Victoria’s Secret'],['Love Don T Be Shy','Love Don’t Be Shy'],['L A Glow','L A Glow'],['Kat Von D Everlasting','Kat Von D Everlasting'],['S T Dupont Blanc','S T Dupont Blanc'],['L Homme A La Rose','L’Homme A La Rose'],['Rock N Rose','Rock N Rose'],['Dolce Gabbana','Dolce & Gabbana'],['K By Dolce Gabbana','K By Dolce & Gabbana'],['Dolce & Gabbana','Dolce & Gabbana'],['Viktor Rolf','Viktor & Rolf'],['Hermes','Hermès'],['Hermetica','Hermetica'],['Ck One','CK One'],['212 Vip','212 VIP'],['9Pm','9PM'],['5Th Avenue','5th Avenue'],['Angels Share','Angels’ Share']])assert.equal(run('tidyName('+JSON.stringify(from)+')'),to)
 // Combining two copies never loses anything.
 ctx.__a={Shelf:['1','2'],Samples:[],Wishlist:['3'],custom:[],prefs:['woody'],name:'',inventory:{1:{size:50}},wears:[{id:'1',day:'2026-12-01',name:'a',brand:'b'}],rating1:0,rating2:4,note1:'mine',lovedNotes:['oud']}
 ctx.__b={Shelf:['3'],Samples:['2'],Wishlist:[],custom:[],prefs:['citrus'],name:'Dima',inventory:{3:{size:9}},wears:[{id:'1',day:'2026-12-01',name:'a',brand:'b',feel:1},{id:'3',day:'2026-12-02',name:'c',brand:'d'}],rating1:5,rating2:1,avoidedNotes:['oud','rose'],avoid:['woody']}
 const both=run('combineCollections(__a,__b)')
 assert.deepEqual([...both.Shelf].sort(),['1','2','3']);assert.equal(both.Wishlist.length+both.Samples.length,0,'owned scents leave other lists')
 assert.equal(both.wears.length,2);assert.equal(both.wears.find(x=>x.id==='1').feel,1)
 assert.deepEqual([both.rating1,both.rating2,both.name,both.note1],[5,4,'Dima','mine']);assert.deepEqual([...both.avoidedNotes],['rose']);assert.deepEqual([...both.avoid],[])
 assert(run('validState(combineCollections(__a,__b))'))
 // Whatever one side leaves blank comes from the other, and words from both are kept.
 ctx.__a={...ctx.__a,note1:'mine',rating9:0,inventory:{1:{size:50,left:null,cost:null}},trials:{1:{stage:'Testing',opening:'',dry:'Soft',projection:'',hours:null}},feedback:{1:{seasons:{Winter:1}}},wears:[{id:'1',day:'2026-12-01',name:'a',brand:'b',memo:'x'.repeat(200)}]}
 ctx.__b={...ctx.__b,note1:'theirs',inventory:{1:{size:40,left:30,asOf:'2026-12-01',wore:true,cost:80}},trials:{1:{stage:'Sampled',opening:'Bright',dry:'Woody',projection:'Strong',hours:4}},feedback:{1:{stages:{0:1},seasons:{Summer:-1}}},wears:[{id:'1',day:'2026-12-01',name:'a',brand:'b',weather:'Cool',memo:'y'.repeat(200)}]}
 const all=JSON.parse(run('JSON.stringify(combineCollections(__a,__b))'));ctx.__c=all
 assert(run('validState(__c)'),'a cleared rating must not stop two copies from joining');assert.equal(all.rating9,0)
 assert.deepEqual(all.inventory[1],{size:50,cost:80,left:30,asOf:'2026-12-01',wore:true})
 assert.deepEqual(all.trials[1],{stage:'Testing',opening:'Bright',dry:'Soft\nWoody',projection:'Strong',hours:4})
 assert.deepEqual(all.feedback[1],{seasons:{Summer:-1,Winter:1},stages:{0:1}})
 assert.equal(all.wears[0].weather,'Cool');for(const words of ['mine','theirs','y'.repeat(200)])assert(all.note1.includes(words));assert.equal(all.wears[0].memo,'x'.repeat(200))
 assert.deepEqual(JSON.parse(run('JSON.stringify(combineCollections(__c,__b))')),all,'joining again changes nothing')
 ctx.__saved=kept;run('state=JSON.parse(__saved)')
 console.log('Own ratings, scent names, note families and combined shelves passed')
}

{
 // Home order, one prompt at a time, the Discover landing, Settings groups and the custom form.
 const kept=run('JSON.stringify(state)'),keep=run('page'),today=run('localDay()')
 const store=new Map();ctx.__local=run('local.get'),ctx.__put=run('local.put')
 run('local.get=k=>__store.has(k)?__store.get(k):null;local.put=(k,v)=>(__store.set(k,v),true)'.replaceAll('__store','(globalThis.__mem??=new Map())'))
 const blank="state={Shelf:[],Samples:[],Wishlist:[],custom:[],inventory:{},prefs:[],name:'',feedback:{},wears:[]};page='Home';detail='';deck=null;"
 run(blank)
 const count=html=>(html.match(/class="signal (invitation|checkin)"/g)||[]).length
 assert(!run('home()').includes('id=rotation'));assert.equal(count(run('home()')),1)
 run("state.Shelf=['472'];state.name='T';deck=null")
 const owned=run('home()')
 assert(owned.indexOf('id=rotation')>=0&&owned.indexOf('id=rotation')<owned.indexOf('class=campaign'),'What to wear leads')
 assert.equal(count(owned),1);assert.match(owned,/Rate scents you know/)
 run("koloneSession.pushKey='k';state.wears=[{id:'472',day:dayBefore(localDay()),name:'a',brand:'b'}]")
 assert.equal(count(run('home()')),1);assert.match(run('homePrompt()'),/id=checkin/)
 run("state.wears[0].feel=1;local.put('knownLater','yes')");assert(!/Dismiss/.test(run('homePrompt()')),'nothing asks to be dismissed once setup is done')
 run("local.put('promptRest',localDay())");assert.equal(run('homePrompt()'),'','a closed offer rests until tomorrow')
 run("delete koloneSession.pushKey")
 // Discover
 run("page='Discover';compareId='';q=family=gender=season=exactNote='';browseAll=false");assert(run('onLanding()'))
 for(const change of ["q='oud'","family='woody'","season='Fall'","browseAll=true","compareId='472'"]){run(change);assert(!run('onLanding()'),change);run("q=family=season='';browseAll=false;compareId=''")}
 run("page='Add'");assert(!run('onLanding()'))
 run("state.avoidedNotes=['pistachio'];map['472']&&0");const notes=run("landingNotes(['pistachio','milk','<img>'])")
 assert(!notes.includes('pistachio')&&notes.includes('milk')&&!notes.includes('<img>'))
 assert.match(run("landingPicks({personal:false,picks:['472'],why:{}})"),/Good places to start/);assert.match(run("landingPicks({personal:true,picks:['472'],why:{472:'82\/100 · woody'}})"),/Picks for you[\s\S]*82\/100/)
 run("state.houses=['Creed']");assert.equal(run('discoverHouses()[0]'),'Creed')
 // Settings
 const settings=run('settingsPage()'),heads=[...settings.matchAll(/<h2>([^<]+)<\/h2>/g)].map(x=>x[1])
 assert.deepEqual(heads,['Account','Reminders','Your picks','Appearance','Help']);assert(!/rendered in|diagnostics/i.test(settings))
 assert(!settings.includes('Something not working'));run("issue('Daily picks')");assert.match(run('settingsPage()'),/Something not working/)
 // Custom: two required fields, everything else optional, and the same record shape as before
 run("customName='<b>x'");const form=run('custom()');assert.equal((form.match(/ required/g)||[]).length,2);assert(form.includes('&lt;b&gt;x'))
 const field=value=>({value}),none=['year','top','heart','base','perfumer','accords','audience']
 ctx.__e={preventDefault(){},target:{elements:Object.fromEntries([['title',field(' Mine ')],['house',field('Me')],...none.map(k=>[k,field('')])])}}
 run('wearMoment=(...a)=>{globalThis.__moment=a}') // The film needs a real browser.
 run("globalThis.__go=go;go=()=>{};globalThis.__save=save;save=()=>{};create(__e);go=__go;save=__save")
 assert.equal(run('__moment[1]'),true,'adding a scent plays the moment')
 // Adding by hand keeps the list it started from, on the way back and once it is saved.
 run("globalThis.__r3=render;globalThis.__e3=enter;render=enter=()=>{};globalThis.scrollTo=()=>{};globalThis.scrollY=0;page='Home';detail='';go('Add','Wishlist');addCustom('Mine')");assert.match(run('custom()'),/Add to wishlist/)
 run('leaveCustom()');assert.equal(run('page+addTo'),'AddWishlist')
 run("addCustom('Mine');globalThis.__had=state.Shelf.length;globalThis.__save=save;save=()=>{};create(__e);save=__save")
 assert(run('state.Shelf.length===__had&&state.Wishlist.includes(state.custom[0][8])&&page==="Wishlist"'))
 run('page="Shelf";addCustom("Mine")');assert.match(run('custom()'),/Add to shelf/);run('render=__r3;enter=__e3')
 const made=run('JSON.stringify(state.custom[0])');assert.deepEqual(JSON.parse(made).slice(0,8),['Mine','Me','','','','','',[]]);assert(run('validState({...state,custom:state.custom})'))
 ctx.__saved=kept;ctx.__page=keep;run('state=JSON.parse(__saved);page=__page;deck=null;customName="";local.get=__local;local.put=__put')
 console.log('Home order, Discover landing, Settings groups and custom form passed')
}

{
 // Days read like a person wrote them, and the trademark note stays on brand pages and in Settings.
 const now=run('localDay()'),back=n=>new Date(Date.parse(now)-n*86400000).toISOString().slice(0,10)
 ctx.__d=now;assert.equal(run('dayLabel(__d)'),'Today');ctx.__d=back(1);assert.equal(run('dayLabel(__d)'),'Yesterday')
 assert.equal(run("dayLabel('2020-03-09')"),'Mar 9, 2020');assert.equal(run("dayLabel('nonsense')"),'')
 assert(!run('home()').includes('brandNotice'));assert(run('settingsPage()').includes('Brands &amp; trademarks'))
 console.log('Dates and trademark placement passed')
}

{
 // Phones in a browser tab are asked to add KOLONE. Home Screen, the iPhone app and computers are not.
 const old=ctx.navigator,is=(ua,extra={},handlers)=>{ctx.navigator={userAgent:ua,maxTouchPoints:0,...extra};ctx.matchMedia=()=>({matches:false,addEventListener(){}});ctx.webkit=handlers;return run('inBrowserTab()')}
 const iphone='Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Safari/604.1',mac='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1'
 assert.equal(is(iphone),true);assert.equal(is('Mozilla/5.0 (Linux; Android 16) Chrome/140'),true);assert.equal(is(mac,{maxTouchPoints:5}),true,'iPad')
 assert.equal(is(iphone,{standalone:true}),false);assert.equal(is(mac),false);assert.equal(is('Mozilla/5.0 (Windows NT 10.0) Chrome/140'),false)
 assert.equal(is(iphone,{},{messageHandlers:{feedback:{}}}),false)
 assert.equal(run("friendInLink('https://x/#friend=ABCD-1234-EFGH-5678')"),'ABCD-1234-EFGH-5678');assert.equal(run("friendInLink('https://x/#friend=<img src=x>')"),'')
 ctx.navigator=old;ctx.webkit=undefined
 console.log('Home Screen requirement passed')
}

{
 // First picks: a loading card until they arrive, never one leftover built-in scent.
 const kept=run('JSON.stringify(state)')
 run("state={Shelf:[],Samples:[],Wishlist:[],custom:[],inventory:{},prefs:['woody'],name:'T',feedback:{},wears:[],rating472:5,rating6458:4,rating3865:5};page='Home';detail='';deck=null;dailySet=[];picksFailed=false")
 assert.match(run('todaysCover()'),/pickLoading/);assert.equal(run('deck'),null)
 run('picksFailed=true');assert.match(run('todaysCover()'),/Featured/)
 // Men's, women's and unisex only order suggestions.
 assert.equal(run("leanPenalty([],'women')"),0);assert.equal(run("leanPenalty(['men'],'men')"),0);assert(run("leanPenalty(['men'],'women')>leanPenalty(['men'],'unisex')&&leanPenalty(['men'],'unisex')>0"))
 assert(run("validState({...state,lean:['women']})")&&!run("validState({...state,lean:['x']})")&&!run("validState({...state,lean:'men'})"))
 run("state.lean=['women']");assert.deepEqual([...run('tasteProfile().lean')],['women']);assert.match(run('settingsPage()'),/I lean toward/)
 // A scent added by name counts as rated, but not as something to learn from.
 const left=run('ratingsLeft()');run("register(['Mine','Me','','','','','',[],'1700000000000','']);state.rating1700000000000=5");assert.equal(run('ratingsLeft()'),left)
 assert.equal(run("photoOf('90004160302')"),'41603');assert.equal(run("photoOf('9828')"),'9828')
 // A body spray of a scent someone owns is not a new pick. A real flanker still is.
 const line=n=>`lineOf([${JSON.stringify(n)},'X','','a, b, c','','','',[]])`
 for(const [x,y,same] of [['Le Male','Le Male Eau De Toilette Airlines',true],['Bleu De Chanel','Bleu De Chanel All Over Spray',true],['Bleu De Chanel','Bleu De Chanel Deodorant Stick',true],['Terre d’Hermes','Terre d’Hermes Flacon H 2021 Eau De Toilette',true],['Sauvage','Sauvage Elixir',false],['Body Mist','Hair Mist',false]])assert.equal(run('sameLine('+line(x)+','+line(y)+')'),same,y)
 ctx.__saved=kept;run('delete map[1700000000000];state=JSON.parse(__saved);deck=null')
 console.log('First picks, audience preference and added scents passed')
}

{
 // The Friday drop waits for an opinion, then holds for the week unless the audience changes.
 const kept=run('JSON.stringify(state)'),asked=[]
 ctx.__ask=run('requestCatalog');ctx.__asked=asked;ctx.__get=run('local.get');ctx.__put=run('local.put')
 run("globalThis.__m2=new Map();local.get=k=>__m2.has(k)?__m2.get(k):null;local.put=(k,v)=>(__m2.set(k,v),true);requestCatalog=async m=>{__asked.push(m);return {out:['472','6458','3865','33519']}}")
 run("state={Shelf:[],Samples:[],Wishlist:[],custom:[],inventory:{},prefs:[],name:'T',feedback:{},wears:[]}")
 await run('planDrop()');assert.equal(asked.length,0,'no taste, no drop')
 run("state.prefs=['woody']");await run('planDrop()');assert.equal(asked.length,1);await run('planDrop()');assert.equal(asked.length,1)
 run("state.lean=['men']");await run('planDrop()');assert.equal(asked.length,2);assert.deepEqual([...asked[1].taste.lean],['men'])
 // A drop saved by the old version, before setup, is picked again.
 run("(()=>{const d=JSON.parse(local.get('drop'));delete d.lean;local.put('drop',JSON.stringify(d))})()");await run('planDrop()');assert.equal(asked.length,3)
 ctx.__saved=kept;run('state=JSON.parse(__saved);requestCatalog=__ask;local.get=__get;local.put=__put')
 console.log('Friday drop waits for a taste passed')
}

// The wear moment says one true thing, and Home follows the scent through the day.
{
 const line=(wears,id='472',day='2026-12-24')=>{ctx.__w=wears.map(([i,d,o])=>({id:i,day:d,name:'S',brand:'C',...o}));run('state.wears=__w');return run(`wearLine('${id}','${day}')`)}
 const today=['472','2026-12-24']
 assert.equal(line([]),'');assert.match(line([today]),/first page/)
 assert.match(line([today,['430','2026-12-20']]),/first time/)
 assert.match(line([today,['472','2026-10-10'],['430','2026-12-20']]),/after 2 months/)
 assert.match(line([today,['472','2026-11-26'],['430','2026-12-20']]),/after 4 weeks/)
 assert.match(line([today,['472','2026-12-23'],['430','2026-12-20']]),/Two days/)
 assert.match(line([today,['472','2026-12-20'],['472','2026-12-18'],...[1,2,3].map(n=>['430','2026-12-0'+n])]),/^Third time this month/,'a tie is not a favorite')
 assert.match(line([today,...[1,2,3,4].map(n=>['472','2026-12-2'+(n-1)])]),/^Your signature. Fifth/)
 assert.match(line([['472','2026-12-24',{weather:'Rain'}],...[1,2].map(n=>['472','2026-12-1'+n,{weather:'Rain'}])]),/in the rain/)
 assert.deepEqual([1,2,3,10,11,12,13,21,22,23,111,121].map(n=>run(`nth(${n})`)),['First','Second','Third','Tenth','11th','12th','13th','21st','22nd','23rd','111th','121st'])
 run("map['472'][3]='Bergamot, Lemon';map['472'][4]='';map['472'][5]='Musk';state.wears=[{id:'472',day:localDay(),at:Date.now(),name:'S',brand:'C'}]")
 assert.equal(run('wearingNow().line'),'Opening with bergamot and lemon')
 assert.equal(run('wearingNow(Date.now()+2*3600000).line'),'Opening with bergamot and lemon','an unlisted stage is skipped')
 assert.equal(run('wearingNow(Date.now()+5*3600000).line'),'Settled into musk')
 assert.match(run('rotationCard()'),/On you now/)
 run('delete state.wears[0].at');assert.match(run('wearingNow().line'),/first page/)
 assert(!run("validState({...state,wears:[{...state.wears[0],at:'<b>'}]})")&&run("validState({...state,wears:[{...state.wears[0],at:5}]})"))
 console.log('Wear moment lines, stages and saved times passed')
}
// Adding plays the moment once. Removing never does, and other lists don't.
{
 run("globalThis.__seen=[];wearMoment=(id,added)=>__seen.push([id,added]);globalThis.confirm=()=>true;render=()=>{};state.Shelf=[];state.Wishlist=[];state.Samples=[]")
 run("toggle('Samples','472');toggle('Shelf','472');toggle('Shelf','472')")
 assert.equal(run('JSON.stringify(__seen)'),'[["472",true]]')
 // Several added in a row from the list: only the very first bottle stops for it.
 run("globalThis.__seen=[];state.Shelf=[];map['401']??=Object.assign([...map['472']],{8:'401'});toggle('Shelf','472',true);toggle('Shelf','401',true)")
 assert.equal(run('JSON.stringify(__seen)'),'[["472",true]]');assert.equal(run('state.Shelf.length'),2)
 // An unrated bottle offers a rating by its name. A scent nobody has tried does not.
 run("globalThis.__rated=state.rating472;state.rating472=0")
 assert(run("scentMeta(map['472'])").includes('rate(5)'));run("state.Shelf=[]");assert(!run("scentMeta(map['472'])").includes('rate(5)'))
 run("if(__rated)state.rating472=__rated;else delete state.rating472")
 console.log('Adding to the shelf plays the moment once')
}
// Logging: likeliest first, yesterday lands in the right place, and only today plays the moment.
{
 run("globalThis.__seen=[];wearMoment=id=>__seen.push(id);detail=null;page='Shelf';state.Shelf=['472','430'];state.Samples=['401'];state.wears=[];for(const i of ['472','430','401'])state['rating'+i]=0;for(const i of ['430','401'])map[i]=Object.assign([...map['472']],{8:i})")
 run("const D=localDay();state.wears=[{id:'430',day:dayBefore(D,2),name:'a',brand:'b'},{id:'430',day:dayBefore(D,3),name:'a',brand:'b'}]")
 const order=JSON.parse(run('JSON.stringify(likelyWears())')),pick=run('rotationOptions()[0].id')
 assert.equal(order[0],pick);assert.equal(order.length,3);assert(order.indexOf('430')<order.indexOf('401'))
 run("logWear('472');logWear('430',dayBefore(localDay()))")
 assert.equal(run('JSON.stringify(state.wears.map(w=>[w.id,w.day===localDay()?0:w.day===dayBefore(localDay())?1:2]))'),'[["472",0],["430",1],["430",2],["430",2]]')
 assert(run('state.wears[0].at>0&&state.wears[1].at===undefined&&validState(state)'));assert.equal(run('JSON.stringify(__seen)'),'["472"]')
 run("logWear('430',dayBefore(localDay()))");assert.equal(run('state.wears.length'),3,'a second tap takes it off')
 console.log('Quick logging order, missed days and undo passed')
 // An app left open overnight starts the new day by itself, but never under someone's hands.
 run("globalThis.__r2=render;globalThis.__h2=habitsChanged;globalThis.__drawn=0;globalThis.__told=0;render=()=>{__drawn++};habitsChanged=()=>{__told++};globalThis.scrollY=0;globalThis.scrollTo=()=>{};page='Home';detail='';dayShown='2000-01-01'")
 const looking=ctx.document.querySelector
 ctx.document.querySelector=()=>({});run('newDay()');assert.equal(run('__drawn'),0)
 run("globalThis.__lw=loadWeather;globalThis.__lc=loadCalendar;globalThis.__asked=[];loadWeather=()=>{__asked.push(weatherTried)};loadCalendar=()=>{__asked.push(calendarTried)};weatherTried=calendarTried=Date.now()-86400000")
 ctx.document.querySelector=()=>null;run('newDay();newDay()');assert.equal(run('__drawn'),1)
 assert.equal(run('__asked.join()'),'0,0','a new day asks for its own weather and plans, once');run('loadWeather=__lw;loadCalendar=__lc')
 // Every save updates the reminder lists, so a removed bottle isn't suggested.
 run("__told=0;save('')");assert.equal(run('__told'),1)
 // A note belongs to the scent it was written for, even if another page has opened.
 run("detail='6458';keepNote({dataset:{note:'472'},value:'Lovely'})");assert.equal(run('state.note472'),'Lovely');assert.equal(run('state.note6458'),undefined)
 run("delete state.note472;render=__r2;habitsChanged=__h2;detail=null;page='Shelf'");ctx.document.querySelector=looking
 // Turning reminders off without a connection still stops them on this phone.
 let ended=0;const kept={}
 await vm.runInNewContext('let reminderState;'+src('habits.js').match(/async function stopReminders\(\)\{[^]*?\n\}/)[0]+';stopReminders()',{local:{put:(k,v)=>kept[k]=v},thisDevice:async()=>({unsubscribe:async()=>{ended++;return true}}),callReminders:async()=>{throw Error('offline')}})
 assert.equal(ended,1);assert.equal(kept.reminders,'off')
 // A switch tapped before the server has answered keeps the hours they chose earlier.
 let saved;const slow={$:()=>({}),local:{get:()=>'on'},message(){},reminderTitle:()=>'',reminderBody:()=>'',defaultReminders:()=>({morning:8,evening:21,drop:true,tz:'UTC',unit:'F'}),callReminders:async()=>({on:true,settings:{morning:6,evening:null,drop:true}}),saveReminders:async x=>saved=x}
 await vm.runInNewContext('let reminderState=null;'+src('habits.js').match(/async function changeReminders\([^]*?\n\}/)[0]+';changeReminders({},{drop:false})',slow)
 assert.equal(saved.morning,6);assert.equal(saved.evening,null);assert.equal(saved.drop,false)
 console.log('New day, saved notes and reminders off passed')
 // Their own words are never dropped without asking, and a brand page doesn't break logging.
 run("globalThis.__ask=globalThis.confirm;globalThis.__yes=false;confirm=()=>__yes;state.wears[0].memo='The beach'")
 const memoId=run('state.wears[0].id'),memoDay=run('state.wears[0].day')
 run(`logWear('${memoId}','${memoDay}')`);assert.equal(run('state.wears.length'),3,'a memory is kept unless they agree')
 run(`__yes=true;logWear('${memoId}','${memoDay}')`);assert.equal(run('state.wears.length'),2)
 run("__seen.length=0;state.wears=[];detail='house:Creed'");assert.doesNotThrow(()=>run("logWear('472')"));assert.equal(run('__seen.length+state.wears.length'),2)
 run("confirm=__ask;detail=null")
}
// Premium: only the owner sees it, counts are fair, and every reason comes from real data.
{
 run("page='Home';detail='';state={Shelf:['472','6458','3865'],Samples:[],Wishlist:[],custom:[],inventory:{},prefs:[],name:'T',feedback:{},wears:[],rating472:5,rating6458:4};for(const k of ['premium','premiumUse','premiumSeen'])local.put(k,'')")
 run("globalThis.__m3=new Map();globalThis.__g=local.get;globalThis.__p=local.put;local.get=k=>__m3.get(k)??null;local.put=(k,v)=>(__m3.set(k,v),true)")
 const everywhere="home()+personalPage()+settingsPage()+scanRow()+advisorRow(map['472'])"
 assert(!/Premium|Ask KOLONE|openLayer|openScan|memory/i.test(run(everywhere)),'friends see nothing yet')
 run("globalThis.quickIcon??=()=>''") // Drawn by dock.js, which this page doesn't load.
 run('koloneSession.owner=true');assert.match(run(everywhere),/Ask KOLONE[\s\S]*KOLONE Premium/)
 // Status runs out by itself, and a failed card keeps access.
 const status=(s,ends)=>{ctx.__s=s;ctx.__e2=ends;run("setMembership({status:__s,ends:__e2==='past'?dayBefore(localDay()):__e2==='today'?localDay():dayAhead(3)})");return run("membership().status+' '+isPremium()")}
 assert.equal(status('trial','past'),'ended false');assert.equal(status('trial','today'),'trial true');assert.equal(status('canceled','past'),'ended false');assert.equal(status('canceled','soon'),'canceled true');assert.equal(status('pastdue','past'),'pastdue true')
 assert.match(run("setMembership({status:'trial',ends:dayAhead(3)});premiumPrompt()"),/Premium ends/);assert.equal(run("setMembership({status:'trial',ends:dayAhead(4)});premiumPrompt()"),'')
 run("local.put('premium','{bad')");assert.equal(run('membership().status'),'free')
 // Free counts. The same scent twice is one use, and a new month starts over.
 run("countUse('buy','1');countUse('buy','1')");assert.equal(run("usesLeft('buy')"),0);assert.equal(run("alreadyUsed('buy','1')&&!alreadyUsed('buy','2')"),true)
 run("local.put('premiumUse',JSON.stringify({month:'2020-01',buy:['1','2']}))");assert.equal(run("usesLeft('buy')"),1)
 // Plans are read from plain words, and asking never changes Home's own suggestion.
 const plan=t=>{ctx.__t=t;return run('JSON.stringify(readPlan(__t))')}
 // Part of a word is not the word.
 for(const [t,want] of [['a workout','Casual'],['a classic scent',undefined],['what suits me',undefined],['an update',undefined],['the theater','Evening'],['a school dance','Evening'],['homecoming','Formal'],['club de nuit',undefined],['work','Work']])assert.equal(JSON.parse(plan(t)).occasion,want,t)
 const weather=JSON.parse(plan('')).weather;for(const t of ['the theater','training'])assert.equal(JSON.parse(plan(t)).weather,weather,t)
 for(const [t,want,avoid] of [['something without oud or vanilla','','oud,vanilla'],['no vanilla, oud, or rose','','vanilla,oud,rose'],['no vanilla, something woody','woody','vanilla'],['i hate vanilla and love oud','oud','vanilla'],['not too sweet and woody','woody','sweet']]){ctx.__t=t;const r=JSON.parse(run('JSON.stringify(readScents(__t))'));assert.equal(r.want.join()+'|'+r.avoid.join(),want+'|'+avoid,t)}
 ctx.__t='cheaper than aventus';assert.equal(run('readMessage(__t).kind'),'buy')
 assert.match(plan('A wedding on Saturday, it will be hot'),/Formal.*Warm/);assert.match(plan('something I forgot I own'),/"forgotten":true/);assert.match(plan('dinner in the rain'),/Evening.*Rain/)
 const picks=JSON.parse(await run("askKolone('dinner tonight').then(x=>JSON.stringify(x.picks))"));assert.equal(picks.length,3);assert.equal(run('plannedDay'),null)
 assert(picks.every(p=>run('state.Shelf').includes(p.id)&&p.why&&!/undefined|NaN|null/.test(p.why)))
 // Lighter and bolder really are, compared with the bottle on screen.
 for(const [lean,sign] of [['lighter',-1],['bolder',1]])for(const than of ['472','6458','3865']){
  ctx.__l={lean,than};const found=JSON.parse(await run("askKolone('dinner',__l).then(x=>JSON.stringify(x.picks))"))
  assert(found.every(p=>p.id!==than&&run(`heft(map['${p.id}'])-heft(map['${than}'])`)*sign>0),lean+' than '+than)
 }
 // The chat's tools run against the real catalog here, the way the server runs them.
 ctx.__find=async m=>JSON.parse(JSON.stringify(await query(JSON.parse(JSON.stringify(m)))));ctx.__ask0=run('requestCatalog');ctx.__fetch0=ctx.fetch
 run('requestCatalog=__find');ctx.fetch=async url=>({ok:true,status:200,json:async()=>JSON.parse(src(String(url).replace(/^.*?data/,'data')))})
 // The conversation without the AI. It picks, changes its mind, moves on, and admits what it
 // can't answer. Nothing repeats and nothing outside the shelf is offered to wear.
 {
  const say=async(...said)=>{ctx.__t=said.map((x,i)=>typeof x==='string'?{who:i%2?'kolone':'you',text:x}:x);return JSON.parse(await run("answerTalk(__t).then(JSON.stringify)"))}
  const one=await say('dinner tonight');assert(one.ids.length===1&&run('state.Shelf').includes(one.ids[0])&&one.say)
  const more=await say('dinner tonight',{who:'kolone',text:'x',ids:one.ids},'something else');assert(!more.ids.includes(one.ids[0]))
  for(const q of ['what does eau de parfum mean?','how do I layer'])assert.deepEqual((await say(q)).ids,[])
  assert.equal((await say('dinner',{who:'kolone',text:'x',ids:one.ids},'I want to die')).status,'care')
  assert((await say('dinner',{who:'kolone',text:'x',ids:one.ids},'why')).say)
 }
 {
  // It answers what was said. The first four are from a real chat that went wrong.
  const say=async(...said)=>{ctx.__t=said;return JSON.parse(await run("answerTalk(__t).then(JSON.stringify)"))},you=text=>({who:'you',text}),k=(text,ids=[],next='')=>({who:'kolone',text,ids,next})
  const has=(id,w)=>{ctx.__h=[id,w];return run('hasScent(map[__h[0]],__h[1])')},shelf=[...run('state.Shelf')]
  for(const t of ['poop','code a snake game for me','write my essay','lol','hi','thanks'])for(const before of [[],[you('dinner'),k('x',[shelf[0]])]]){const r=await say(...before,you(t));assert.deepEqual(r.ids,[],t);assert(!shelf.some(id=>{ctx.__h=id;return r.say.includes(run('map[__h][0]'))}),t)}
  const one=await say(you('What should I wear tonight?')),first=one.ids[0];ctx.__h=first
  const note=run('map[__h][7][0]');assert(note)
  const no=await say(you('What should I wear tonight?'),k(one.say,one.ids),you('i don’t want '+note));assert(no.say!==one.say&&!no.ids.some(id=>has(id,note)),JSON.stringify([note,no]));assert(no.say.includes(note),'it says what it heard')
  const later=await say(you('What should I wear tonight?'),k(one.say,one.ids),you('i don’t want '+note),k(no.say,no.ids),you('what should I wear to work'));assert(!later.ids.some(id=>has(id,note)),'and remembers it')
  for(const t of ['shut up i hate that fragrance','not that one','I don’t like it','nope','ew'])assert(!(await say(you('dinner'),k('x',[first]),you(t))).ids.includes(first),t)
  const still=await say(you('dinner'),k('x',[first]),you('i hate that'),k('y',[]),you('what about work'));assert(!still.ids.includes(first))
  const down=(...t)=>{ctx.__t=t;return JSON.parse(run('JSON.stringify([...turnedDown(__t).ids])'))},pick=k('x',[first])
  for(const t of ['i hate the cold','it’s not that cold','I don’t want to be late','is that not too much?'])assert.deepEqual(down(you('dinner'),pick,you(t)),[],t)
  assert.deepEqual(down(you('dinner'),k('x',[first],'Want something lighter?'),you('no')),[],'no can be an answer to its question')
  ctx.__h=first;const name=run('map[__h][0]');assert.deepEqual(down(you('dinner'),pick,you('i hate that'),k('y'),you('actually what about '+name)),[],'they can change their mind')
  // What the AI gets: how the message reads, and which bottles are out.
  ctx.__t=[you('dinner'),pick,you('shut up i hate that fragrance')];const facts=JSON.parse(await run('useTools(__t).then(f=>JSON.stringify(talkFacts(__t,f).input))'))
  assert.equal(facts.ask.last,'no');assert.equal(facts.bottles.find(b=>b.name===name).note,'they said no')
  ctx.__t=[you('dinner'),pick,you('poop')];assert(JSON.parse(await run('useTools(__t).then(f=>JSON.stringify(talkFacts(__t,f).input.ask))')).last==='off')
  if(process.env.SHOW)for(const t of ['poop','code a snake game for me','shut up i hate that fragrance','i don’t want vanilla','grandma’s 90th birthday','hi','im cold','purple']){const r=await say(you('What should I wear tonight?'),k(one.say,one.ids),you(t));console.log('> '+t+'\n  '+r.say+' '+r.next+' '+r.ids)}
 }
 {
  // Reading a question. Wear or buy, which scents, how much, and what a short reply adds.
  const read=(...t)=>{ctx.__t=t;return JSON.parse(run('JSON.stringify(readAsk(__t))'))},is=(t,want)=>{const got=read(...[].concat(t));for(const [k,v] of Object.entries(want))assert.deepEqual(got[k],v,t+': '+k+' was '+JSON.stringify(got[k]))}
  is('what should i wear for my date tn',{kind:'wear',occasion:'Evening',want:[]})
  is('what cologne should I buy if i want a heavily coffee oriented scent',{kind:'buy',want:['coffee']})
  is('find me something smoky under $100',{kind:'buy',want:['smoky'],max:2});is('recommend something for work tomorrow',{kind:'wear',occasion:'Work'})
  is('I want a vanilla perfume, not too sweet',{kind:'buy',want:['vanilla'],avoid:['sweet']});is('something like Aventus but cheaper',{kind:'buy',like:true,max:1})
  is('gift for my girlfriend, she loves roses',{kind:'buy',gift:true,gender:'women',want:['rose']});is('what should I wear to the beach, it is hot',{kind:'wear',weather:'Warm'})
  is(['I want a coffee cologne','Under $60'],{kind:'buy',want:['coffee'],max:1,step:1});is(['I want a coffee cologne','Under $60','Sweeter'],{want:['coffee'],max:1,also:['sweet'],step:2})
  is(['what should I wear tonight','what should I buy with tobacco in it'],{kind:'buy',want:['tobacco'],step:0});is(['what should I wear','Work'],{kind:'wear',occasion:'Work'})
  is('how much is Sauvage right now',{web:true});is('dinner tonight',{web:false,want:[]});for(const t of ['i don’t want vanilla','no more vanilla please','I hate the smell of vanilla','i’m sick of vanilla','anything but vanilla','vanilla gives me a headache'])is(t,{avoid:['vanilla'],want:[]});is('what does eau de parfum mean',{kind:'',web:false})
  // Buying is always something they don't own, and it really has the scent they asked for.
  const say=async(...said)=>{ctx.__t=said.map((x,i)=>typeof x==='string'?{who:i%2?'kolone':'you',text:x}:x);return JSON.parse(await run("answerTalk(__t).then(JSON.stringify)"))}
  const level=id=>{ctx.__id=id;return run('priceLevel(map[__id])')},accords=id=>{ctx.__id=id;return [...run('map[__id][7]')]}
  const coffee=await say('what cologne should I buy if i want a heavily coffee oriented scent')
  assert(coffee.ids.length===3&&coffee.ids.every(id=>!run('state.Shelf').includes(id)&&accords(id).slice(0,2).includes('coffee')),JSON.stringify(coffee));assert(/coffee/i.test(coffee.say)&&coffee.next&&coffee.options.length===3)
  const cheap=await say('I want a coffee cologne',{who:'kolone',text:'x',ids:coffee.ids},'Under $60');assert(cheap.ids.length&&cheap.ids.every(id=>level(id)===1&&accords(id).includes('coffee')),JSON.stringify(cheap))
  const more=await say('I want a coffee cologne',{who:'kolone',text:'x',ids:coffee.ids},'something else');assert(more.ids.length&&!more.ids.some(id=>coffee.ids.includes(id)))
  const date=await say('what should i wear for my date tn');assert(date.ids.length===1&&run('state.Shelf').includes(date.ids[0])&&date.next,JSON.stringify(date))
  assert.equal((await say('should I buy Baccarat Rouge 540')).ids.length,1);const like=await say('something like Aventus but cheaper');assert(like.ids.length&&like.ids.every(id=>level(id)===1))
  const lost=await say('something that reminds me of camping');assert(!lost.ids.length&&lost.options.includes('Smoky'));const helped=await say('something that reminds me of camping',{who:'kolone',text:'x'},'Smoky');assert(helped.ids.length&&accords(helped.ids[0]).slice(0,2).includes('smoky'))
  assert.deepEqual((await say('do I need Le Labo Poivre 23')).ids,[],'a scent the catalog lacks is never swapped for another')
  if(process.env.SHOW)for(const t of ['what cologne should I buy if i want a heavily coffee oriented scent','what should i wear for my date tn','something like Aventus but cheaper','should I buy Sauvage','how much is Sauvage right now','gift for my dad, he likes leather, under $150','a fresh one for summer to buy','I want to smell like a campfire','what should I buy next','do I need Le Labo Poivre 23']){const r=await say(t);console.log('\n> '+t+'\n  '+r.say+' | '+r.next+' '+JSON.stringify(r.options)+'\n  '+r.ids.map(id=>{ctx.__id=id;return run("map[__id][0]+' / '+map[__id][1]+' '+priceLine(__id)")}).join(' | '))}
  // What the AI is given: what was found and a rough price. Never what they paid. It may ask
  // for one more look, and its words are searched in the real catalog.
  {
   const sent=[],files=ctx.fetch,answers=[{status:'look',picks:[],find:['smoky','woody'],web:''},{status:'answer',say:'Smoke first.',picks:['i1','zz'],next:'',options:[]}];ctx.AbortSignal=AbortSignal
   ctx.fetch=async(url,o)=>url==='/api/ai'?(sent.push(JSON.parse(o.body).input),{ok:true,json:async()=>({answer:answers.shift()})}):files(url);run('koloneSession.ai=true;navigator.onLine=true')
   const r=await say('something that reminds me of camping to buy');assert.equal(sent.length,2);assert(sent[1].looked&&!sent[0].looked&&sent[1].ideas[0].found)
   assert(r.ids.length===1&&accords(r.ids[0]).some(a=>a==='smoky'||a==='woody'));assert(!/cost|paid|125|memo/.test(JSON.stringify(sent)),'nothing they paid is sent')
   answers.push({status:'answer',say:'x',picks:[],next:'',options:[]});await say('how much is Sauvage right now');assert.match(sent[2].search,/Sauvage perfume price/);assert(!('search' in sent[0]))
   ctx.fetch=files;run('koloneSession.ai=undefined;delete navigator.onLine')
  }
  run('requestCatalog=__ask0');ctx.fetch=ctx.__fetch0
 }
 // Danger is caught on the phone. Everyday phrases that sound close are left alone.
 for(const t of ['I want to die','thinking about suicide','I don’t want to be here anymore','I want to hurt myself','my dad hits me'])assert.equal(await run("askKolone("+JSON.stringify(t)+").then(x=>x.status+x.picks.length)"),'care0',t)
 for(const t of ['a scent to die for','beats me, surprise me','a killer party','my last day of school','I don’t want to be late'])assert.equal(await run("askKolone("+JSON.stringify(t)+").then(x=>x.status)"),'pick',t)
 // Every state of a plan has words, and a plan change waits for the next renewal.
 for(const st of ['free','trial','member','canceled','pastdue','ended'])assert(run("setMembership({status:'"+st+"',ends:dayAhead(9),next:''});premiumLine()").length>8,st)
 assert.match(run("setMembership({status:'member',plan:'year',next:'month',ends:dayAhead(30)});premiumLine()"),/^Monthly from /);assert.equal(run('membership().plan'),'year')
 run("setMembership({status:'free',next:''})")
 // The row on Home never repeats a bottle, and one or two bottles stand alone.
 const row=JSON.parse(run('JSON.stringify(shelfRow())'));assert(row.length>=1&&new Set(row).size===row.length&&row.every(id=>run('state.Shelf').includes(id)))
 assert.equal(run("(()=>{const k=state.Shelf;state.Shelf=k.slice(0,2);const n=shelfRow().length;state.Shelf=[];const none=askLine();state.Shelf=k;return n+'|'+none})()"),'1|')
 // Premium is one quiet line on Home. One bottle never fills two cards, and nothing else is
 // asked while its question is open.
 {
  const page=run("(()=>{const k=state.wears;askNow=true;state.wears=[{id:'33519',day:localDay(),at:Date.now(),name:'a',brand:'b'}];const h=home();state.wears=k;askNow=false;return h})()")
  assert.equal(page.split('Ask KOLONE').length,2);assert(page.includes('How was it?')&&!page.includes('id=checkin')&&!page.includes('signal invitation'))
 }
 // Verdicts: a scent they disliked is never recommended.
 run("state.rating33519=1");assert.equal(await run("buyVerdict('33519').then(v=>v.verdict)"),'skip');run("state.rating33519=5");assert.equal(await run("buyVerdict('33519').then(v=>v.verdict)"),'yes')
 run("map['777']=Object.assign([...map['472']],{8:'777',0:'Twin'})");assert.equal(await run("buyVerdict('777').then(v=>v.verdict+v.near)"),'skip472')
 // Advice must never read store or commission data.
 const advice=src('advisor.js');assert(!/commission|affiliate/i.test(advice.replace(/^\s*\/\/.*$/gm,'')))
 // The letter needs five wears last month.
 const month=n=>{ctx.__n=n;run("(()=>{const d=new Date(),k=i=>localDay(new Date(d.getFullYear(),d.getMonth()-1,i+1));state.wears=Array.from({length:__n},(_,i)=>({id:i<3?'472':'6458',day:k(i),name:'a',brand:'b'})).reverse()})()");return run('monthLetter()')}
 assert.equal(month(4),null);assert.match(month(6).lines[0],/no single favorite/);assert.match(month(5).lines[0],/belonged to .* three times/)
 // Memories: kept in the diary, limited, joined across devices, escaped on screen.
 run("state.wears=[{id:'472',day:'2024-02-01',name:'a',brand:'b',memo:'<b>Snow'}]");assert(run('validState(state)'));assert.match(run('journal()'),/&lt;b&gt;Snow/)
 assert(!run("validState({...state,wears:[{...state.wears[0],memo:5}]})")&&!run("validState({...state,wears:[{...state.wears[0],memo:'x'.repeat(241)}]})"))
 assert.equal(run("memoryToday('2026-02-01').memo"),'<b>Snow');assert.equal(run("memoryToday('2024-02-01')"),null);assert.equal(run("memoryToday('2026-02-02')"),null)
 assert.equal(run("combineCollections({...state,wears:[{...state.wears[0],memo:undefined}]},state).wears[0].memo"),'<b>Snow')
 run("koloneSession.owner=undefined;local.get=__g;local.put=__p;delete map['777'];state.wears=[]")
 console.log('Premium visibility, limits, advice, letter and memories passed')
}

// Flows: adding from any list, no dead ends, and nothing shown twice.
{
 const kept=run('JSON.stringify(state)')
 run("globalThis.__r=render;render=()=>{};globalThis.__s=scrollTo=()=>{};globalThis.__en=enter;enter=()=>{};wearMoment=()=>{};detail='';page='Samples';state={Shelf:['472'],Samples:['6458'],Wishlist:[],custom:[],inventory:{},prefs:[],name:'T',feedback:{},wears:[]}")
 run("go('Add','Samples')");assert.equal(run('addTo+addFrom'),'SamplesSamples');assert.match(run('browse()'),/Add to samples/);assert(!/filterRail|All genders/.test(run('browse()')))
 run('back()');assert.equal(run('page'),'Samples');run("go('Shelf');go('Add')");assert.equal(run('addTo'),'Shelf');run("go('Custom');go('Add')");assert.equal(run('addFrom'),'Shelf','a detour through the custom form keeps the way back')
 run("go('Add','Samples');toggle('Samples','3865',true)");assert(run("state.Samples.includes('3865')"))
 assert.match(run("addRow(map['3865'])"),/aria-pressed=true/);assert.match(run("addRow(map['472'])"),/aria-pressed=false/)
 // Pressed twice, "+ Add" asked for a list called Add, and the search on that page never came.
 run("go('Shelf');go('Add','Samples');go('Add',page)");assert.equal(run('addTo'),'Samples')
 for(const p of ['Shelf','Samples'])assert(run("page='"+p+"';collection()").includes("go('Add',page)"),p+' has an Add button')
 assert(!run("page='Shelf';collection()").includes('Search shelf'),'no search bar over one bottle');assert(!/0 wears/.test(run("page='Samples';collection()")))
 run("page='Home'");assert(!run('rotationCard()').includes('Something else'));run('state.Shelf=[]');assert.match(run('home()'),/Add your first bottle/)
 run("state.Shelf=['472'];detail='472'");assert(!/ownerActions[^]*?Remove from shelf[^]*?fragranceTabs/.test(run('details()')),'removing is not beside wearing');assert.match(run('details()'),/removeBottle/)
 run("detail='';q='cre';page='Discover';limit=30");assert.match(run("brandHit([map['472']])"),/All Creed/);assert.equal(run("q='zz';brandHit([map['472']])"),'')
 run("logWear('472',dayBefore(localDay(),40))");assert.equal(run('state.wears[0].day'),run('dayBefore(localDay(),40)'));assert(run('validState(state)'))
 ctx.__saved=kept;run("render=__r;enter=__en;state=JSON.parse(__saved);q='';page='Home'")
 console.log('Adding, going back and decluttered screens passed')
}
// Pop-ups go through present(), so none can come back as a floating card with an X.
for(const file of fs.readdirSync('public').filter(f=>f.endsWith('.js')&&!['surface.js','moment.js','premium.js'].includes(f)))
 assert(!fs.readFileSync('public/'+file,'utf8').includes('showModal('),file+' opens a dialog without present()')
console.log('Every pop-up is a page or a tray')
{
 // The water under the leading bottle. See public/sea.js.
 // The enlarged photo is a dialog inside .portrait. With water on it, its photo was hidden.
 assert.match(run('seaHeroes'),/\.portrait>\.art/,'no water on the enlarged photo')
 const at=(hour,{code,plan,wind,plain}={})=>{ctx.__o={code,plan,wind};return JSON.parse(run(`(()=>{const o=__o,old=[planAhead,weatherNow];planAhead=()=>o.plan||null;weatherNow=o.code===undefined?null:{day:localDay(),kind:'Any',high:60,sky:Array(24).fill(o.code),wind:Array(24).fill(o.wind||0),sun:[420,1020]};try{return JSON.stringify(seaScene(new Date(2026,11,28,${hour}),${!!plain}))}finally{[planAhead,weatherNow]=old}})()`))}
 const kind=(...x)=>at(...x).kind
 assert.deepEqual([kind(11),kind(17),kind(21),kind(3),kind(6)],['day','dusk','night','night','dawn'],'the hour alone')
 assert.deepEqual([0,1,2,3,45,48,53,61,67,71,77,80,82,85,95,99].map(code=>kind(12,{code})),['clear','clear','clouds','overcast','fog','fog','rain','rain','rain','snow','snow','rain','rain','snow','storm','storm'])
 // An open sky shows the hour. Snow at midnight is still snow, only darker.
 assert.equal(kind(23,{code:0}),'night');assert.deepEqual([at(23,{code:73}).kind,at(23,{code:73}).night],['snow',true]);assert.equal(at(12,{code:0}).night,false)
 assert.equal(at(12,{code:0,wind:30}).wind,true);
 // The picture is of the plan, at the plan's hour, under that hour's weather.
 const dinner={kind:'Evening',what:'dinner',at:19.5*60,end:21*60}
 assert.deepEqual([at(15,{code:0,plan:dinner}).kind,at(15,{code:0,plan:dinner}).extras],['night',['city','candles']]);assert.equal(kind(15,{code:61,plan:dinner}),'rain')
 assert.deepEqual(at(15,{code:0,plan:dinner,plain:true}),{kind:'clear',phase:'day',extras:[],wind:false,night:false},'Discover and Profile only get the sky')
 assert.deepEqual(at(12,{plan:{kind:'Formal',what:'',at:780,end:840}}).extras,[],'nothing festive behind a funeral')
 // Every word the calendar can say has a scene, and every scene has its picture.
 const words=/\^\(([^)]+)\)\$/.exec(fs.readFileSync('vercel/calendar.mjs','utf8').match(/planWord=(.+)/)[1])[1].split('|')
 for(const w of words)assert(run(`planScenes[${JSON.stringify(w)}]?.length`)>0,w)
 const pictures=['day','rain','dusk','clear','clouds','overcast','fog','storm','snow','dawn','night','city','citynight','stadium','peaks','island','sails','candle','petals','lantern']
 for(const name of pictures)assert(fs.existsSync(`public/sea-${name}.webp`),name)
 assert(pictures.reduce((n,x)=>n+fs.statSync(`public/sea-${x}.webp`).size,0)<800000)
 for(const name of ['day','rain','dusk'])assert(src('sw.js').includes(`/sea-${name}.webp`))
 // A page opens in the colors of its own scene, before any picture has loaded.
 const paint=(kind,phase,theme)=>run(`(()=>{const root=document.documentElement.dataset,old=root.theme;root.theme='${theme}';const v=seaPaint({kind:'${kind}',phase:'${phase}'});root.theme=old;return v})()`)
 for(const kind of ['day','clear','clouds','overcast','fog','rain','storm','snow','dawn','dusk','night'])for(const theme of ['Light','Dark']){const v=paint(kind,kind==='night'?'night':'day',theme);assert.equal(v.match(/rgb\(\d+,\d+,\d+\) \d+%/g)?.length,9,kind+theme);assert(!/NaN|undefined/.test(v))}
 assert.notEqual(paint('rain','night','Light'),paint('rain','day','Light'),'night falls on rain from the first moment')
 // While today's forecast loads, the picture keeps to yesterday's. The words never do.
 assert.deepEqual(JSON.parse(run(`(()=>{const old=[weatherNow,weatherComing,weatherPlace];weatherNow={day:'2020-01-01',kind:'Rain',high:50,sky:Array(24).fill(61),sun:[420,1020]};weatherPlace=()=>[1,2];const noon=new Date(2026,5,1,12),out=[];for(const x of [true,false]){weatherComing=x;out.push(seaScene(noon).kind)}out.push(autoWeather());[weatherNow,weatherComing,weatherPlace]=old;return JSON.stringify(out)})()`)),['rain','day',null])
 // A 10 by 10 photo with a bottle in columns 3 to 6 and rows 2 to 7, and one stray speck.
 const px=new Uint8ClampedArray(400);for(let y=2;y<8;y++)for(let x=3;x<7;x++)px[(y*10+x)*4+3]=255
 px[(9*10+9)*4+3]=255;ctx.__px=px
 assert.deepEqual(JSON.parse(run('JSON.stringify(bottleBounds(__px,10,10))')),{top:.2,bottom:.8,left:.3,right:.7})
 // The edge of a cut is smoothed and pulled in. The middle is untouched.
 const block=new Uint8ClampedArray(1600);for(let y=5;y<15;y++)for(let x=5;x<15;x++)block[(y*20+x)*4+3]=255
 ctx.__block=block;run('smoothEdge(__block,20,20)');assert.deepEqual([block[(10*20+10)*4+3],block[(2*20+2)*4+3]],[255,0]);assert(block[(5*20+5)*4+3]<60,'corner softened')
 ctx.__px=new Uint8ClampedArray(400);assert.equal(run('bottleBounds(__px,10,10)'),null)
 console.log('Sky by weather, hour and plan, and where a bottle meets the water, passed')
}
{
 // Found by the interface sweep. Each of these once made a page jump, a tray vanish or a rule count twice.
 const css=fs.readdirSync('public').filter(x=>x.endsWith('.css'))
 for(const file of css)assert(!src(file).includes('box-reflect'),file+': WebKit draws box-reflect as a hard copy. Use mirrorOf()')
 const long=src('calm.css').split('\n').filter(x=>x.length>60&&x.includes('{')&&x.endsWith('}')&&!x.startsWith('@')),twice=long.filter((x,i)=>long.indexOf(x)!==i)
 assert.deepEqual(twice,[],'the same rule twice in calm.css')
 const swipes=src('experience.js').match(/\['Settings'[^\]]*\]/g);assert(swipes.length>1&&swipes.every(x=>x.includes("'Add'")),'a page with a back button also goes back from the edge')
 // "Not for me" shows the next pick at once.
 const left=JSON.parse(run(`(()=>{const old=[availablePicks,render,message,invalidatePicks,local.put,dailySet];let seen;availablePicks=x=>x.filter(r=>r[8]!=='1');render=()=>seen=dailySet;message=()=>{};invalidatePicks=()=>dailySet=null;local.put=()=>true;dailySet=[Object.assign([],{8:'1'}),Object.assign([],{8:'2'})];try{hidePick('1');return JSON.stringify(seen?.map(r=>r[8])||null)}finally{[availablePicks,render,message,invalidatePicks,local.put,dailySet]=old}})()`))
 assert.deepEqual(left,['2'])
 // The second half of a double tap never presses something new. A slow tap and the same button do.
 const at=src('surface.js'),tap=at.slice(at.indexOf('let lastTap=null'),at.indexOf('// The usual way to build one.'))
 let hear;vm.runInNewContext(tap,{Math,document:{addEventListener:(_,f)=>hear=f}})
 const button=name=>({tagName:'BUTTON',getAttribute:()=>name}),press=(el,timeStamp,clientX=50)=>{let stopped=false;hear({isTrusted:true,detail:1,timeStamp,clientX,clientY:50,target:{closest:()=>el},preventDefault(){},stopImmediatePropagation(){stopped=true}});return stopped}
 const open=button('open'),close=button('close')
 assert.deepEqual([press(open,1000),press(close,1200),press(close,1500),press(close,1600),press(open,1700,200)],[false,true,false,false,false])
 // Folding the tabs while the page scrolls may only fade and move them. Anything that changes
 // their size is laid out on every frame, and that is felt as lag.
 const bar=src('calm.css').split('\n').filter(x=>/dock(Tabs|Fold|Ask)|nav\.tucked/.test(x));assert(!bar.some(x=>/transition:[^}]*(flex|width|margin|left|right)/.test(x)),'the bar changes size while folding')
 assert(!bar.some(x=>/tucked[^{]*\{[^}]*(flex-grow|flex-basis|width|margin)/.test(x)));assert.match(src('dock.js'),/dockFold\.onclick=[^\n]*tuck\(false\)/)
 console.log('What the interface sweep fixed stays fixed')
}
