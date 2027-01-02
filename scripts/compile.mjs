import fs from 'node:fs'
import vm from 'node:vm'
import {gunzipSync} from 'node:zlib'
import {update} from './catalog-update.mjs'
import {ownRecords} from '../catalog/own.mjs'
const dir='.compiled/data'
fs.mkdirSync(dir,{recursive:true})
fs.cpSync('public/data',dir,{recursive:true})
const unpack=file=>JSON.parse(gunzipSync(Buffer.from(fs.readFileSync('catalog/'+file,'utf8'),'base64')))
const rowsIn=kind=>fs.readdirSync('catalog').filter(f=>f.startsWith(kind+'-')&&f.endsWith('.b64')).sort().flatMap(unpack)
const supplement=rowsIn('extra'),rest=rowsIn('more')
const original=new Set(JSON.parse(fs.readFileSync(dir+'/index.json'))[1].map(r=>r[0]))
// A row in public/data wins, so catalog-update.mjs can correct a supplemental scent.
const records=supplement.filter(r=>!original.has(r[8]))
const result=update(dir,{source:'ledecanteur September 2026',rightsReference:'catalog/README.md',records},true)
console.log('Compiled',result.total,'fragrances including',records.length,'supplemental records')
update(dir,{source:'Added by hand',rightsReference:'catalog/own.mjs',records:ownRecords.filter(r=>!original.has(r[8]))},true)
const newest=[]
// The rest of every brand's line, from catalog/complete.py. Rows that are already there win.
{
 const have=new Set([...original,...supplement.map(r=>r[8]),...ownRecords.map(r=>r[8])])
 const more=rest.filter(r=>!have.has(r[8]))
 for(const r of more)have.add(r[8])
 // Released since, and mostly known only by name until the next data release. Then those
 // that only shops list.
 for(const line of ['newest','shops'].flatMap(f=>fs.readFileSync('catalog/'+f+'.txt','utf8').split('\n')).filter(l=>/^\d/.test(l))){
  const [id,name,brand,year='',audience='',top='',heart='',base='']=line.split('\t')
  if(!have.has(id))more.push([name,brand,year,top,heart,base,'',[],id,audience,'','']),newest.push(id)
 }
 console.log('Compiled',update(dir,{source:'ledecanteur September 2026',rightsReference:'catalog/README.md',records:more},true).total,'fragrances including',more.length,'from the rest of each brand,',newest.length,'of them newer than the source data')
}
// Someone who types the name of a rare scent finds it, but it is never offered as a pick:
// few could try it. Fewer than 20 votes in the source counts as rare. It also stays out of
// the counts that fit scores are built on.
const rare=new Set([...rest.filter(r=>Number(r[11])<20).map(r=>r[8]),...newest])
// Older snapshots split a few multi-name ingredients at commas or periods.
const fixes=[],{tidyName,tidyNose,misspelledNotes}=vm.runInNewContext(fs.readFileSync('public/model.js','utf8')+';({tidyName,tidyNose,misspelledNotes})')
// Houses that the sources spell two ways, under the name that has most of their scents.
const oneHouse={'Matiere Premiere':'Matière Première',MiimMiic:'MIIM.MIIC',Str8:'STR8','Christopher DiCas':'Christopher Dicas',Sttes:'Sttes Brazilian','Новая Заря (Novaya Zarya – The New Dawn)':'Новая Заря (The New Dawn)'}
const spelled=n=>Object.hasOwn(misspelledNotes,n)?misspelledNotes[n]:n
for(let i=0;i<128;i++){
 for(const row of Object.values(JSON.parse(fs.readFileSync(dir+'/'+i+'.json')))){
  const before=row.slice(0,7).join('|')
  row[1]=oneHouse[row[1]]||row[1]
  row[6]=tidyNose(row[6].normalize('NFC'))
  // The 1957 original has the plain name, but a bottle that just says L'Interdit today is the 2018 one.
  if(row[8]==='4695')row[0]='L Interdit 1957'
  // A cut off year, like "20", says nothing.
  if(!/^(1[7-9]|20)\d\d$/.test(row[2]))row[2]=''
  for(let j=3;j<=5;j++){
   const clean=row[j].replace(/\bblack, pink pepper/g,'black pepper, pink pepper')
    .replace('moroccan, indian jasmine','moroccan jasmine, indian jasmine')
    .replace('arbutus (madrona, bearberry tree)','arbutus')
    .replace('sideritis, mountain tea','mountain tea')
    .replace('ishpink, ocotea quixos','ocotea quixos')
    .replace('cupuacu, cupuassu, copoasu','cupuacu')
   row[j]=row[0]==='Yaken'&&clean==='st'?"st. john's wort":[...new Set(clean.split(', ').map(n=>spelled(n.toLowerCase())===n.toLowerCase()?n:spelled(n.toLowerCase())))].join(', ')
  }
  if(row.slice(0,7).join('|')!==before)fixes.push(row)
 }
}
update(dir,{source:'Normalized tier labels',rightsReference:'catalog/README.md',records:fixes},true)
const prominence=JSON.parse(gunzipSync(Buffer.from(fs.readFileSync('catalog/prominence.b64','utf8'),'base64')))
for(const id in prominence)prominence[id]=[...new Set(prominence[id].map(spelled))]
const [words,index]=JSON.parse(fs.readFileSync(dir+'/index.json'))
for(const row of index){
 const pick=prominence[row[0]]
 if(pick)row.push(row[6].filter(n=>pick.includes(words[n])))
}
// Same rules as the app, so saved scents and fresh ones read alike.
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
  if(rare.has(id))item[10]=1
  item[9]=item[6].map(i=>tiers.reduce((mask,set,j)=>mask|(set.has(words[i])?1<<j:0),0)).join('')
 }
 fs.writeFileSync(path,JSON.stringify(shard))
}
// Every scent the app shows has notes and a photo. The rest stay out of search, brand pages
// and the bottle scan until they have both. Their records stay, for anyone who has one on a shelf.
const shopPages=Object.fromEntries(fs.readFileSync('catalog/shop-pages.txt','utf8').split('\n').filter(l=>/^\d/.test(l)).map(l=>{const [id,...pages]=l.split('\t');return [id,pages]}))
fs.writeFileSync(dir+'/shop-pages.json',JSON.stringify(shopPages))
{
 const complete=index.filter(r=>r[6].length&&(r[0].length<12||shopPages[r[0]]))
 console.log('Left out until they have notes and a photo:',index.length-complete.length)
 index.length=0
 for(const r of complete)index.push(r)
}
fs.writeFileSync(dir+'/index.json',JSON.stringify([words,index]))
// Each brand's list, ready to send, so opening a brand never has to unpack the whole
// catalog. Brands share 128 small files, picked by the same sum the app uses, and each
// file carries its own word list. The brand list itself is one more file.
const houseFile=vm.runInNewContext(fs.readFileSync('public/houses.js','utf8').match(/^const houseFile=.*$/m)[0]+';houseFile')
const shelves=Array.from({length:128},()=>({words:[],at:new Map(),houses:{}})),counts=new Map()
for(const [id,name,house,year,gender,accords,notes,perfumer,hints] of index){
 const brand=words[house]
 if(!brand)continue
 counts.set(brand,(counts.get(brand)||0)+1)
 const shelf=shelves[houseFile(brand)],word=i=>{const w=words[i];if(!shelf.at.has(w)){shelf.at.set(w,shelf.words.length);shelf.words.push(w)}return shelf.at.get(w)}
 ;(shelf.houses[brand]??=[]).push([id,name,year,gender,accords.map(word),notes.map(word),words[perfumer]?word(perfumer):-1,(hints||[]).map(word)])
}
shelves.forEach((s,i)=>fs.writeFileSync(dir+'/brand-'+i+'.json',JSON.stringify([s.words,s.houses])))
fs.writeFileSync(dir+'/brands.json',JSON.stringify([...counts]))
console.log('Prominence hints:',Object.keys(prominence).length)
// Opening a scent reads the file it is in. With 128 files that was 70 KB for one scent, so the
// app reads these smaller ones. The 128 are the source, and an app that was open during a
// release may still ask for them.
const scents=Array.from({length:1024},()=>({}))
for(let i=0;i<128;i++)for(const [id,row] of Object.entries(JSON.parse(fs.readFileSync(dir+'/'+i+'.json'))))scents[Number(id)%1024][id]=row
fs.mkdirSync(dir+'/scents',{recursive:true})
scents.forEach((rows,i)=>fs.writeFileSync(dir+'/scents/'+i+'.json',JSON.stringify(rows)))
