import fs from 'node:fs'
const [words,items]=JSON.parse(fs.readFileSync('.compiled/data/index.json','utf8'))
const frequency=new Map()
for(const row of items)for(const [prefix,col] of [['a',5],['n',6]]){
 for(const i of new Set(row[col])){
 const feature=prefix+words[i]
 frequency.set(feature,(frequency.get(feature)||0)+1)
 }
}
// Very rare materials receive the same capped weight. Keep the phone payload small.
const common=Object.fromEntries([...frequency].filter(([,count])=>count>=items.length*.004))
fs.writeFileSync('public/frequency.js','const scentCounts='+JSON.stringify({size:items.length,common})+'\n')
