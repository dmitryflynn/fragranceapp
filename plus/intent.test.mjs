import assert from 'node:assert/strict'
import {interpretDiscovery,verifyIntent} from './intent.mjs'
const vocabulary={notes:new Set(['vanilla','bergamot','lemon']),accords:new Set(['woody','sweet'])}
const candidates=[
 {id:'a',notes:['vanilla'],accords:['sweet'],score:94},
 {id:'b',notes:['lemon'],accords:['woody'],score:85},
 {id:'c',notes:['bergamot'],accords:['woody'],score:84}
]
const intent={preferNotes:['bergamot'],preferAccords:['woody'],avoidAccords:['sweet'],avoidNotes:[]}
let calls=0
const options={query:'Woody with bergamot, nothing sweet',consent:true,candidates,vocabulary,
 authorize:async()=>true,reserve:async()=>true,interpret:async args=>{
 calls++
 assert.deepEqual(Object.keys(args).sort(),['instruction','query','signal'])
 return intent
}}
for(const change of [{consent:false},{authorize:()=>false},{reserve:()=>false},{query:'x'.repeat(401)}]){
 assert.equal((await interpretDiscovery({...options,...change})).mode,'standard')
}
assert.equal(calls,0)
const out=await interpretDiscovery(options)
assert.deepEqual(out.results.map(r=>r.candidate.id),['c','b'])
assert.equal(out.results[0].candidate.score,84)
assert.deepEqual(out.results[0].matches,['bergamot','woody'])
assert.throws(()=>verifyIntent({...intent,avoidNotes:['bergamot']},vocabulary))
for(const interpret of [()=>({ ...intent,product:'fabricated'}),()=>({...intent,preferNotes:['fiction']}),()=>{throw Error()},()=>new Promise(()=>{})]){
 const fallback=await interpretDiscovery({...options,interpret,timeoutMs:10})
 assert.equal(fallback.mode,'standard')
 assert.deepEqual(fallback.results.map(x=>x.candidate),candidates)
}
const empty=await interpretDiscovery({...options,interpret:()=>({...intent,preferAccords:[],avoidAccords:['sweet','woody']})})
assert.equal(empty.results.length,0)
console.log('Guided discovery contract, consent, quota, grounding, rejection and fallback passed')

// Exercise the boundary with the real compiled catalog and the free engine's exclusions.
const fs=await import('node:fs'),vm=await import('node:vm')
const ctx=vm.createContext({importScripts(){},fetch:async()=>({json:async()=>JSON.parse(fs.readFileSync('.compiled/data/index.json'))})})
for(const name of ['frequency','model','search'])vm.runInContext(fs.readFileSync('public/'+name+'.js','utf8'),ctx)
await vm.runInContext('init()',ctx)
const pool=ctx.recommendations({mode:'taste',taste:{support:2,loves:['nbergamot'],avoids:['noud']},exclude:[]}).out
const byId=vm.runInContext('new Map(rows.map(x=>[x.r[8],x]))',ctx)
const eligible=Array.from(pool,({r,score})=>({id:r[8],notes:byId.get(r[8]).notes,accords:r[7],score}))
assert.equal(eligible.length,6)
const guided=await interpretDiscovery({...options,candidates:eligible})
assert(guided.results.length>0)
for(const {candidate} of guided.results){
 assert(eligible.includes(candidate))
 assert(!vm.runInContext('hasNote',ctx)(candidate.notes,['oud']))
 assert(!candidate.accords.includes('sweet'))
}
console.log('Free catalog eligibility preserved')
