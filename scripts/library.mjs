import fs from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {borrowedImages} from '../library/settings.mjs'
// Numbers below this came with the borrowed records. KOLONE's own records start here.
export const ownIds=10_000_000
const fields=new Set(['id','name','house','year','for','top','heart','base','accords','by','from','checked','proof'])
const lists=['top','heart','base','accords','by','checked','proof']
const plain=s=>String(s).normalize('NFKD').toLowerCase().replace(/&/g,' and ').replace(/[^\p{L}\p{N}]/gu,'')
const fileOf=house=>{const c=plain(house)[0];return (c>='a'&&c<='z'?c:'other')+'.jsonl'}
const label=d=>d.name+' by '+d.house
export function problem(d,sources){
 if(!d||typeof d!=='object')return 'is not a record'
 const extra=Object.keys(d).find(k=>!fields.has(k))
 if(extra)return 'has an unknown field: '+extra
 if(!/^[1-9]\d{0,7}$/.test(d.id))return 'has a bad id'
 for(const k of ['name','house'])if(typeof d[k]!=='string'||!d[k]||d[k]!==d[k].trim()||d[k].length>200)return 'needs a clean '+k
 if(d.year!==undefined&&!(Number.isInteger(d.year)&&d.year>=1700&&d.year<=2100))return 'has a bad year'
 if(!['men','women','unisex'].includes(d.for))return 'needs for: men, women or unisex'
 for(const k of lists)if(d[k]!==undefined&&!(Array.isArray(d[k])&&d[k].length&&d[k].every(v=>typeof v==='string'&&v&&v===v.trim())&&new Set(d[k]).size===d[k].length))return 'has a bad list: '+k
 for(const k of ['top','heart','base','accords','by'])if(d[k]?.some(v=>v.includes(',')))return 'has a comma inside '+k
 if(!d.accords)return 'needs accords, strongest first'
 if(!Object.hasOwn(sources,d.from))return 'has an unknown source'
 if(d.from!=='kolone'&&Number(d.id)>=ownIds)return 'has an id that does not match its source'
 if(d.from==='kolone'&&!d.proof?.every(v=>/^https:\/\//.test(v)))return 'needs proof: links to where the facts were checked'
 if(d.proof?.some(v=>/fragrantica|parfumo|basenotes/i.test(v)))return 'cites another fragrance database as proof'
}
export function load(root='library'){
 const sources=JSON.parse(fs.readFileSync(join(root,'sources.json'))),records=new Map(),dir=join(root,'fragrances')
 for(const file of fs.readdirSync(dir).sort()){
  fs.readFileSync(join(dir,file),'utf8').split('\n').forEach((line,i)=>{
   if(!line)return
   const at=file+':'+(i+1)
   let d
   try{d=JSON.parse(line)}catch{throw Error(at+' is not valid JSON')}
   const wrong=problem(d,sources)||(records.has(d.id)?'repeats id '+d.id:'')||(fileOf(d.house)!==file?'belongs in '+fileOf(d.house):'')
   if(wrong)throw Error(at+' '+wrong)
   records.set(d.id,d)
  })
 }
 // Browse order. Records it doesn't mention follow, newest number first.
 const order=JSON.parse(fs.readFileSync(join(root,'order.json'))).map(String),listed=new Set(order)
 if(listed.size!==order.length||order.some(id=>!records.has(id)))throw Error('order.json repeats an id or names a missing one')
 const rest=[...records.keys()].filter(id=>!listed.has(id)).sort((a,b)=>b-a)
 return {sources,records:[...order,...rest].map(id=>records.get(id))}
}
// The row the app uses. Position matters to public/app.js and public/search.js.
export const row=d=>[d.name,d.house,d.year?String(d.year):'',...['top','heart','base','by'].map(k=>(d[k]||[]).join(', ')),d.accords,d.id,d.for]
// Add researched fragrances. One that matches a borrowed record replaces every fact in it.
// The id stays, so saved shelves keep working.
export function add(list,root='library'){
 const {sources,records}=load(root)
 let next=records.reduce((n,d)=>Math.max(n,Number(d.id)+1),ownIds)
 const keyOf=d=>[plain(d.name),plain(d.house)].join('|'),known=new Map()
 for(const d of records)known.set(keyOf(d),[...known.get(keyOf(d))||[],d])
 const taken=new Set()
 const fresh=list.map(d=>{
  if(d.id||d.from)throw Error(label(d)+' should not set id or from')
  // Reissues share a name, so a dated record only replaces one from that year or an undated one.
  const same=(known.get(keyOf(d))||[]).filter(o=>!d.year||!o.year||o.year===d.year)
  if(same.some(o=>o.from==='kolone'))throw Error(label(d)+' is already in the library')
  if(same.length>1)throw Error(label(d)+' matches several records: '+same.map(o=>o.id+' ('+(o.year||'no year')+')').join(', '))
  const out={id:same[0]?.id??String(next++),...d,from:'kolone'},wrong=problem(out,sources)
  if(wrong)throw Error(label(d)+' '+wrong)
  if(taken.has(out.id)||taken.has(keyOf(d)+'|'+d.year))throw Error(label(d)+' is listed twice')
  taken.add(out.id).add(keyOf(d)+'|'+d.year)
  return out
 })
 const old=records.filter(d=>taken.has(d.id)),kept=records.filter(d=>!taken.has(d.id))
 save([...kept,...fresh],new Set([...old,...fresh].map(d=>fileOf(d.house))),root)
 return fresh
}
function save(records,files,root){
 const compare=(a,b)=>a<b?-1:a>b?1:0
 for(const file of files){
  const own=records.filter(d=>fileOf(d.house)===file).sort((a,b)=>compare(plain(a.house),plain(b.house))||compare(a.house,b.house)||compare(plain(a.name),plain(b.name))||(a.year||0)-(b.year||0)||a.id-b.id)
  const path=join(root,'fragrances',file)
  fs.writeFileSync(path+'.tmp',own.map(d=>JSON.stringify(d)+'\n').join(''));fs.renameSync(path+'.tmp',path)
 }
}
export function report({sources,records}){
 const count=f=>records.filter(f).length
 return {
  fragrances:records.length,houses:new Set(records.map(d=>d.house)).size,
  bySource:Object.fromEntries(Object.keys(sources).map(k=>[k,count(d=>d.from===k)])),
  clearedForPaidUse:count(d=>sources[d.from].paidUse),
  confirmedElsewhere:count(d=>d.checked),
  missing:{year:count(d=>!d.year),notes:count(d=>!d.top&&!d.heart&&!d.base),perfumer:count(d=>!d.by)}
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [,,command,file]=process.argv
 if(command==='add'&&file){
  for(const d of add(JSON.parse(fs.readFileSync(file,'utf8'))))console.log('Added',label(d),'as',d.id)
 }else if(command==='report')console.log(report(load()))
 else if(command==='launch'){
  const r=report(load()),left=r.fragrances-r.clearedForPaidUse
  if(left)console.log(left+' of '+r.fragrances+' records came from sources that do not allow paid use')
  const photos=Object.keys(JSON.parse(fs.readFileSync('library/photos.json')).photos).length
  console.log(photos+' of '+r.fragrances+' fragrances have a photo cleared for use')
  if(borrowedImages)console.log('Photos and brand marks are still borrowed from other sites (library/settings.mjs)')
  if(fs.existsSync('public/marks'))console.log('Brand marks in public/marks belong to the brands. Get advice or permission before relying on them')
  if(left||borrowedImages||photos<r.fragrances)process.exitCode=1
  else console.log('Library and photos are clear')
 }else{console.log('Use: npm run library -- report | launch | add new.json');process.exitCode=1}
}
