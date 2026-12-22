import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const src=p=>fs.readFileSync('public/'+p,'utf8')
const ctx=vm.createContext({console,addEventListener(){},setInterval(){},matchMedia:()=>({addEventListener(){}}),navigator:{},document:{querySelector(){},documentElement:{dataset:{}},addEventListener(){}}})
for(const m of src('index.html').matchAll(/<script[^>]* src=([^ >]+)/g)){
 if(['dock.js','gsap.min.js'].includes(m[1]))continue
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
const simultaneous=await Promise.all([1,2].map(()=>call('alice',{record,revision})))
assert.deepEqual(simultaneous.map(x=>x.status).sort(),[200,409])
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
 fs.cpSync('public/data',dir,{recursive:true})
 const first=JSON.parse(src('data/featured.json'))[0]
 const extra=[...first];extra[8]='9876543210';extra[0]='Test'
 const patch={source:'test',rightsReference:'local fixture',records:[first,extra]}
 assert.equal(update(dir,patch,true).total,JSON.parse(src('data/index.json'))[1].length+1)
 assert.equal(update(dir,patch,true).total,update(dir,patch,false).total)
 assert.throws(()=>update(dir,{...patch,records:[extra,extra]},true))
}finally{fs.rmSync(dir,{recursive:true})}
console.log('Incremental catalog update, duplicate rejection and stable IDs passed')
const memory=new Map()
ctx.localStorage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)}
ctx.clearTimeout=()=>{}
ctx.location={reload:()=>{}}
run("checkpoint();state.name='Test';checkpoint()")
assert.equal(JSON.parse(memory.get('previous')).name,'')
assert.equal(run('initialCollection().name'),'Test')
memory.set('accord1','{bad')
assert.equal(run('initialCollection().name'),'')
run("applyRecord(state,'newer')")
assert.equal(memory.get('revision'),'newer')
assert.equal(memory.get('dirty'),'0')
run("state.Shelf.push('98765432')")
assert.match(run('home()'),/What to wear/)
assert.match(run('profile()'),/Scent DNA/)
console.log('Previous-save fallback, restore and incomplete shelves passed')
