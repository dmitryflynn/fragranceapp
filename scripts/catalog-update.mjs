import fs from 'node:fs'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'

// Apply only the supplied records, preserving all existing IDs and dictionary codes.
export function update(dir,patch,write=false){
 const read=k=>JSON.parse(fs.readFileSync(join(dir,k+'.json'),'utf8'))
 const [words,index]=read('index'),dictionary=new Map(words.map((v,i)=>[v,i]))
 const positions=new Map(index.map((row,i)=>[row[0],i]))
 const code=s=>{if(!dictionary.has(s)){dictionary.set(s,words.length);words.push(s)}return dictionary.get(s)}
 const changes=new Map(),ids=new Set(),featured=new Set(read('featured').map(r=>r[8]))
 assert(patch.source&&typeof patch.source==='string'&&patch.rightsReference&&typeof patch.rightsReference==='string')
 assert(Array.isArray(patch.records))
 for(const r of patch.records){
  assert(Array.isArray(r)&&r.length===12&&r.slice(0,7).every(v=>typeof v==='string'))
  const [name,brand,year,,,,nose,accords,id,gender]=r
  assert(name.trim()&&brand.trim()&&typeof id==='string'&&/^[1-9]\d{0,11}$/.test(id)&&!ids.has(id))
  assert(Array.isArray(accords)&&accords.every(v=>typeof v==='string')&&typeof gender==='string')
  assert(r.slice(10).every(v=>typeof v==='string'&&(!v||Number.isFinite(Number(v)))))
  ids.add(id)
  const shard=Number(id)%128
  if(!changes.has(shard))changes.set(shard,read(shard))
  changes.get(shard)[id]=r
  const notes=[...new Set(r.slice(3,6).flatMap(v=>v.toLowerCase().split(',').map(n=>n.trim())).filter(n=>n&&n!=='unknown'))]
  const compact=[id,name,code(brand),year,gender,accords.map(code),notes.map(code),code(nose)]
  if(positions.has(id))index[positions.get(id)]=compact
  else index.push(compact)
 }
 if([...featured].some(id=>ids.has(id)))changes.set('featured',[...featured].map(id=>(changes.get(Number(id)%128)||read(Number(id)%128))[id]))
 if(changes.size)changes.set('index',[words,index])
 if(write){
  for(const [k,v] of changes)fs.writeFileSync(join(dir,k+'.json.tmp'),JSON.stringify(v))
  for(const k of changes.keys())fs.renameSync(join(dir,k+'.json.tmp'),join(dir,k+'.json'))
 }
 return {changed:ids.size,total:index.length,files:[...changes.keys()],write}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const patch=JSON.parse(fs.readFileSync(process.argv[2],'utf8'))
 const result=update('public/data',patch,process.argv.includes('--apply'))
 if(result.write&&result.files.includes('featured')){
  const app=fs.readFileSync('public/app.js','utf8')
  const json=fs.readFileSync('public/data/featured.json','utf8').replaceAll('<','\\u003c')
  fs.writeFileSync('public/app.js',app.replace(/^ const rows=\[\[.*$/m,()=> ' const rows='+json))
 }
 console.log(result)
}
