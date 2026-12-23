import fs from 'node:fs'
import {load,row} from './library.mjs'
const dir='.compiled/data',shardCount=128
const {records}=load(),words=[],codes=new Map()
const code=s=>{if(!codes.has(s)){codes.set(s,words.length);words.push(s)}return codes.get(s)}
const shards=Array.from({length:shardCount},()=>({}))
const index=records.map(d=>{
 const r=row(d),tiers=['top','heart','base'].map(k=>new Set((d[k]||[]).map(n=>n.toLowerCase())))
 const notes=[...new Set(tiers.flatMap(t=>[...t]))]
 shards[Number(d.id)%shardCount][d.id]=r
 // Last field: one digit per note, for the stages that list it. Top is 1, heart 2, base 4.
 return [d.id,d.name,code(d.house),r[2],d.for,d.accords.map(code),notes.map(code),code(r[6]),null,notes.map(n=>tiers.reduce((mask,t,j)=>mask|(t.has(n)?1<<j:0),0)).join('')]
})
fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true})
const write=(name,value)=>fs.writeFileSync(dir+'/'+name+'.json',JSON.stringify(value))
shards.forEach((shard,i)=>write(i,shard))
write('index',[words,index])
// Home paints these before any request finishes, so public/app.js carries a copy.
write('featured',['472','6458','3865','33519'].map(id=>shards[id%shardCount][id]))
console.log('Compiled',index.length,'fragrances')
