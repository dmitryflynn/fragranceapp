// Every brand file must match what the full search says, so a brand page never shows less.
// Run after the build.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const load=k=>JSON.parse(fs.readFileSync('.compiled/'+k)),src=f=>fs.readFileSync('public/'+f,'utf8'),plain=v=>JSON.parse(JSON.stringify(v))
let out;const search=vm.createContext({console,importScripts(){},fetch:async k=>({json:async()=>load(k)}),postMessage:d=>out=d})
vm.runInContext(['frequency.js','model.js','stock.js','search.js'].map(src).join('\n'),search)
let calls=0,fail=false,fallback=0
const page=vm.createContext({console,Object,navigator:{},setTimeout,clearTimeout,addEventListener(){},state:{custom:[]},notesOf:r=>r[3].split(', ').filter(Boolean),requestCatalog:async()=>{fallback++;return {out:[]}},fetch:async k=>{calls++;if(fail)throw Error('offline');return {ok:true,json:async()=>load(k)}}})
vm.runInContext(src('houses.js'),page)
const ask=async m=>{await search.onmessage({data:{custom:[],...m}});const {seq,...rest}=plain(out);return rest},house=async n=>{page.__n=n;return plain(await vm.runInContext('loadHouse(__n)',page))}
const brands=plain((await vm.runInContext('loadBrands()',page)).out);assert.deepEqual(brands,(await ask({mode:'brands'})).out);assert(brands.length>1500)
for(const [name] of brands)assert.deepEqual(await house(name),await ask({mode:'house',house:name}),name)
// A scent they added shows on its brand, and on a brand nobody else has.
const mine=(house,id)=>['Mine',house,'2020','rose, oud','','','','woody'.split(),id,'unisex','','',[]]
page.state.custom=[mine('Creed','c1'),mine('My Brand','c2')];const creed=await house('Creed');assert.equal(creed.out[0][8],'c1');assert.equal(creed.out.length,(await ask({mode:'house',house:'Creed'})).out.length+1);assert.equal((await house('My Brand')).out.length,1);assert((await vm.runInContext('loadBrands()',page)).out.some(([n])=>n==='My Brand'))
assert.equal((await house('constructor')).out.length,0)
// Opened twice is fetched once, and a failed file falls back to the search and is tried again.
vm.runInContext('brandFiles.clear()',page);calls=0;await house('Creed');await house('Creed');assert.equal(calls,1);vm.runInContext('brandFiles.clear()',page);fail=true;await house('Creed');assert.equal(fallback,1);fail=false;assert((await house('Creed')).out.length>30);assert.equal(fallback,1)
console.log('Brand files match the catalog for',brands.length,'brands')
