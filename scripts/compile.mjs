import fs from 'node:fs'
import vm from 'node:vm'
import {gunzipSync} from 'node:zlib'
import {update} from './catalog-update.mjs'
import {ownRecords} from '../catalog/own.mjs'
const dir='.compiled/data'
fs.mkdirSync(dir,{recursive:true})
fs.cpSync('public/data',dir,{recursive:true})
const supplement=fs.readdirSync('catalog').filter(f=>/^extra-\d+\.b64$/.test(f)).sort().flatMap(file=>
 JSON.parse(gunzipSync(Buffer.from(fs.readFileSync('catalog/'+file,'utf8'),'base64'))))
const original=new Set(JSON.parse(fs.readFileSync(dir+'/index.json'))[1].map(r=>r[0]))
// A row in public/data wins, so catalog-update.mjs can correct a supplemental scent.
const records=supplement.filter(r=>!original.has(r[8]))
const result=update(dir,{source:'ledecanteur September 2026',rightsReference:'catalog/README.md',records},true)
console.log('Compiled',result.total,'fragrances including',records.length,'supplemental records')
update(dir,{source:'Added by hand',rightsReference:'catalog/own.mjs',records:ownRecords.filter(r=>!original.has(r[8]))},true)
// Older snapshots split a few multi-name ingredients at commas or periods.
const fixes=[]
for(let i=0;i<128;i++){
 for(const row of Object.values(JSON.parse(fs.readFileSync(dir+'/'+i+'.json')))){
  const before=row.slice(3,6).join('|')
  for(let j=3;j<=5;j++){
   const clean=row[j].replace(/\bblack, pink pepper/g,'black pepper, pink pepper')
    .replace('moroccan, indian jasmine','moroccan jasmine, indian jasmine')
    .replace('arbutus (madrona, bearberry tree)','arbutus')
    .replace('sideritis, mountain tea','mountain tea')
    .replace('ishpink, ocotea quixos','ocotea quixos')
    .replace('cupuacu, cupuassu, copoasu','cupuacu')
   row[j]=row[0]==='Yaken'&&clean==='st'?"st. john's wort":[...new Set(clean.split(', '))].join(', ')
  }
  if(row.slice(3,6).join('|')!==before)fixes.push(row)
 }
}
update(dir,{source:'Normalized tier labels',rightsReference:'catalog/README.md',records:fixes},true)
const prominence=JSON.parse(gunzipSync(Buffer.from(fs.readFileSync('catalog/prominence.b64','utf8'),'base64')))
const [words,index]=JSON.parse(fs.readFileSync(dir+'/index.json'))
for(const row of index){
 const pick=prominence[row[0]]
 if(pick)row.push(row[6].filter(n=>pick.includes(words[n])))
}
// Same rules as the app, so saved scents and fresh ones read alike.
const tidyName=vm.runInNewContext(fs.readFileSync('public/model.js','utf8')+';tidyName')
for(const row of index)row[1]=tidyName(row[1])
const indexById=new Map(index.map(row=>[row[0],row]))
for(let i=0;i<128;i++){
 const path=dir+'/'+i+'.json',shard=JSON.parse(fs.readFileSync(path))
 for(const [id,row] of Object.entries(shard)){
  row[0]=tidyName(row[0])
  if(prominence[id])row[12]=prominence[id]
  // One digit per ingredient. Multiple tiers can contain the same note.
  const item=indexById.get(id)
  const tiers=row.slice(3,6).map(v=>new Set(v.toLowerCase().split(',').map(n=>n.trim())))
  item[9]=item[6].map(i=>tiers.reduce((mask,set,j)=>mask|(set.has(words[i])?1<<j:0),0)).join('')
 }
 fs.writeFileSync(path,JSON.stringify(shard))
}
fs.writeFileSync(dir+'/index.json',JSON.stringify([words,index]))
console.log('Prominence hints:',Object.keys(prominence).length)
