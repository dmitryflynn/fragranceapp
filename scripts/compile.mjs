import fs from 'node:fs'
import vm from 'node:vm'
import {update} from './catalog-update.mjs'
import {accordsOf} from '../catalog/accords.mjs'
const dir='.compiled/data'
fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true})
fs.writeFileSync(dir+'/index.json','[[],[]]');fs.writeFileSync(dir+'/featured.json','[]')
for(let i=0;i<128;i++)fs.writeFileSync(dir+'/'+i+'.json','{}')
const {tidyName,tidyNose}=vm.runInNewContext(fs.readFileSync('public/model.js','utf8')+';({tidyName,tidyNose})')
const staples=new Set(vm.runInNewContext(fs.readFileSync('public/stock.js','utf8')+';[...familiarScents,...stapleScents].map(x=>x[0])'))
// KOLONE's own list. Where each row comes from is in catalog/README.md and catalog/pages.tsv.gz.
// Someone who types the name of a rare scent finds it, but it is never offered as a pick: few
// could try it. Known from one shop only counts as rare. It also stays out of the counts that
// fit scores are built on.
const rare=new Set(),records=[],shops=new Map(),order=new Map([...staples].map((id,i)=>[id,i]))
for(const line of fs.readFileSync('catalog/scents.tsv','utf8').split('\n')){
 if(!/^\d/.test(line))continue
 const [id,name,brand,year,audience,top,heart,base,nose,sold]=line.split('\t')
 records.push([tidyName(name),brand,year,top,heart,base,tidyNose(nose.normalize('NFC')),accordsOf(top,heart,base),id,audience,'',''])
 shops.set(id,Number(sold)||1)
 if(Number(sold)<2&&!staples.has(id))rare.add(id)
}
// Equal matches are shown in this order: the well-known ones, then those most shops sell.
records.sort((a,b)=>(order.get(a[8])??1e6)-(order.get(b[8])??1e6)||shops.get(b[8])-shops.get(a[8]))
console.log('Compiled',update(dir,{source:'KOLONE',rightsReference:'catalog/README.md',records},true).total,'fragrances,',rare.size,'of them rare')
const [words,index]=JSON.parse(fs.readFileSync(dir+'/index.json')),byId=new Map(records.map(r=>[r[8],r]))
for(const item of index){
 const row=byId.get(item[0])
 if(rare.has(item[0]))item[10]=1
 // One digit per ingredient. Multiple tiers can contain the same note.
 const tiers=row.slice(3,6).map(v=>new Set(v.toLowerCase().split(',').map(n=>n.trim())))
 item[9]=item[6].map(i=>tiers.reduce((mask,set,j)=>mask|(set.has(words[i])?1<<j:0),0)).join('')
}
// A missing place would be written as null. The app reads an absent hint as none.
fs.writeFileSync(dir+'/index.json',JSON.stringify([words,index]))
// The first scents a new phone shows are written into the app itself, so they need no download.
{
 const app=fs.readFileSync('public/app.js','utf8'),ids=vm.runInNewContext(app.match(/const featured=(\[[^\]]*\])/)[1])
 const text=JSON.stringify(ids.map(id=>byId.get(id)))
 if(text.includes('null'))throw Error('A featured scent is not in the catalog')
 const next=app.replace(/^ const rows=\[\[.*$/m,()=>' const rows='+text.replaceAll('<','\\u003c'))
 if(next!==app)fs.writeFileSync('public/app.js',next)
 fs.writeFileSync(dir+'/featured.json',text)
}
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
// Opening a scent reads the file it is in. With 128 files that was 70 KB for one scent, so the
// app reads these smaller ones. The 128 are the source, and an app that was open during a
// release may still ask for them.
const scents=Array.from({length:1024},()=>({}))
for(let i=0;i<128;i++)for(const [id,row] of Object.entries(JSON.parse(fs.readFileSync(dir+'/'+i+'.json'))))scents[Number(id)%1024][id]=row
fs.mkdirSync(dir+'/scents',{recursive:true})
scents.forEach((rows,i)=>fs.writeFileSync(dir+'/scents/'+i+'.json',JSON.stringify(rows)))
