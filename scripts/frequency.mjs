import fs from 'node:fs'
import vm from 'node:vm'
const [words,items]=JSON.parse(fs.readFileSync('.compiled/data/index.json','utf8'))
const canonicalNote=vm.runInNewContext(fs.readFileSync('public/model.js','utf8')+';canonicalNote')
// Rare scents are only there to be looked up. See compile.mjs.
const size=items.filter(row=>!row[10]).length
const frequency=new Map()
for(const row of items)if(!row[10])for(const [prefix,col] of [['a',5],['n',6]]){
 // Counted under the one name the app matches by, or a split note would look rare.
 for(const label of new Set(row[col].map(i=>prefix==='n'?canonicalNote(words[i]):words[i]))){
 const feature=prefix+label
 frequency.set(feature,(frequency.get(feature)||0)+1)
 }
}
// Very rare materials receive the same capped weight. Keep the phone payload small.
const common=Object.fromEntries([...frequency].filter(([,count])=>count>=size*.004))
// A yardstick for scores: every fourth scent on our own list of well-known ones.
// See yardstick in model.js. Ids missing from the catalog are skipped.
const staples=vm.runInNewContext(fs.readFileSync('public/stock.js','utf8')+';[...familiarScents,...stapleScents].map(x=>x[0])')
const byId=new Map(items.map(row=>[row[0],row]))
const panel=staples.filter((id,i)=>i%4===0&&byId.has(id)).map(id=>[byId.get(id)[5].map(i=>words[i]),byId.get(id)[6].map(i=>words[i])])
if(panel.length<40)throw Error('Too few well-known scents to scale scores: '+panel.length)
// Notes Ask KOLONE can recognize in a sentence.
const uses=new Map()
for(const row of items)for(const i of row[6])uses.set(words[i],(uses.get(words[i])||0)+1)
const notes=[...uses].filter(([,n])=>n>2).map(([name])=>name).sort()
fs.writeFileSync('public/frequency.js','const scentCounts='+JSON.stringify({total:items.length,size,common,panel,notes})+'\n')
