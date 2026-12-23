import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import {load} from './library.mjs'
// Match a store's product feed to the library, so its photos replace the borrowed ones.
export function parse(text){
 const mark=['\t','|',','].map(d=>[text.split('\n',1)[0].split(d).length,d]).sort((a,b)=>b[0]-a[0])[0][1]
 const rows=[[]];let cell='',quoted=false
 for(let i=0;i<text.length;i++){
  const c=text[i]
  if(quoted){if(c!=='"')cell+=c;else if(text[i+1]==='"'){cell+='"';i++}else quoted=false}
  else if(c==='"'&&!cell)quoted=true
  else if(c===mark){rows.at(-1).push(cell);cell=''}
  else if(c==='\n'){rows.at(-1).push(cell.replace(/\r$/,''));cell='';rows.push([])}
  else cell+=c
 }
 if(cell||rows.at(-1).length)rows.at(-1).push(cell);else rows.pop()
 const [head,...body]=rows,find=rx=>head.findIndex(h=>rx.test(h.trim()))
 const at=[find(/^(product[ _]?)?(name|title)$/i),find(/^(brand|manufacturer|designer)([ _]?name)?$/i),find(/^(large[ _]?)?image([ _]?(url|link))?$/i)]
 if(at.includes(-1))throw Error('The feed needs name, brand and image columns. Found: '+head.join(', '))
 return body.filter(r=>r.length>1).map(r=>at.map(i=>(r[i]||'').trim()))
}
const words=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').replace(/[’'`]/g,'').toLowerCase().replace(/&/g,' and ').split(/[^\p{L}\p{N}.]+/u).filter(Boolean)
const join=list=>list.join(' ').replace(/\./g,'')
const house=s=>join(words(s).filter(w=>!/^(parfums?|perfumes?|fragrances?|paris|london|the|inc)$/.test(w)))
// Sets, testers and body products show the wrong thing.
const other=/\b(sets?|testers?|unboxed|gift|lotion|gel|deodorant|shampoo|soap|candle|cream|aftershave|after shave|mini|vial|sample|refill|body|hair)\b/i
function title(name,brand){
 let list=words(name.replace(/\b\d+(\.\d+)?\s*(fl\.?\s*)?(oz|ml)\b\.?/gi,' ').replace(/\bspray\b/gi,' '))
 const by=list.lastIndexOf('by'),own=words(brand)
 if(by>0&&own.includes(list[by+1]))list=list.slice(0,by)
 if(own.length<list.length&&own.every((w,i)=>list[i]===w))list=list.slice(own.length)
 return list
}
const loose=list=>join(list).replace(/\b(eau de (parfum|toilette|cologne)|edp|edt|edc|cologne|perfume|(pour|for) (men|women|him|her|homme|femme)|(men|women)s?)\b/g,' ').replace(/\s+/g,' ').trim()
export function match(feed,records){
 const maps=[new Map(),new Map()],put=(map,key,id)=>map.set(key,map.has(key)&&map.get(key)!==id?null:id)
 for(const d of records){
  const list=title(d.name,d.house),h=house(d.house)
  put(maps[0],h+'|'+join(list),d.id);put(maps[1],h+'|'+loose(list),d.id)
 }
 const found=new Map()
 for(const [name,brand,url] of feed){
  if(!/^https:\/\//.test(url)||other.test(name))continue
  const list=title(name,brand),h=house(brand)
  // Stores add "Cologne" or "Perfume" to any name. Skip it when that is also a real, separate release.
  const short=/^(cologne|perfume)$/.test(list.at(-1))&&maps[0].get(h+'|'+join(list.slice(0,-1)))
  if(short!==false&&short!==undefined&&maps[0].has(h+'|'+join(list)))continue
  // A name shared by several releases maps to null, and is skipped.
  const exact=maps[0].get(h+'|'+join(list)),plain=h+'|'+loose(list),id=exact!==undefined?exact:maps[0].has(plain)?maps[0].get(plain):maps[1].get(plain)
  if(id&&(!found.has(id)||exact&&!found.get(id).exact))found.set(id,{url,exact:!!exact})
 }
 return found
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [,,file,from,...rest]=process.argv,apply=rest.includes('--apply'),terms=rest.find(v=>/^https:\/\//.test(v))
 if(!file||!from||!terms)throw Error('Use: npm run photos -- feed.csv store-name https://link-to-the-terms [--apply]')
 const {records}=load(),feed=parse(fs.readFileSync(file,'utf8')),found=match(feed,records)
 const data=JSON.parse(fs.readFileSync('library/photos.json'))
 data.sources[from]={terms}
 for(const [id,{url}] of found)data.photos[id]=[from,url]
 const loosely=[...found.values()].filter(v=>!v.exact).length
 console.log(feed.length+' products, '+found.size+' fragrances matched, '+loosely+' without matching the concentration')
 console.log(Object.keys(data.photos).length+' of '+records.length+' fragrances now have an approved photo')
 if(apply)fs.writeFileSync('library/photos.json',JSON.stringify(data)+'\n');else console.log('Nothing saved. Add --apply to save.')
}
