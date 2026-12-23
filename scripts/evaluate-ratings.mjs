// Local-only offline evaluation. Accept a KOLONE export on stdin and print aggregates only.
// One deterministic split per collector, with the same training profile for all test scents.
import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const demo=process.argv.includes('--demo')
const data=demo?{rating472:5,rating6458:4,rating3865:4,rating33519:1,rating9828:5,rating27352:4,rating1825:2,rating1018:2,rating430:3,rating34696:4}:JSON.parse(fs.readFileSync(0,'utf8')).collection
const ids=Object.keys(data).filter(k=>/^rating\d+$/.test(k)&&[1,2,3,4,5].includes(data[k])).map(k=>k.slice(6))
const map=Object.create(null)
for(const shard of new Set(ids.map(id=>Number(id)%128))){
 const rows=JSON.parse(fs.readFileSync('.compiled/data/'+shard+'.json'))
 for(const id of ids)if(rows[id])map[id]=rows[id]
}
const all=Object.keys(map)
if(all.length<10)throw Error('At least ten rated catalog fragrances required')
const state={Shelf:[],Samples:[],Wishlist:[],prefs:[],wears:[],fitSeason:'Winter'}
const ctx=vm.createContext({state,map,ratedIds:()=>Object.keys(state).filter(k=>k.startsWith('rating')).map(k=>k.slice(6)),localDay:()=> '2026-12-23'})
for(const name of ['frequency','model','intelligence'])vm.runInContext(fs.readFileSync('public/'+name+'.js','utf8'),ctx)
let seed=12345
for(let i=all.length-1;i>0;i--){
 seed=Math.imul(1664525,seed)+1013904223>>>0
 const j=seed%(i+1)
 ;[all[i],all[j]]=[all[j],all[i]]
}
const test=all.splice(0,Math.max(5,Math.ceil(all.length*.2)))
for(const id of all)state['rating'+id]=data['rating'+id]
const ranked=test.map(id=>{
 assert(!state['rating'+id])
 const result=ctx.fit(map[id])
 return {score:result?.score??50,known:!!result,stars:data['rating'+id]}
}).sort((a,b)=>b.score-a.score)
const dcg=rows=>rows.slice(0,10).reduce((sum,x,i)=>sum+(2**(x.stars-1)-1)/Math.log2(i+2),0)
const ideal=dcg([...ranked].sort((a,b)=>b.stars-a.stars))
console.log({synthetic:demo,training:all.length,heldOut:test.length,coverage:ranked.filter(x=>x.known).length/test.length,
 precisionAt5:ranked.slice(0,5).filter(x=>x.stars>=4).length/5,ndcgAt10:ideal?dcg(ranked)/ideal:null,
 negativeAt5:ranked.slice(0,5).filter(x=>x.stars<=2).length/5})
