// Run after npm run build. No accounts, network or private collector data needed.
import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const ctx=vm.createContext({importScripts(){},fetch:async()=>({json:async()=>JSON.parse(fs.readFileSync('.compiled/data/index.json'))}),
 localDay:()=> '2026-12-23',ratedIds:()=>['1','2']})
for(const name of ['frequency','model','stock','search','rotation','intelligence'])vm.runInContext(fs.readFileSync('public/'+name+'.js','utf8'),ctx)
const run=code=>vm.runInContext(code,ctx)
await run('init()')
const ids=run('new Map(rows.map((x,i)=>[x.r[8],i]))')
const contrast=run(`(()=>{
 const stub=(notes,id)=>['S'+id,'H',2026,notes,'','','',[],id]
 globalThis.state={Shelf:[],Samples:[],Wishlist:[],prefs:[],wears:[],rating1:1,rating2:5,fitSeason:'Winter'}
 globalThis.map={1:stub('pineapple, coffee, amber','1'),2:stub('pineapple, coffee, lily','2')}
 return tasteProfile()
})()`)
const profiles={empty:{},vanilla:{loves:['nvanilla'],support:1},citrus:{loves:['acitrus','nbergamot','nvetiver'],support:3},contrast}
const stats=[]
for(const [name,taste] of Object.entries(profiles)){
 const fast=ctx.fastFit(ctx.makeProfile(taste)),picks=[],leads=[],loss=[]
 for(let i=0;i<30;i++){
  const m={mode:'daily',taste,exclude:[],day:Date.parse('2026-12-23')/86400000+i,context:['fresh','citrus','green','amber']}
  const fresh=ctx.recommendations({...m,recent:leads.slice(-7),seen:leads.slice(-29)}).out
  const original=ctx.recommendations(m).out[0]
  assert.equal(new Set(fresh).size,4)
  loss.push((fast(ids.get(original))||50)-(fast(ids.get(fresh[0]))||50))
  picks.push(...fresh);leads.push(fresh[0])
 }
 const mean=loss.reduce((a,b)=>a+b,0)/30
 const row={name,distinct:new Set(picks).size,leads:new Set(leads).size,first1200:picks.filter(id=>ids.get(id)<1200&&!run('stapleIds').has(id)).length,meanLoss:+mean.toFixed(2)}
 console.log(row)
 stats.push(row)
}
// Our own well-known list may lead. Being early in the index must not.
assert(stats[0].first1200<20)
assert(stats.every(x=>x.leads>=8&&x.meanLoss<4.5)) // Scores spread up to 2.2 times wider than before.
