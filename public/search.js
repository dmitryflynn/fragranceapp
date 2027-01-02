importScripts('frequency.js','model.js','stock.js')
// Letters that no accent can be taken off, and the many ways to write "No 5".
const plainLetters={'œ':'oe','æ':'ae','ø':'o','ß':'ss','ł':'l','đ':'d','ı':'i'}
// Most names are plain letters, and those skip the slow part. It runs for every name on the
// first search.
const clean=s=>/^[\x00-\x7f]*$/.test(s)?s.toLowerCase().replace(/[^a-z0-9]+/g,''):s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[œæøßłđı]/g,c=>plainLetters[c]).replace(/\bn[°º]/g,'no').replace(/[^\p{L}\p{N}]/gu,'')
let rows,ready,words=[],col
// A scent someone added by hand.
function entry(r){
 const x={r,id:r[8],house:r[1],gender:r[9],perfumer:r[6]||'',notes:notesOf(r),name:clean(r[0]),plainHouse:clean(r[1])}
 x.short=shortName(x);x.title=x.name+x.plainHouse
 // The spaces keep "lilac, reed" from reading as Creed.
 x.key=[x.title,...x.notes.map(clean),clean(x.perfumer),...r[7].map(clean)].join(' ')
 return x
}
// "Bloom" is what people call Gucci Bloom, so the house in front doesn't count.
const shortName=({name,plainHouse:h})=>h&&name.length>h.length&&name.startsWith(h)?name.slice(h.length):name
// The catalog, one list per field for all 143,594 scents, with numbers for words. A small list
// for each scent took about three times as long to open, and far more memory. The accords, notes and
// leading notes of all scents follow each other, and the scent with number i has those from
// `at[i]` up to `at[i+1]`. The server opens a file that is already in this shape (build.mjs).
function toColumns([words,items]){
 const List=words.length<65536?Uint16Array:Uint32Array,one=k=>List.from(items,x=>x[k])
 const many=k=>{
  const at=new Uint32Array(items.length+1);for(let i=0;i<items.length;i++)at[i+1]=at[i]+(items[i][k]?.length||0)
  const list=new List(at[items.length]);for(let i=0;i<items.length;i++)if(items[i][k])list.set(items[i][k],at[i])
  return [list,at]
 }
 const genders=[...new Set(items.map(x=>x[4]))],[accords,accordAt]=many(5),[notes,noteAt]=many(6),[leads,leadAt]=many(8),[,nameAt]=many(1)
 // One digit in `masks` for each note, so a scent's digits sit where its notes do. A year of 0 is not known.
 return {words,genders,ids:items.map(x=>x[0]).join('\n'),names:items.map(x=>x[1]).join(''),nameAt,brand:one(2),year:Uint16Array.from(items,x=>x[3]),gender:Uint8Array.from(items,x=>genders.indexOf(x[4])),accords,accordAt,notes,noteAt,nose:one(7),leads,leadAt,masks:items.map(x=>x[9]||' '.repeat(x[6].length)).join(''),rare:Uint8Array.from(items,x=>x[10]||0)}
}
function openColumns(c){
 words=c.words;col={...c,ids:c.ids.split('\n')}
 const all=new Array(col.ids.length)
 for(let i=0;i<all.length;i++)all[i]=new Scent(i)
 rows=all
}
const nameOf=i=>col.names.slice(col.nameAt[i],col.nameAt[i+1]),yearOf=i=>col.year[i]?String(col.year[i]):''
const wordsFrom=(list,at,i)=>{const out=[];for(let j=at[i];j<at[i+1];j++)out.push(words[list[j]]);return out}
const anyFlag=(list,at,i,flags,most=1/0)=>{const end=Math.min(at[i+1],at[i]+most);for(let j=at[i];j<end;j++)if(flags[list[j]])return true;return false}
const noteFlag=(i,flags)=>anyFlag(col.notes,col.noteAt,i,flags),accordFlag=(i,flags,most)=>anyFlag(col.accords,col.accordAt,i,flags,most)
const noteCount=i=>col.noteAt[i+1]-col.noteAt[i],accordCount=i=>col.accordAt[i+1]-col.accordAt[i]
// One scent of the catalog. Loops over all of them should read the lists above by `i` and
// never `r` or `notes`, which are written out and kept on first use.
class Scent{
 constructor(i){this.i=i;this.full=this.listed=this.plain=this.ease=this.seasons=this.tiers=this.label=undefined}
 get id(){return col.ids[this.i]}
 get gender(){return col.genders[col.gender[this.i]]}
 get rare(){return col.rare[this.i]}
 get house(){return words[col.brand[this.i]]}
 get mask(){return col.masks.slice(col.noteAt[this.i],col.noteAt[this.i+1]).trim()}
 get perfumer(){return words[col.nose[this.i]]||''}
 get notes(){return this.listed??=wordsFrom(col.notes,col.noteAt,this.i)}
 get r(){const i=this.i;return this.full??=[nameOf(i),this.house,yearOf(i),'','','','',wordsFrom(col.accords,col.accordAt,i),col.ids[i],this.gender,'','',wordsFrom(col.leads,col.leadAt,i)]}
 get name(){return this.plain??=lines?.from===rows?plainName(this.i):clean(nameOf(this.i))}
 get plainHouse(){return plainWords()[col.brand[this.i]]}
 get short(){return shortName(this)}
 get title(){return this.name+this.plainHouse}
}
async function init(){
 const res=await fetch('data/index.json')
 openColumns(toColumns(await res.json()))
}
// Something worked out from the whole catalog once, when it is first needed. The server finds
// the ones with a name in `readyMade`, because build.mjs had this file work them out.
const readyMade={}
const once=(make,name)=>{let from,made;return ()=>{if(from!==rows){made=readyMade[name]?readyMade[name]():make();from=rows}return made}}
const canonicalWords=once(()=>words.map(canonicalNote)),plainWords=once(()=>words.map(clean))
const flagged=test=>{const out=new Uint8Array(words.length);let any=false;for(let i=0;i<out.length;i++)if(test(i)){out[i]=1;any=true}return any&&out}
// Every name and house in one long text, a line each, because looking through one text is
// many times faster than through 143,594.
let lines
const plainName=i=>lines.text.slice(lines.starts[i],lines.starts[i+1]-1-plainWords()[col.brand[i]].length)
const titles=once(()=>{
 const plain=plainWords(),starts=new Uint32Array(rows.length+1),lines=new Array(rows.length)
 for(let i=0;i<rows.length;i++){const line=rows[i].name+plain[col.brand[i]]+'\n';lines[i]=line;starts[i+1]=starts[i]+line.length}
 return {text:lines.join(''),starts}
},'titles')
// Marks the scents that have every term in their name, house, notes, accords or perfumer.
function having(terms){
 const {text,starts}=lines={...titles(),from:rows},plain=plainWords();let left
 for(const t of terms){
  const hit=new Uint8Array(rows.length)
  for(let i=0,at=text.indexOf(t);at>=0;at=text.indexOf(t,starts[i+1])){while(starts[i+1]<=at)i++;hit[i]=1}
  const inside=flagged(i=>plain[i].includes(t))
  // Straight down each list, as going scent by scent took four times as long.
  if(inside){
   for(const [list,at] of [[col.notes,col.noteAt],[col.accords,col.accordAt]])for(let j=0,i=0;j<list.length;j++)if(inside[list[j]]){while(at[i+1]<=j)i++;hit[i]=1}
   for(let i=0;i<hit.length;i++)if(inside[col.nose[i]])hit[i]=1
  }
  if(left)for(let i=0;i<hit.length;i++)hit[i]&=left[i]
  left=hit
 }
 return left
}
// shopEase reads four fields of a scent, so it gets those without the rest being written out.
const brief=Array(12).fill('')
function easeOf(x){
 if(x.ease!==undefined)return x.ease
 if(x.i===undefined)return x.ease=shopEase(x.r)
 brief[0]=nameOf(x.i);brief[1]=x.house;brief[2]=yearOf(x.i);brief[8]=x.id
 return x.ease=shopEase(brief)
}
// The same answer as seasonOf in model.js, from numbers. Tests hold the two together.
const seasonCue=once(()=>words.map(w=>seasonCues.map(rx=>rx.test(w)?cueWeight(w):0)))
const canonicalCue=once(()=>canonicalWords().map(w=>seasonCues.map(rx=>rx.test(w)?cueWeight(w):0)))
const seasonSets=new Map(),seasonCodes=once(()=>null,'seasons')
// Its first season times four plus its second, which is the first again when there is only
// one. 255 means the notes say nothing.
function seasonCode(x){
 const cue=seasonCue(),noteCue=canonicalCue(),canonical=canonicalWords(),sum=[0,0,0,0],{notes,accords}=col,first=col.noteAt[x.i],lead=col.accordAt[x.i]
 for(let j=0;j<accordCount(x.i);j++){const c=cue[accords[lead+j]],weight=accordWeight[j]??1;for(let k=0;k<4;k++)sum[k]+=weight*c[k]}
 for(let j=first;j<col.noteAt[x.i+1];j++){
  const label=canonical[notes[j]];let again=false
  for(let i=first;i<j&&!again;i++)again=canonical[notes[i]]===label
  if(!again){const c=noteCue[notes[j]];for(let k=0;k<4;k++)sum[k]+=c[k]}
 }
 let a=0,b=-1
 for(let k=1;k<4;k++)if(sum[k]>sum[a])a=k
 for(let k=0;k<4;k++)if(k!==a&&(b<0||sum[k]>sum[b]))b=k
 return !sum[a]?255:sum[b]>0&&sum[b]>=sum[a]*.4?a*4+b:a*4+a
}
function seasonsOf(x){
 if(x.seasons)return x.seasons
 if(x.i===undefined)return x.seasons=seasonOf([...x.r.slice(0,3),x.notes.join(', '),...x.r.slice(4)])
 const code=seasonCodes()?.[x.i]??seasonCode(x),a=code>>2,b=code&3
 let set=seasonSets.get(code)
 if(!set)seasonSets.set(code,set=code===255?[]:a===b?[seasons[a]]:[seasons[a],seasons[b]])
 return x.seasons=set
}
// Every scent vector in flat arrays, built on the first recommendation. About
// 6 MB, against well over 60 MB for the same vectors as Maps. The same arithmetic as
// scentVector in model.js, with a number for each label. Tests hold the two together.
const vectors=once(()=>{
 const labels=new Map(),names=[],number=l=>{let n=labels.get(l);if(n===undefined){labels.set(l,n=names.length);names.push(l)}return n}
 const asAccord=words.map(number),asNote=canonicalWords().map(number)
 // Filled in as labels come up: the plain note it belongs to, and how rare and which key it is, per channel.
 const kin=[],rarity=[[],[]],key=[[],[]],keys=new Map()
 const keyOf=(channel,l)=>{
  const name='an'[channel]+names[l],n=keys.size
  keys.set(name,n);key[channel][l]=n
  rarity[channel][l]=Math.min(1.65,.68+.175*Math.log((scentCounts.size+1)/((scentCounts.common[name]||0)+1)))
  return n
 }
 const {accords,notes}=col,starts=new Uint32Array(rows.length+1),list=[],value=[]
 let ids=new Uint16Array(1<<20),values=new Float32Array(1<<20),n=0
 for(let i=0;i<rows.length;i++){
  const a=col.accordAt[i],b=col.accordAt[i+1],c=col.noteAt[i],d=col.noteAt[i+1]
  // Rare scents can be looked up but are never offered, so they need no vector.
  if(!col.rare[i]&&a<b&&c<d)for(let channel=0;channel<2;channel++){
   list.length=0
   if(channel)for(let j=c;j<d;j++){const l=asNote[notes[j]];if(!list.includes(l))list.push(l)}
   else for(let j=a;j<b;j++){const l=asAccord[accords[j]];if(!list.includes(l))list.push(l)}
   const own=list.length
   if(channel)for(let j=0;j<own;j++){
    let k=kin[list[j]]
    if(k===undefined){const plain=noteKin(names[list[j]]);k=kin[list[j]]=plain?number(plain):-1}
    if(k>=0&&!list.includes(k))list.push(k)
   }
   let norm=0
   for(let j=0;j<list.length;j++){
    const l=list[j]
    if(key[channel][l]===undefined)keyOf(channel,l)
    let emphasis=.8
    if(!channel)emphasis=1/Math.sqrt(1+.48*j)
    else if(j<own){
     let rank=-1
     for(let q=a;q<b;q++)if(asAccord[accords[q]]===l){rank=q-a;break}
     emphasis=rank<0?1:1+.36/(1+rank)
    }
    const v=value[j]=rarity[channel][l]*emphasis
    norm+=v*v
   }
   if(n+list.length>ids.length){
    const more=new Uint16Array(n*2),higher=new Float32Array(n*2)
    more.set(ids);higher.set(values);ids=more;values=higher
   }
   const share=Math.sqrt((channel?.54:.46)/norm)
   for(let j=0;j<list.length;j++){ids[n]=key[channel][list[j]];values[n++]=value[j]*share}
  }
  starts[i+1]=n
 }
 const isAccord=new Uint8Array(keys.size)
 for(const [key,k] of keys)if(key[0]==='a')isAccord[k]=1
 return {keys,starts,ids:ids.slice(0,n),values:values.slice(0,n),accords:isAccord}
},'vectors')
// The same arithmetic as evaluateFit, over the flat table. Tests hold the two together.
function catalogStages(x){
 if(x.tiers)return x.tiers
 const {mask}=x;if(!mask)return
 x.tiers=[1,2,4].map(bit=>[...new Set(x.notes.filter((n,j)=>Number(mask[j])&bit).map(canonicalNote))])
 return x.tiers
}
// With `least`, a scent that can't reach that value gets -1 instead. Most can't, and that is known
// before the slow part, which is comparing it with every scent they rated.
function fastFit(profile){
 const {keys,starts,ids,values,accords}=vectors(),size=keys.size
 const opinion=new Float64Array(size),flags=new Uint8Array(size),links=new Array(size),here=new Float64Array(size)
 const put=(key,f)=>{const k=keys.get(key);if(k!==undefined)f(k)}
 for(const [key,v] of profile.evidence)put(key,k=>opinion[k]=v)
 for(const [key,v] of profile.counts)if(v>=2)put(key,k=>flags[k]|=4)
 for(const key of profile.loves)put(key,k=>{opinion[k]=1;flags[k]|=5})
 for(const key of profile.avoids)put(key,k=>{opinion[k]=-1;flags[k]=flags[k]&4|6})
 // Number, weight, number, weight: one plain list for each label is much quicker to go through.
 for(const [a,list] of profile.pairs)put(a,k=>links[k]=Float64Array.from(list.filter(([b])=>keys.has(b)).flatMap(([b,w])=>[keys.get(b),w])))
 // The scents they rated, side by side: for each label, how much of it every one of them has.
 // Most labels are in none of them, and those are passed over.
 const near=profile.neighbors.length,good=profile.neighbors.map(n=>n[0]>0),weights=profile.neighbors.map(n=>Math.min(1,Math.abs(n[0])))
 const wide=Math.ceil(near/4)*4,shares=new Float64Array(size*wide),known=new Uint8Array(size),dots=new Float64Array(wide),at=new Uint32Array(512),share=new Float64Array(512),most=new Float64Array(size),total=new Float64Array(size)
 profile.neighbors.forEach(([,vector],n)=>{for(const [key,v] of vector)put(key,k=>{
  shares[k*wide+n]=v;known[k]=1
  if(good[n]){most[k]=Math.max(most[k],v*weights[n]);total[k]+=v*weights[n]}
 })})
 return (i,least=0)=>{
  const from=starts[i],to=starts[i+1]
  let mass=0,positive=0,negative=0,hits=0,liked=0,blocked=0,less=0,rank=0,reliable=0,high=0,low=0,best=0,worst=0,agree=0
  for(let j=from;j<to;j++){
   const k=ids[j],v=values[j],o=opinion[k],place=accords[k]?rank++:0
   mass+=v;here[k]=v
   if(!o)continue
   hits++
   const f=flags[k]
   if(f&4||f&3)reliable++
   if(o>0)positive+=v*o
   else negative-=v*o
   if(f&2)accords[k]&&place>=LEADING?less+=v:blocked+=v
   else if(f&1)liked+=v
  }
  if(profile.pairs.size)for(let j=from;j<to;j++){
   const list=links[ids[j]]
   if(list)for(let q=0;q<list.length;q+=2)if(here[list[q]]){
    const signal=list[q+1]*Math.min(1,2.8*Math.sqrt(values[j]*here[list[q]]))
    if(signal>high)high=signal
    if(signal<low)low=signal
   }
  }
  for(let j=from;j<to;j++)here[ids[j]]=0
  // Avoided notes always lose, so skip the costlier comparisons.
  if(!mass||blocked)return 0
  const stage=profile.stages.size?stageEffect(catalogStages(rows[i]),profile):0
  const gain=32*positive/mass+18*high+21*Math.min(1,liked),loss=38*negative/mass-18*low+60*less
  const trust=Math.min(1,.42+.14*Math.log1p(Math.min(profile.support,hits+1))+.07*Math.min(reliable,4)+(liked||less?.22:0))
  if(least){
   // No favorite can be closer than `top`, nor all of them together than `sum`.
   let top=0,sum=0,any=hits||stage||high||low
   for(let j=from;j<to;j++){const k=ids[j];if(known[k]){any=1;top+=values[j]*most[k];sum+=values[j]*total[k]}}
   if(any){
    top=Math.min(1,top)
    const points=Math.max(0,(gain-loss+closePoints(top,0,top*sum))*trust)+stage
    if(50+curve((points-profile.shift)*profile.scale)<least-1e-6)return -1
   }
  }
  // Only the labels they have met, then four scents at a time, which is twice as quick as one.
  let met=0
  for(let j=from;j<to;j++){const k=ids[j];if(known[k]){at[met]=k*wide;share[met++]=values[j]}}
  for(let n=0;n<near;n+=4){
   let a=0,b=0,c=0,d=0
   for(let j=0;j<met;j++){const v=share[j],q=at[j]+n;a+=v*shares[q];b+=v*shares[q+1];c+=v*shares[q+2];d+=v*shares[q+3]}
   dots[n]=a;dots[n+1]=b;dots[n+2]=c;dots[n+3]=d
  }
  for(let n=0;n<near;n++){
   const dot=Math.min(1,dots[n])*weights[n]
   agree+=good[n]?dot*dot:-.6*dot*dot
   if(good[n]){if(dot>best)best=dot}else if(dot>worst)worst=dot
  }
  if(!stage&&!hits&&!high&&!low&&!best&&!worst)return 0
  const support=evidenceScale(hits,liked,negative,best,worst,high,low)*trust
  return Math.max(2,Math.min(98,50+curve(((gain-loss+closePoints(best,worst,agree))*support+stage-profile.shift)*profile.scale)))
 }
}
// Picks come from two shortlists. `shops` holds scents people can realistically
// find (see stock.js) and `finds` holds everything else. Slots alternate between
// them, so a page always mixes something to go and smell with something new.
const shortlist=100
// How much of a scent someone already owns, from 0 to 1. Two different famous scents are
// almost never more than .45 alike, so from there on a new bottle adds less and less, and
// past `tooAlike` it is the same purchase twice.
const freshUntil=.45,tooAlike=.75
function shelfOverlap(list){
 const {starts,ids:keyIds,values,keys}=vectors(),own=[],twins=new Set(),dense=[]
 for(const x of list){
  own.push(x.r);for(const id of comparedWith(x.id))twins.add(id)
  if(starts[x.i]===starts[x.i+1])continue
  const v=new Float32Array(keys.size)
  for(let j=starts[x.i];j<starts[x.i+1];j++)v[keyIds[j]]=values[j]
  dense.push(v)
 }
 return {own,of(x){
  if(twins.has(x.id))return 1
  let most=0
  for(const v of dense){
   let dot=0
   for(let j=starts[x.i];j<starts[x.i+1];j++)dot+=values[j]*v[keyIds[j]]
   if(dot>most)most=dot
  }
  return most
 }}
}
// Which scents are on each of these lists, in one pass: bit 1 for the first list, 2 for the
// next, then 4 and 8.
function onLists(...lists){
 const sets=lists.map(l=>new Set(l)),marks=new Uint8Array(rows.length)
 for(let i=0;i<marks.length;i++){const id=col.ids[i];for(let n=0;n<sets.length;n++)if(sets[n].size&&sets[n].has(id))marks[i]|=1<<n}
 return marks
}
const overlapPenalty=o=>40*Math.max(0,o-freshUntil)
// Points for what surrounds a scent: its brand, its price, and who it is made for. They order
// suggestions and never change a Scent Fit. Worked out per brand, as thousands share one.
function surroundings(m,mine,{anyPrice,anyone}={}){
 const taste=m.taste||{},houses=new Map(taste.houses||[]),usual=anyPrice?0:usualPrice(mine.own),[level,priced]=taste.spend||[0,0],[side,sided]=taste.audience||[0,0]
 const ownHouses=new Set(mine.own.map(r=>r[1])),perBrand=new Map(),lean=anyone?[]:taste.lean||m.lean||[]
 // What they asked for wins. Otherwise their favorites say who they usually buy.
 const forWhom=lean.length||anyone?g=>leanPenalty(lean,g):g=>6*Math.min(1,sided/3)*Math.abs((sideOf[g]??0)-side)
 const genders={}
 return x=>{
  let points=perBrand.get(x.house)
  if(points===undefined){
   const liked=houses.get(x.house)||0,price=priceLevel(x.r)
   points=liked-(usual?6*Math.max(0,price-usual):0)-(priced>1&&price&&!anyPrice?2*Math.abs(price-level):0)-(everydayHouses.has(x.house)&&!ownHouses.has(x.house)&&liked<=0?14:0)
   perBrand.set(x.house,points)
  }
  return points-(genders[x.gender]??=forWhom(x.gender))
 }
}
// An easy-to-find scent must stay this close to the best alternative.
const mixMargin=10,similarMargin=25
function offer(list,candidate){
 list.push(candidate)
 list.sort((a,b)=>b.quality-a.quality)
 if(list.length>shortlist)list.pop()
}
const nosesOf=text=>text.toLowerCase().split(',').map(n=>n.trim()).filter(n=>n.length>3&&n!=='unknown')
function recommendations(m){
 // The Friday drop ranks like a daily page, with one more slot and its own seed.
 const drop=m.mode==='drop',daily=drop||m.mode==='daily',similar=m.mode==='similar'
 const source=similar?m.seed[0]:null
 const profile=makeProfile(m.taste||m)
 const marks=onLists(m.exclude||[],m.shelf||[],m.hidden||[],daily&&m.recent||[]),shops=[],finds=[],owned=new Map()
 const recent=new Set(m.recent),seen=new Set(m.seen),mine=shelfOverlap(rows.filter((x,i)=>marks[i]&2)),around=surroundings(m,mine)
 const context=m.context||[]
 const stageReady=profile.stages.size>0
 const own=(r,notes)=>{const line=lineOf(r,notes);owned.has(line.house)?owned.get(line.house).push(line):owned.set(line.house,[line])}
 // A top pick rests for a week, along with its reissues.
 for(let i=0;i<rows.length;i++)if(marks[i]&9)own(rows[i].r,rows[i].notes)
 if(source)own(source)
 const enough=stageReady||profile.pairs.size||profile.neighbors.length||profile.loves.size||profile.evidence.size||profile.avoids.size
 const {starts,ids,values,keys}=vectors(),fit=!similar&&enough?fastFit(profile):null
 let target,dense,sameNose
 const badNotes=flagged(i=>hasNote([words[i]],avoidedNotes(profile))),badAccords=flagged(i=>avoidedAccords(profile).includes(words[i]))
 const refused=x=>badNotes&&noteFlag(x.i,badNotes)||badAccords&&accordFlag(x.i,badAccords,LEADING)
 const compared=new Set(similar?comparedWith(source[8]):[])
 if(similar){
  const noses=nosesOf(source[6]||'');sameNose=noses.length&&flagged(i=>nosesOf(words[i]).some(n=>noses.includes(n)))
  target=scentVector(source[7],notesOf(source));dense=new Float64Array(keys.size)
  for(const [key,v] of target)if(keys.has(key))dense[keys.get(key)]=v
 }
 for(let i=0;i<rows.length;i++){
  if(starts[i]===starts[i+1])continue
  if(marks[i]&5)continue
  const x=rows[i],id=x.id,ease=easeOf(x),list=ease?shops:finds,full=list.length===shortlist
  // Filling a gap needs scents made for that season first, not just passable in it.
  if(m.season&&seasonsOf(x)[0]!==m.season)continue
  let quality,base=50
  if(similar){
   quality=0
   for(let j=starts[i];j<starts[i+1];j++)quality+=values[j]*dense[ids[j]]
   if(!quality&&!compared.has(id)||profile.avoids.size&&refused(x))continue
   quality=100*Math.min(1,quality)
   // Known comparisons lead. Two scents for the same people, by one perfumer or from one house
   // are more often alike than their notes tell.
   if(compared.has(id))quality+=200
   else quality+=(x.gender===source[9]?8:x.gender!=='unisex'&&source[9]!=='unisex'?-8:0)+(sameNose&&sameNose[col.nose[i]]?10:0)+(x.house===source[1]?4:0)
  }else{
   // Daily variation is bounded, so a weak candidate cannot eclipse a strong fit.
   let noise=(Number(id)^m.day)>>>0
   noise=Math.imul(noise^(noise>>>16),0x45d9f3b)
   noise=Math.imul(noise^(noise>>>16),0x45d9f3b)>>>0
   // Lean toward well-known scents. Undated records and short runs are hard to try.
   const extra=around(x)+(ease===2?4:!ease&&(!Number(col.year[i])||shortRun.test(nameOf(i)))?-4:0),luck=daily?noise/4294967296:0,spread=Math.max(4,8-profile.support)
   const value=fit?fit(i,full?Math.max(50,list[shortlist-1].quality-extra-luck*spread):50):0
   // Zero means nothing in common, or an avoided note. Only daily discovery may explore the first.
   if(value&&value<50||!value&&(!daily||refused(x)))continue
   quality=(value||50)+luck*(value?spread:5)+extra
   base=value||50
   // Reward informative listings on a cold start, never their order in the index.
   if(!value)quality+=Math.min(1,noteCount(i)/5)*.6+Math.min(1,accordCount(i)/3)*.4
  }
  let overlap=0
  if(!similar){
   if(full&&quality<=list[shortlist-1].quality)continue
   overlap=mine.of(x)
   if(overlap>tooAlike)continue
   quality-=overlapPenalty(overlap)
  }
  if(full&&quality<=list[shortlist-1].quality||ease<2&&sideProduct.test(x.r[0]))continue
  const line=lineOf(x.r,x.notes)
  if(owned.get(line.house)?.some(o=>sameLine(o,line)))continue
  let shared
  if(similar){
   const v=scentVector(x.r[7],x.notes)
   shared=[...new Set([...x.r[7].map(a=>'a'+a),...x.notes.map(n=>'n'+canonicalNote(n))].filter(k=>target.has(k)).sort((a,b)=>target.get(b)*v.get(b)-target.get(a)*v.get(a)).map(k=>k.slice(1)))]
   if(shared.length<2&&!compared.has(id))continue
  }
  offer(list,{x,quality,base,shared,line,overlap,penalty:0})
 }
 const all=()=>[...shops,...finds]
 for(const c of all())c.v=scentVector(c.x.r[7],c.x.notes)
 if(daily){
  for(const c of all()){
   const r=c.x.r,id=r[8]
   c.context=Math.min(2,context.filter(k=>r[7].some(a=>a.includes(k))).length)
   c.repeat=seen.has(id)?3:0
  }
 }
 const out=[]
 while(shops.length+finds.length&&out.length<(drop?5:daily?4:6)){
  const slot=out.length
  const rank=c=>{
   if(!daily)return c.quality-c.penalty
   const adjusted=c.quality-c.penalty-c.repeat
   if(!slot)return adjusted+c.context*.75
   if(slot===1)return adjusted+.6*(c.base-c.quality)
   if(slot===2)return adjusted+1.5*c.context-10*c.overlap
   return adjusted-6*c.overlap-c.penalty*.5
  }
  const top=list=>{
   let best=0
   for(let i=1;i<list.length;i++)if(rank(list[i])>rank(list[best]))best=i
   return best
  }
  const shop=top(shops),find=top(finds)
  const shopRank=shops.length?rank(shops[shop]):-Infinity,findRank=finds.length?rank(finds[find]):-Infinity
  // Similar shows the closest match on even slots and a findable one on odd slots.
  // Daily and taste picks alternate, findable first.
  let list
  if(similar)list=shopRank>=findRank||slot%2&&shopRank>=findRank-similarMargin?shops:finds
  // With nothing to go on yet, unknown names help nobody. Stay with findable scents,
  // and leave one discovery for someone who has only started.
  else if(shops.length&&(!enough||profile.support<6&&slot!==3))list=shops
  else list=slot%2?(findRank>=shopRank-mixMargin?finds:shops):(shopRank>=findRank-mixMargin?shops:finds)
  let best=list===shops?shop:find
  if(daily&&slot===3){
   const pool=list.filter(c=>rank(c)>=rank(list[best])-7).sort((a,b)=>rank(b)-rank(a)).slice(0,32)
   best=list.indexOf(pool[Math.abs(Math.trunc(m.day||0))%pool.length])
  }
  const chosen=list.splice(best,1)[0],r=chosen.x.r
  if(daily)out.push(r[8])
  else{
   const match=similar?null:evaluateFit(chosen.v,profile,true,stageReady?catalogStages(chosen.x):undefined)
   out.push({r,score:match?.score,...(match?.parts.similar.near>=.3?{like:match.parts.similar.bestId}:{}),shared:chosen.shared||(match.positive.length?match.positive:match.parts.development.notes)})
  }
  for(const pool of [shops,finds])for(let i=pool.length-1;i>=0;i--){
   const candidate=pool[i]
   if(sameLine(chosen.line,candidate.line)){pool.splice(i,1);continue}
   const sameHouse=r[1]===candidate.x.r[1]
   const likeness=scentSimilarity(chosen.v,candidate.v)
   const penalty=similar?(sameHouse?3:0):(sameHouse?9:0)+Math.max(0,likeness-.38)*24
   candidate.penalty=Math.max(candidate.penalty,penalty)
  }
 }
 // With very strict filters a repeat still beats an empty page.
 if(daily&&!out.length&&recent.size)return recommendations({...m,recent:[]})
 // Slots decide what is included. People read the list best match first.
 // The first one gets the page to itself, so it should be one they can go and try, as long as
 // it fits about as well as the best.
 if(m.mode==='taste'){
  out.sort((a,b)=>b.score-a.score)
  const lead=out.findIndex(x=>shopEase(x.r)&&x.score>=out[0].score-8)
  if(lead>0)out.unshift(...out.splice(lead,1))
 }
 return {seq:m.seq,out}
}
// Scents that match what someone asked for in words, like coffee under a price. Leading
// with the scent counts far more than listing it, and scents people can find come first.
function findScents(m){
 const profile=makeProfile(m.taste||{}),known=profile.stages.size||profile.pairs.size||profile.neighbors.length||profile.loves.size||profile.evidence.size,fit=known?fastFit(profile):null
 const want=m.want||[],also=m.also||[],marks=onLists(m.exclude||[],m.shelf||[],m.hidden||[]),owned=[],list=[]
 const mine=shelfOverlap(rows.filter((x,i)=>marks[i]&2)),around=surroundings(m,mine,{anyPrice:!!m.max,anyone:!!m.gender})
 for(let i=0;i<rows.length;i++)if(marks[i]&1)owned.push(lineOf(rows[i].r,rows[i].notes))
 // What they turned down in words counts further down the list, as in hasScent.
 const refused=(m.avoid||[]).filter(w=>!want.includes(w)),avoid=new Set([...refused,...avoidedAccords(profile)].filter(w=>!want.includes(w))),avoidNotes=[...(m.avoid||[]),...avoidedNotes(profile)].filter(w=>!want.includes(w))
 const named=new Map(want.map(w=>[w,new RegExp('\\b'+w+'\\b','i')])),listed=new Map(),listsNote=(x,w)=>{
  let notes=listed.get(w);if(notes===undefined)listed.set(w,notes=flagged(i=>listsWord([words[i]],w)))
  return notes&&noteFlag(x.i,notes)
 }
 const badNotes=flagged(i=>hasNote([words[i]],avoidNotes))
 for(let i=0;i<rows.length;i++){
  const x=rows[i]
  if(x.rare||marks[i]&5||!accordCount(i)||!noteCount(i))continue
  if(m.gender&&x.gender!==m.gender&&x.gender!=='unisex')continue
  const r=x.r
  const level=priceLevel(r)
  if(m.max&&level>m.max)continue
  if(r[7].slice(0,3).some(a=>avoid.has(a))||refused.length&&r[7].slice(0,5).some(a=>refused.includes(a))||badNotes&&noteFlag(i,badNotes))continue
  let quality=0,missing=0
  for(const w of want){
   const place=r[7].indexOf(w),listed=listsNote(x,w)
   if(place<0&&!listed){missing++;continue}
   quality+=(place<0?0:56-14*place)+(listed?16:0)+(named.get(w).test(r[0])?8:0)
  }
  if(want.length&&missing===want.length)continue
  if(want.length)quality=quality/want.length-missing*22
  if(m.season&&!seasonsOf(x).includes(m.season))continue
  for(const w of also)if(r[7].slice(0,4).includes(w)||listsNote(x,w))quality+=12
  const value=fit?fit(i):0
  if(!want.length&&fit&&value<50)continue
  quality+=value?(value-50)*(want.length?.25:1):0
  const ease=easeOf(x)
  quality+=ease===2?18:ease?10:!Number(r[2])||shortRun.test(r[0])?-26:level?0:-16
  quality-=m.max&&!level?14:0
  quality+=around(x)
  if(list.length===120&&quality<=list[119].quality||ease<2&&sideProduct.test(r[0]))continue
  // Asking for vanilla with vanilla on the shelf is fine. A copy of that bottle isn't.
  const overlap=mine.of(x)
  if(overlap>tooAlike)continue
  quality-=overlapPenalty(overlap)
  if(list.length<120||quality>list[list.length-1].quality){list.push({x,quality,level});list.sort((a,b)=>b.quality-a.quality);if(list.length>120)list.pop()}
 }
 const out=[],lines=[...owned],houses=new Map()
 while(list.length&&out.length<6){
  let best=0;const rank=c=>c.quality-12*(houses.get(c.x.r[1])||0)
  for(let i=1;i<list.length;i++)if(rank(list[i])>rank(list[best]))best=i
  const {x}=list.splice(best,1)[0],line=lineOf(x.r,x.notes)
  if(lines.some(o=>o.house===line.house&&sameLine(o,line)))continue
  lines.push(line);houses.set(x.r[1],(houses.get(x.r[1])||0)+1);out.push({r:x.r})
 }
 return {seq:m.seq,out}
}
const avoidedNotes=p=>p.avoidedNotes??=[...p.avoids].filter(k=>k[0]==='n').map(k=>k.slice(1))
const avoidedAccords=p=>p.avoidedAccords??=[...p.avoids].filter(k=>k[0]==='a').map(k=>k.slice(1))

// Notes that show up far more often in new releases than they used to. This counts
// our own catalog only. It uses no votes or popularity. Our two sources spell some
// notes differently, which looks like a huge jump, so extreme rises are left out.
const risingNotes=once(()=>{
 const canonical=canonicalWords()
 // Brands announce next year's scents early, and a handful would shift every window by a year.
 const thisYear=new Date().getFullYear();let latest=0
 for(let i=0;i<rows.length;i++)if(!col.rare[i]&&Number(col.year[i])<=thisYear)latest=Math.max(latest,Number(col.year[i]))
 const fresh=new Map(),before=new Map();let freshTotal=0,beforeTotal=0
 for(const x of rows){
  const year=Number(col.year[x.i]),now=year>=latest-2
  if(x.rare||!now&&(year<latest-14||year>latest-5||!year))continue
  now?freshTotal++:beforeTotal++
  const counts=now?fresh:before
  for(const n of new Set(Array.from(col.notes.subarray(col.noteAt[x.i],col.noteAt[x.i+1]),i=>canonical[i])))counts.set(n,(counts.get(n)||0)+1)
 }
 const list=[...fresh].map(([n,k])=>[n,k/freshTotal,(before.get(n)||0)/(beforeTotal||1)])
  .filter(([n,now,then])=>now>=.012&&then>=.002&&now/then>=1.6&&now/then<=8&&!/\babsolute\b|\baccord\b|\bnotes?$/.test(n))
  .sort((a,b)=>b[1]/b[2]-a[1]/a[2]).map(x=>x[0])
 const out=[]
 // "Coconut milk" says nothing new once milk is on the list.
 for(const n of list)if(!out.some(o=>(' '+n+' ').includes(' '+o+' ')||(' '+o+' ').includes(' '+n+' ')))out.push(n)
 return out.slice(0,12)
})

// Fragrance names inside a sentence, longest first, found in one pass. If they said the
// house too, that one wins. `known` skips words that are also ordinary English.
const allNames=once(()=>{
 lines={...titles(),from:rows}
 return new Set(rows.map((x,i)=>plainName(i)))
})
// A rare scent's name counts only when the house is there too, because so many of them are
// ordinary words, like "Date Night" or "Why Not".
function namesIn(m){
 const names=allNames()
 const tokens=m.q.replace(/[^\p{L}\p{N}'’&. ]/gu,' ').split(/\s+/).map(w=>w.replace(/^[.'’]+|[.'’]+$/g,'')).filter(Boolean).slice(0,40),said=clean(m.q),out=[],used=new Set()
 for(let size=Math.min(6,tokens.length);size&&out.length<8;size--)for(let i=0;i+size<=tokens.length&&out.length<8;i++){
  const span=Array.from({length:size},(_,n)=>i+n),name=tokens.slice(i,i+size).join(' '),key=clean(name)
  if(key.length<(size>1?6:4)||span.some(n=>used.has(n))||!names.has(key)||size===1&&m.known?.includes(name.toLowerCase()))continue
  const same=look({q:name,start:0},[]).found.filter(x=>x.name===key)
  const x=same.find(x=>said.includes(x.plainHouse))||same.find(x=>!x.rare)
  if(!x)continue
  if(size>1)span.forEach(n=>used.add(n))
  out.push({r:x.r,size,house:said.includes(x.plainHouse)})
 }
 // One common word may be a name by chance, so a longer near miss goes before it.
 if(!out.some(x=>x.size>1||x.house))for(const x of nearlyNamed(tokens,m.known||[],said)){const same=out.findIndex(o=>o.r[8]===x.r[8]);if(same<0)out.unshift(x)}
 return {seq:m.seq,out}
}
// "Is br540 worth it", "baccarat rouge" and "sauvge" name a well-known scent without getting its
// name right. Only those are tried, because with every scent in the running any two words fit one.
const famousNames=once(()=>{
 const out=[]
 for(const x of rows)if(stapleIds.has(x.id))for(const name of new Set([x.name,x.short]))if(name.length>3)out.push({x,name,bits:lettersOf(name)})
 return out
})
function nearlyNamed(tokens,known,said){
 const plain=tokens.map(clean)
 for(const w of plain)if(Object.hasOwn(nicknames,w)){const r=look({q:nicknames[w],start:0},[]).found[0];if(r)return [{r:r.r,size:2,house:true}]}
 let best=null
 for(let size=Math.min(5,tokens.length);size;size--)for(let i=0;i+size<=tokens.length;i++){
  const key=plain.slice(i,i+size).join('');if(key.length<(size>1?8:6)||size===1&&known.includes(key)||size>1&&plain.slice(i,i+size).every(w=>known.includes(w)||w.length<4))continue
  const most=key.length>10?2:1,bits=lettersOf(key)
  for(const {x,name,bits:letters} of famousNames()){
   const start=size>1&&name.startsWith(key),far=start?.5:name[0]!==key[0]||bitCount(bits^letters)>most*2?3:slips(key,name)
   if(far>most)continue
   const house=said.includes(x.plainHouse),score=far-key.length*.1-(house?1:0)+(name.length-key.length)*.02
   if(!best||score<best.score)best={score,x,size,house}
  }
 }
 return best?[{r:best.x.r,size:best.size,house:best.house}]:[]
}
// ---------- Printed labels ----------
// Finds the bottle a label belongs to, for the bottle scan. Labels are read by a machine
// from a photo, so brands are shortened (YSL), letters are wrong (Sauvagc) and words like
// "natural spray" are mixed in. Each label gets its closest bottles, best first, and
// `same` is true only when the name and the house both agree and nothing else fits as well.
const houseNames={ysl:'yvessaintlaurent',saintlaurent:'yvessaintlaurent',mfk:'maisonfranciskurkdjian',franciskurkdjian:'maisonfranciskurkdjian',jpg:'jeanpaulgaultier',gaultier:'jeanpaulgaultier',dg:'dolcegabbana',dolceandgabbana:'dolcegabbana',ck:'calvinklein',pdm:'parfumsdemarly',marly:'parfumsdemarly',margiela:'maisonmartinmargiela',maisonmargiela:'maisonmartinmargiela',replica:'maisonmartinmargiela',maisonmargielareplica:'maisonmartinmargiela',christiandior:'dior',rabanne:'pacorabanne',armani:'giorgioarmani',emporioarmani:'giorgioarmani',armaniprive:'giorgioarmani',kilian:'bykilian',kilianparis:'bykilian',boss:'hugoboss',hugo:'hugoboss',jomalone:'jomalonelondon',lv:'louisvuitton',adp:'acquadiparma',thierrymugler:'mugler',ch:'carolinaherrera',viktorandrolf:'viktorrolf',vr:'viktorrolf',cdg:'commedesgarcons',tf:'tomford',narciso:'narcisorodriguez',ferragamo:'salvatoreferragamo',lauder:'esteelauder',dkny:'donnakaran',casamorati:'xerjoff',casamorati1888:'xerjoff',editionsdefredericmalle:'fredericmalle',malle:'fredericmalle',frenchavenue:'fragranceworld',roja:'rojadove'}
const strengths=[['edp',/\b(l )?eau de p[ae]rf\w{1,3}\b|\bedp\b/g],['edt',/\b(l )?eau de toil\w{2,5}\b|\bedt\b/g],['edc',/\beau de cologne\b|\bedc\b/g],['extrait',/\bextrait( de parfum)?\b/g],['parfum',/\b(le )?parfum\b/g]]
// Samples and testers say what they are, often in bigger letters than the scent's name.
const labelNoise=/\b(natural spray|vaporisateur( natural spray)?|spray|atomi[sz]eur|new york|made in \w+|not (for|to be) (resale|sale|sold)|(free |tester |perfume |fragrance )?samples?( only| vial| spray)?|testers?|echantillon( gratuit)?|(ne peut etre vendu|vente interdite)|(for )?promotional use only|e? ?(0[ .]\d{1,3}|\d{1,2}[ .]\d|\d+) ?(ml|fl ?oz|oz|floz))\b/g
const simple=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\bn[°º]\s*/g,'no ').replace(/[‘’'`´]/g,' ').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\bone\b/g,'1')
const pressed=s=>s.replaceAll(' ','')
// How alike two words are, from 0 to 1, by the letters that would have to change.
// One row of the table is kept and written over, as this runs for every name in the catalog.
let edits=new Uint16Array(128)
function alike(a,b){
 if(a===b)return 1
 const n=a.length,m=b.length,most=Math.max(n,m)
 if(!n||!m||Math.abs(n-m)>most*.4)return 0
 if(m>=edits.length)edits=new Uint16Array(m+64)
 const row=edits
 for(let j=0;j<=m;j++)row[j]=j
 for(let i=1;i<=n;i++){
  const letter=a.charCodeAt(i-1);let corner=row[0],left=row[0]=i
  for(let j=1;j<=m;j++){
   const above=row[j];let cost=corner+(letter===b.charCodeAt(j-1)?0:1)
   if(above+1<cost)cost=above+1
   if(left+1<cost)cost=left+1
   corner=above;row[j]=left=cost
  }
 }
 return 1-row[m]/most
}
// "Sauvage Eau de Parfum" becomes its name and its strength, because the strength decides
// between two real bottles and says nothing about the name.
function labelText(text){
 let s=' '+simple(text).replace(labelNoise,' ').replace(/\s+/g,' ')+' ',strength=''
 const whole=s;for(const [kind,rx] of strengths){const cut=s.replace(rx,' ');if(cut!==s){strength||=kind;s=cut}}
 if(!s.trim())s=whole // "Le Parfum" and nothing else is the name.
 s=s.replace(/\s+/g,' ').trim()
 const year=/ (19|20)\d\d$/.exec(s)?.[0]||''
 return {bare:year?s.slice(0,-5):s,strength,year}
}
// Lines, short house names and perfumers that some houses print beside the name.
const houseLines=[
 [/^tom ford$/,['private blend'],/\bprivate blend( collection)?\b/],
 [/^chanel$/,['exclusifs'],/\b(les )?exclusifs( de)?\b/],
 [/armani/,['prive'],/\bprive\b/],
 [/^guerlain$/,['l art','absolus'],/\bl art (et )?la matiere\b|\bles absolus d orient\b/],
 [/^hermes$/,['hermessence'],/\bhermessence\b/],
 [/^xerjoff$/,['casamorati'],/\bcasamorati( 1888)?\b/],
 [/saint laurent/,['vestiaire'],/\ble vestiaire des parfums\b/],
 [/^dior$/,['collection'],/\bla collection privee\b/],
 [/^givenchy$/,['collection'],/\bla collection particuliere\b/],
 [/^calvin klein$/,['ck'],/\bck\b ?(?=.)/],
 [/^donna karan$/,['dkny'],/\bdkny\b/],
 [/^(abercrombie|hollister)/,[' cologne'],/ cologne$/],
 [/malle$/,['ropion','roucel','ellena','flechier','bourdon','giacobetti','roudnitska','schwieger','grojsman','jovanovic','benaim','flipo','bal','helley'],/\b(par |by )?(dominique ropion|maurice roucel|jean claude ellena|edouard flechier|pierre bourdon|olivia giacobetti|edmond roudnitska|michel roudnitska|ralf schwieger|sophia grojsman|bruno jovanovic|carlos benaim|anne flipo|fanny bal|suzy le helley)\b/]
]
// What to leave out of the names of one house. Each cut starts with the letters it needs, as
// most names have none of them and looking for those is much quicker.
function houseWords(house){
 if(!house)return []
 const cuts=[[[house],new RegExp('\\b'+house+'\\b','g')]]
 const own=house.split(' ').filter(w=>w.length>3&&!/^(maison|parfums?|acqua|perfumes|jean|paul)$/.test(w));if(own.length)cuts.push([own,new RegExp('\\b('+own.join('|')+')\\b','g')])
 cuts.push([['emporio','xj 1861','mediterraneo'],/\b(emporio|xj 1861|blue? mediterraneo)\b/g],[[' by',' de',' d'],/ (by|de|d)$/])
 if(/margiela/.test(house))cuts.push([['replica'],/\breplica\b/])
 if(/jo malone/.test(house))cuts.push([[' cologne'],/ cologne( intense)?$/])
 for(const [who,letters,rx] of houseLines)if(who.test(house))cuts.push([letters,rx])
 return cuts
}
// The house inside the name, like "Creed Aventus" or "Boss Bottled", counts for neither.
// So do a line's name and the year of a reissue, which bottles rarely print.
function labelParts({bare,strength,year},house){
 for(const [letters,rx] of house.cuts??=houseWords(house.plain)){
  if(!letters.some(l=>bare.includes(l)))continue
  const cut=bare.replace(rx,' ')
  if(cut!==bare)bare=cut.replace(/\s+/g,' ').trim()||bare
 }
 return {core:pressed(bare),words:bare.split(' '),strength,year}
}
const labelRows=once(()=>{
 const houses=new Map(),ofWord=[]
 for(const x of rows){
  let house=ofWord[col.brand[x.i]]
  if(house===undefined){
   const plain=simple(x.house),key=pressed(plain)
   house=key?houses.get(key):null
   if(house===undefined)houses.set(key,house={key,plain,list:[]})
   ofWord[col.brand[x.i]]=house
  }
  house?.list.push(x)
 }
 return [...houses.values()]
})
// Every word in a catalog name has a number, so how alike it is to a word on the label is
// worked out once per scan.
const wordNumbers=new Map()
const numbered=parts=>{parts.numbers=parts.words.map(w=>{let n=wordNumbers.get(w);if(n===undefined)wordNumbers.set(w,n=wordNumbers.size);return n});return parts}
const labelLines=once(()=>null,'labels')
const partsOf=(x,house)=>{
 if(x.label)return x.label
 const line=x.i===undefined?'':labelLines()?.[x.i]
 if(!line)return x.label=numbered(labelParts(labelText(x.i===undefined?x.r[0]:nameOf(x.i)),house))
 const [bare,strength,year]=line.split('\t')
 return x.label=numbered({core:pressed(bare),words:bare.split(' '),strength,year})
}
// What build.mjs keeps for the server. Each has to come back exactly as it is made here.
function serverTables(){
 const {keys,starts,ids,values,accords}=vectors(),lines=[]
 for(const house of labelRows())for(const x of house.list){const {words:w,strength,year}=partsOf(x,house);lines[x.i]=[w.join(' '),strength,year].join('\t')}
 return {titles:titles(),spelled:{lines:spelledWords().join('\n')},seasons:{codes:Uint8Array.from(rows,seasonCode)},vectors:{names:[...keys.keys()],starts,ids,values,accords},labels:{lines:Array.from(rows,(x,i)=>lines[i]||'').join('\n')}}
}
const houseKey=text=>{const k=pressed(simple(text).replace(/\b(parfums?|paris|london|new york|fragrances?|perfumes?|beauty|milano|and)\b/g,' '))||pressed(simple(text));return houseNames[k]||houseNames[pressed(simple(text))]||k}
function houseFit(key,house){
 if(!key)return 0
 if(key===house.key)return 1
 const own=house.short??=houseKey(house.plain)
 if(key===own)return 1
 if(Math.min(key.length,own.length)>=4&&(key.includes(own)||own.includes(key)))return .94
 const near=alike(key,own);return near>=.74?near:0
}
// Who a scent is for, and a small word like "the", are often left off one side. They count a little.
const lightWords=/^(for|pour|him|her|men|man|women|woman|homme|femme|the|le|la|les|l)$/
const wordWeight=w=>lightWords.test(w)?.6:Math.max(1,Math.min(w.length,7))
const articles=/^(the|le|la|les|l) (?=..)/
const plainCore=p=>p.plainCore??=pressed(p.words.join(' ').replace(articles,''))
const mainWord=w=>w.length>2&&!/^(extreme|intense|intensely|elixir|absolu|absolute|night|homme|pour|femme|men|women|man|woman|for|her|him|the|noir|black|sport|eau|cologne|le|la|de|du)$/.test(w)
// `known` keeps, for each word on the label, how alike the catalog's words are to it.
// Anything under `least` is of no use, so the slow comparison is skipped when it can't get there.
function nameFit(a,b,known,least){
 if(a.core===b.core)return 1
 if(plainCore(a)===plainCore(b))return .985
 // Words can be missing or in another order. The word that carries the name has to be there,
 // so Spicebomb Extreme is closer to Spicebomb than to Flowerbomb Extreme. A word only one side has counts against it.
 const near=a.near??=a.words.map(w=>{let kept=known.get(w);if(!kept)known.set(w,kept=[]);return kept}),main=a.main??=a.words.map(mainWord)
 let hit=0,all=0,shared=false
 for(let i=0;i<a.words.length;i++){
  const w=a.words[i],k=wordWeight(w);let best=0
  for(let j=0;j<b.words.length;j++){
   const v=b.words[j],n=near[i][b.numbers[j]]??=alike(w,v)
   if(n>=.7){if(n>best)best=n;if(main[i]&&w[0]===v[0])shared=true}
  }
  hit+=k*best;all+=k
 }
 for(let j=0;j<b.words.length;j++){
  let best=0
  for(let i=0;i<a.words.length;i++){const n=near[i][b.numbers[j]];if(n>=.7&&n>best)best=n}
  const k=wordWeight(b.words[j])*(best?1:1.5)
  hit+=k*best;all+=k
 }
 const words=hit/all*.96,n=a.core.length,m=b.core.length
 if(words<least&&1-Math.abs(n-m)/Math.max(n,m)<least)return 0
 const whole=alike(a.core,b.core)
 return Math.min(shared||whole>=.85?.97:.6,Math.max(whole>=.8?whole:whole*.85,words))
}
// Which letters a name has, one bit for each. Two names that differ in many letters can't be
// alike, and this tells without comparing them. It's what keeps a label without a house quick.
const lettersOf=s=>{let bits=0;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);bits|=1<<(c>96&&c<123?c-97:26+c%5)}return bits}
const bitCount=n=>{let k=0;for(;n;n&=n-1)k++;return k}
const farApart=(a,b)=>{
 const n=a.core.length,m=b.core.length,room=Math.ceil(Math.max(n,m)*.1)
 return Math.abs(n-m)>room+2||bitCount((a.letters??=lettersOf(a.core))^(b.letters??=lettersOf(b.core)))>room*2+2
}
// Everything these make is an extrait, so the word on the bottle says nothing about which one.
const alwaysStrong=/^(nishane|tizianaterenzi|nasomatto|ortoparisi)$/
// A city or "for him" under the name is usually not part of it, yet some names end that way. So
// it is left out only when the label isn't clear with it, and is with it gone.
const labelTail=/\b(paris|london|milano|new york|nyc|italy|italia|france|dubai|(for|pour) (him|her|men|women|homme|femme)|men|man|women|woman|vaporisateur|spray|natural|refillable)\b/gi
// Who the label says it is for. "For men and women" says nothing.
const forWhom=said=>{const him=/\b(him|men|man|homme|uomo)\b/.test(said),her=/\b(her|women|woman|femme|donna)\b/.test(said);return him===her?'':him?'men':'women'}
// Small labels on decants often have only the short name people use.
const decantNames={lndl:'la nuit de l homme',git:'green irish tweed',smw:'silver mountain water',gio:'acqua di gio'}
function fullName(name){
 const plain=simple(name).replace(/\bbr 540\b/,'br540'),[first,...rest]=plain.split(' ')
 const known=[decantNames,nicknames].find(n=>Object.hasOwn(n,first))
 return known&&(first!=='gio'||!rest.length)?[known[first],...rest].join(' '):name
}
const onlyStrength=text=>{let s=' '+simple(text).replace(labelNoise,' ')+' ';for(const [,rx] of strengths)s=s.replace(rx,' ');return !s.trim()}
function matchLabel(label,extra){
 const name=fullName(label.name||'');if(name!==label.name)label={...label,name}
 const first=readLabel(label,extra);if(first.same||!label.name)return first
 // "Dior Sauvage" over "Eau de Toilette": the scent is in the first line, or wasn't read at all.
 // "Chloé" over "Eau de Parfum" is a scent of its own, but only the best known ones are believed.
 if(label.brand&&onlyStrength(label.name)){
  const whole=readLabel({brand:label.brand,name:label.brand+' '+label.name},extra),top=whole.rows[0]
  return whole.same&&(stapleIds.has(top[8])||houseKey(label.brand)!==houseKey(top[1]))?whole:readLabel({brand:label.brand},extra)
 }
 const short=label.name.normalize('NFC').replace(labelNoise,' ').replace(labelTail,' ').replace(/\d+([.,]\d+)? ?(ml|fl\.? ?oz|oz)\b\.?/gi,' ').replace(/\s+/g,' ').trim()
 if(!short||short.length>=label.name.trim().length)return first
 const second=readLabel({...label,name:short},extra,forWhom(simple(label.name)));return second.same||!first.rows.length?second:first
}
function readLabel({brand='',name=''},extra,whom=''){
 const pools=[...labelRows()],houses=new Set(pools.map(h=>h.short??=houseKey(h.plain))),known=new Map(),read=new Map(),parted=(text,house)=>{let t=read.get(text);if(!t)read.set(text,t=labelText(text));return labelParts(t,house)}
 for(const x of extra)pools.push({key:pressed(simple(x.house)),plain:simple(x.house),list:[x]})
 const said=simple(brand+' '+name),asPrinted=pressed(simple(name)),sex=whom||forWhom(said),nameOfRow=x=>x.i===undefined?x.r[0]:nameOf(x.i),key=houseKey(brand),swapped=houseKey(name),inside=' '+said+' '
 const found=[]
 for(const house of pools){
  // The house may be printed in the name, or the two may have been read the wrong way round.
  const straight=houseFit(key,house),crossed=swapped.length<(house.short??=houseKey(house.plain)).length&&swapped!==house.key&&house.short.includes(swapped)?0:houseFit(swapped,house)
  let fit=Math.max(straight,name&&brand?crossed*.98:0)
  if(!fit&&house.plain.length>3&&inside.includes(' '+house.plain+' '))fit=.96
  if(!fit&&key.length>3)continue
  const texts=[name,...(crossed>straight?[brand]:[]),...(fit&&!name?[brand]:[])].filter(Boolean)
  for(const text of texts){
   const label=parted(text,house)
   if(!label.core||!fit&&(label.core.length<4||/^(perfume|parfum|cologne|eau|fragrance|intense|homme|femme|pourhomme|pourfemme|men|women)$/.test(label.core)))continue
   for(const x of house.list){
    const parts=partsOf(x,house);if(!fit&&farApart(label,parts))continue
    const n=nameFit(label,parts,known,fit?.5:.9)
    if(n<(fit?.5:.9))continue
    // The strength read off the bottle picks between siblings. One that isn't printed in
    // the catalog's name is not a mistake, as most names leave it out.
    const strength=label.strength===parts.strength?0:!label.strength?-.03:!parts.strength?-.02:-.09
    const reissue=parts.year!==label.year?parts.year?-.034:-.02:0
    // The very words of a name win a near tie, and "for him" is never the one for her.
    const exact=asPrinted===pressed(simple(nameOfRow(x)))?.006:0,other=sex&&x.gender&&x.gender!=='unisex'&&x.gender!==sex?-.06:0
    const quirk=/\b(limited|edition|collector|flacon|summer|mist|oil|deodorant|gel|lotion)\b/.test(simple(x.r[0]))&&n<1?-.03:0
    found.push({x,n,fit,strength:label.strength,core:label.core,score:n*.8+(fit||.55)*.2+strength+reissue+quirk+exact+other+(easeOf(x))*.004})
   }
  }
 }
 found.sort((a,b)=>b.score-a.score||a.x.name.length-b.x.name.length||Number(b.x.r[2])-Number(a.x.r[2]))
 const seen=new Set(),out=found.filter(f=>f.score>=.56&&!seen.has(f.x.r[8])&&seen.add(f.x.r[8])).slice(0,6),[top,next]=out
 // A twin has the same name, like the women's and men's bottle. Only they can say which.
 // So can a label that says who it's for. A better known one that only adds "Man" may be it too.
 const told=top&&sex===top.x.gender,wrong=top&&sex&&['men','women'].includes(top.x.gender)&&!told
 const people=p=>p.words.filter(w=>!lightWords.test(w)).join(' ')
 const twin=top&&!told&&out.some(f=>f!==top&&f.x.gender&&top.x.gender&&f.x.gender!==top.x.gender&&f.fit===top.fit&&(f.x.name===top.x.name||easeOf(f.x)>easeOf(top.x)&&f.x.label.strength===top.x.label.strength&&people(f.x.label)===people(top.x.label)))
 // One says parfum and the other doesn't, so it may be a version the catalog lacks. The same
 // goes for a number that differs, like Cheirosa 62 and 67.
 const strong=s=>/^(parfum|extrait)$/.test(s)&&!(top.fit>=.94&&alwaysStrong.test(pressed(simple(top.x.house)))),digits=s=>s.replace(/\D/g,''),part=top?.x.label
 const stronger=top&&(strong(top.strength)!==strong(part.strength)||digits(top.core)!==digits(part.core))
 const same=!!top&&top.n>=.9&&top.fit>=.74&&!twin&&!wrong&&!stronger&&(top.n>=.985||!next||next.x.name===top.x.name||top.score-next.score>.04)
 // Only the house could be read, as on a vial that shows its back. Its best known scents are
 // offered, and `house` says that none of them was read.
 if(key&&(!out.length&&(!name||swapped===key)||!name&&houses.has(key))||!brand&&!out.length&&houses.has(swapped)||!brand&&top&&top.x.i!==undefined&&swapped===houseKey(top.x.house)){
  let best=null,most=.74
  for(const house of pools){const fit=houseFit(key||swapped,house);if(house.list.length&&fit>=most&&(!best||fit>most||house.list.length>best.list.length)){best=house;most=fit}}
  if(best)return {same:false,house:true,rows:[...best.list].sort((a,b)=>easeOf(b)-easeOf(a)).slice(0,9).map(x=>x.r)}
 }
 // The house may be the part that was misread. A name that fits on its own is worth offering.
 if(!out.length&&key.length>3&&name)return readLabel({name},extra)
 return {same,rows:out.map(f=>f.x.r)}
}
// Every note any scent lists, so a search can tell at once whether its words are one.
const noteNames=once(()=>{
 const listed=new Uint8Array(words.length),canonical=canonicalWords()
 for(const n of col.notes)listed[n]=1
 return new Set(canonical.filter((n,i)=>listed[i]))
})
// ---------- Search the way people type ----------
// Short names people use for a scent or a house, and plain words that are not in any name.
const nicknames={br540:'baccarat rouge 540',adg:'acqua di gio',adgp:'acqua di gio profumo',cdnim:'club de nuit intense man',cdn:'club de nuit',bdc:'bleu de chanel',tdh:'terre d hermes',swy:'stronger with you',swyi:'stronger with you intensely',lveb:'la vie est belle',ofg:'oud for greatness',jpglm:'jean paul gaultier le male',bulgari:'bvlgari'}
const shortHouses=new Set(['ysl','mfk','jpg','dg','ck','pdm','lv','adp','ch','vr','cdg','tf'])
const strengthWords={edp:'eau de parfum',edt:'eau de toilette',edc:'eau de cologne'}
const fillers=new Set(['edp','edt','edc','perfume','perfumes','fragrance','fragrances','cologne','parfum','eau','toilette','extrait','spray','tester','sample','bottle','by','from','and','for','the','de','ml','oz'])
const piecesOf=text=>text.split(/[^\p{L}\p{M}\p{N}]+/u).map(clean).filter(Boolean)
// Other ways to read the same words, best first. The ones with `sure` come before what was typed.
const houseSpelled=once(()=>{const plain=plainWords(),out=new Map();for(const b of new Set(col.brand))out.set(plain[b],words[b]);return out})
function readings(q){
 const typed=q.trim().replace(/\b([a-z])\s?&\s?([a-z])\b/gi,'$1$2').replace(/\b(?:number|num)\.? (?=\d)/i,'no '),parts=piecesOf(typed),out=[]
 const spell=w=>{
  if(Object.hasOwn(nicknames,w))return nicknames[w]
  if(shortHouses.has(w)&&(parts.length>1||w!=='ch'))return houseSpelled().get(houseNames[w])||w
  return w
 }
 const full=parts.map(spell).join(' ').replace(/^one million\b/,'1 million').replace(/\baqua di gio\b/,'acqua di gio')
 if(full!==parts.join(' '))out.push({q:full,sure:true})
 const long=full.replace(/\bed[ptc]\b/g,w=>strengthWords[w]);if(long!==full)out.push({q:long})
 if(typed!==q.trim())out.push({q:typed})
 const other=piecesOf(full).map(w=>houseNames[w]&&houseSpelled().get(houseNames[w])||w).join(' ');if(other!==full)out.push({q:other})
 const kept=piecesOf(full).filter(w=>!fillers.has(w)).join(' ');if(kept&&kept!==full)out.push({q:kept,bare:true})
 return out
}
// Whether the words really are in a scent, and not by chance, like the "tf" in "The Night,
// Frederic Malle". Each has to start a word. In the notes it has to be one, unless it is still being typed.
function explained(x,terms){
 const starts=[],line=[x.r[0],x.house].flatMap(piecesOf).map((w,i,all)=>{starts.push(i?starts[i-1]+all[i-1].length:0);return w}).join('')
 let side
 return terms.every((t,i)=>{
  for(let at=line.indexOf(t);at>=0;at=line.indexOf(t,at+1))if(starts.includes(at)&&(t.length>3||i===terms.length-1||at+t.length===line.length||starts.includes(at+t.length)))return true
  side??=new Set([...x.notes,...x.r[7],x.perfumer].flatMap(n=>[clean(n),...piecesOf(n)]))
  return side.has(t)||side.has(t+'s')||i===terms.length-1&&t.length>2&&[...side].some(w=>w.startsWith(t))
 })
}
// Every word in a name, a house or a note, and whether a well-known scent has it.
const spelledWords=once(()=>{
 const out=new Map(),put=(w,famous)=>{if(w.length>2&&!/^\d+$/.test(w))out.set(w,out.get(w)||famous)}
 for(const text of new Set([...col.brand].map(b=>words[b])))for(const w of [clean(text),...piecesOf(text)])put(w,wideHouses.has(text)?1:0)
 for(const i of new Set(col.notes))for(const w of piecesOf(words[i]))put(w,1)
 for(let i=0;i<rows.length;i++)for(const w of piecesOf(nameOf(i)))put(w,stapleIds.has(col.ids[i])?2:0)
 return [...out].map(([w,famous])=>w+famous)
},'spelled')
const spellings=once(()=>spelledWords().map(s=>{const w=s.slice(0,-1);return [w,Number(s.at(-1)),lettersOf(w)]}))
// Two spellings that sound the same, like "azarro" and "azzaro".
const soundOf=w=>w.replace(/ph/g,'f').replace(/qu|ck|c(?![eiyh])|q/g,'k').replace(/sch|sh/g,'ch').replace(/z|c(?=[eiy])/g,'s').replace(/y/g,'i').replace(/w/g,'v').replace(/h(?=[^aeiou]|$)/g,'').replace(/(.)\1+/g,'$1').replace(/(?<=..)e$/,'')
// Letters to add, drop, change or swap to get from one word to the other, up to 2. More than that is 3.
function slips(a,b){
 const n=a.length,m=b.length;if(Math.abs(n-m)>2)return 3
 let before=[],last=Array.from({length:m+1},(_,j)=>j)
 for(let i=1;i<=n;i++){
  const row=[i];let least=i
  for(let j=1;j<=m;j++){
   row[j]=Math.min(last[j]+1,row[j-1]+1,last[j-1]+(a[i-1]===b[j-1]?0:1))
   if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])row[j]=Math.min(row[j],before[j-2]+1)
   if(row[j]<least)least=row[j]
  }
  if(least>2)return 3
  before=last;last=row
 }
 return Math.min(3,last[m])
}
const soundKeys=once(()=>{const out=new Map();for(const [w] of spellings()){const k=soundOf(w);out.has(k)?out.get(k).push(w):out.set(k,[w])}return out})
// What a word may have been meant to be: [word, how far off], the nearest first.
function meant(term){
 if(term.length<3||/\d/.test(term))return []
 const most=term.length>6?2:1,bits=lettersOf(term),out=new Map(),sounds=new Set(soundKeys().get(soundOf(term)))
 for(const [w,famous,letters] of spellings()){
  if(w===term||Math.abs(w.length-term.length)>most&&!sounds.has(w))continue
  let far=sounds.has(w)?.8:3
  if(far===3&&bitCount(bits^letters)<=most*2)far=slips(term,w)
  if(far>most)continue
  out.set(w,far+(w[0]===term[0]?0:.4)-famous*.2)
 }
 return [...out].sort((a,b)=>a[1]-b[1]).slice(0,6)
}
// Nothing has the words as they were typed. Finds the scent that is the fewest letters away,
// and gives back its spelling. One word of three or more may be left out, and so may "eu".
function mend(q){
 const terms=[...new Set(piecesOf(q))].slice(0,7),{text,starts}=lines={...titles(),from:rows};if(!terms.length)return ''
 const real=new Set(soundKeys().values().flatMap(x=>x))
 // A real word is right as it is. Letters found by chance, across two words, are less likely.
 const ways=terms.map(t=>[[t,t.length<3||/\d/.test(t)||real.has(t)?0:.9],...terms.length<2&&t.length<4?[]:meant(t)].sort((a,b)=>a[1]-b[1]))
 const sum=new Float32Array(rows.length),mostly=new Uint8Array(rows.length)
 ways.forEach((list,n)=>{
  const tiny=terms.length>1&&terms[n].length<3,none=tiny?1.2:terms.length>2?2.2:99
  const far=new Float32Array(rows.length).fill(none)
  for(const [w,cost] of list)for(let i=0,at=text.indexOf(w);at>=0;at=text.indexOf(w,starts[i+1])){
   while(starts[i+1]<=at)i++
   if(cost<far[i])far[i]=cost
  }
  for(let i=0;i<far.length;i++){if(far[i]===none&&!tiny)mostly[i]++;sum[i]+=far[i]}
 })
 const size=clean(q).length;let best=-1,least=1/0
 for(let i=0;i<sum.length;i++)if(mostly[i]<(terms.length>2?2:1)&&sum[i]<least+.8){
  const title=starts[i+1]-1-starts[i],score=sum[i]-.3*easeOf(rows[i])+(col.rare[i]?.3:0)+.02*Math.min(20,Math.min(Math.abs(title-size),Math.abs(nameOf(i).length-q.length)))
  if(score<least){least=score;best=i}
 }
 if(best<0)return ''
 const title=text.slice(starts[best],starts[best+1]-1)
 return ways.map(list=>list.find(([w])=>title.includes(w))?.[0]).filter(Boolean).join(' ')
}
// The words as typed come first. When no scent really has them, other readings are tried, then
// the nearest spelling. `fixed` says what was looked up instead.
function search(m,extra){
 const q=m.q.trim();if(!q||m.exactNote===m.q)return look(m,extra)
 const plain=look(m,extra),open=m.gender||m.season||m.family||m.exactNote,bare={...m,gender:'',season:'',family:'',exactNote:'',skip:'',start:0}
 const fits=(text,found)=>{const terms=text.split(/\s+/).map(clean).filter(Boolean);return found.some(x=>explained(x,terms))}
 const real=text=>{const r=open||m.start?look({...bare,q:text},extra):look({...m,q:text},extra);return fits(text,r.found)}
 const others=readings(q)
 for(const o of others)if(o.sure&&real(o.q))return look({...m,q:o.q},extra)
 if(plain.note||(open||m.start?real(q):fits(q,plain.found)))return plain
 for(const o of others)if(!o.sure&&real(o.q))return look({...m,q:o.q},extra)
 const fixed=mend(others.find(o=>o.bare)?.q||others.find(o=>o.sure)?.q||q)
 return fixed&&fixed!==clean(q)&&real(fixed)?{...look({...m,q:fixed},extra),fixed}:plain
}
function look(m,extra){
 // A note is a filter of its own, so the words only narrow what has it. Older copies of the app still send the note as the words too.
 if(m.exactNote&&m.q===m.exactNote)m={...m,q:''}
 const typed=canonicalNote(m.q.trim().toLowerCase()),note=!m.exactNote&&(noteNames().has(typed)||extra.some(x=>x.notes.some(n=>canonicalNote(n)===typed)))?typed:''
 const exact=m.exactNote&&canonicalNote(m.exactNote)
 const terms=m.q.split(/\s+/).map(clean).filter(Boolean),key=clean(m.q)
 const buckets=Array.from({length:7},()=>[])
 let count=0
 const add=x=>{
  const {name}=x
  let k=!key||name===key||x.short===key?0:name.startsWith(key)||x.short.startsWith(key)?1:terms.every(t=>x.title.includes(t))?2:3
  // "No 5" means Chanel's, though others use the name too. So a famous scent that starts with
  // the words comes before an unknown one that is called just that, and rare ones come later.
  // "Poison Dior" is Poison, not Hypnotic Poison.
  if(k===2&&(x.title===key||x.plainHouse+name===key||x.plainHouse&&key.length>name.length+2&&key.includes(name)&&x.plainHouse.includes(key.replace(name,''))))k=0
  if(k<2)k=x.rare?3:easeOf(x)===2?k:wideHouses.has(x.house)?k*2:key&&!k?2:3
  else k=k===3?6:x.rare?5:4
  count++;if(buckets[k].length<m.start+30)buckets[k].push(x)
 }
 for(const x of extra){
  if(m.skip===x.id||exact&&!x.notes.some(n=>canonicalNote(n)===exact))continue
  if(m.gender&&x.gender!==m.gender||m.family&&!x.r[7].includes(m.family)||!terms.every(t=>x.key.includes(t)))continue
  if(!m.season||seasonsOf(x).includes(m.season))add(x)
 }
 // The catalog is searched by number: which of its words fit first, then which scents have them.
 const canonical=canonicalWords(),notes=exact&&flagged(i=>canonical[i]===exact),families=m.family&&flagged(i=>words[i]===m.family)
 if(notes!==false&&families!==false){
  const fits=terms.length?having([...new Set(terms)]):null
  for(let i=0;i<rows.length;i++){
   if(fits&&!fits[i])continue
   const x=rows[i]
   if(m.skip===x.id||notes&&!noteFlag(i,notes)||m.gender&&x.gender!==m.gender||families&&!accordFlag(i,families))continue
   if(!m.season||seasonsOf(x).includes(m.season))add(x)
  }
 }
 return {count,note,found:buckets.flat().slice(m.start,m.start+30)}
}
async function queryCatalog(m){
 try{
 await (ready??=init())
 let extra=m.custom.map(r=>entry(r)),out=[]
 if(['daily','drop','similar','taste'].includes(m.mode))return recommendations(m)
 if(m.mode==='find')return findScents(m)
 if(m.mode==='named')return namesIn(m)
 if(m.mode==='labels'&&!m.labels.length)labelRows() // Asked ahead of time, so the houses are ready.
 if(m.mode==='labels')return {seq:m.seq,out:m.labels.map(l=>matchLabel(l,extra))}
 if(m.mode==='trends')return {seq:m.seq,out:risingNotes()}
 if(m.mode==='brands'){
 const counts=new Map(),seen=new Uint32Array(words.length),order=[]
 for(const {r} of extra)if(r[1])counts.set(r[1],(counts.get(r[1])||0)+1)
 for(const b of col.brand)if(!seen[b]++)order.push(b)
 for(const i of order)if(words[i])counts.set(words[i],(counts.get(words[i])||0)+seen[i])
 return ({seq:m.seq,out:[...counts]})
 }
 if(m.mode==='house'){
 const house=words.indexOf(m.house),matches=[...extra.filter(x=>x.house===m.house),...rows.filter(x=>col.brand[x.i]===house)]
 const rank=a=>{
 const scores=new Map()
 for(const v of a)if(v&&v!=='unknown')scores.set(v,(scores.get(v)||0)+1)
 return [...scores].sort((a,b)=>b[1]-a[1]).slice(0,4).map(pair=>pair[0])
 }
 const scents=matches.map(x=>[...x.r.slice(0,3),x.notes.join(", "),"","",x.perfumer,...x.r.slice(7)])
 return ({seq:m.seq,out:scents,notes:rank(matches.flatMap(x=>x.notes)),accords:rank(scents.flatMap(r=>r[7])),noses:rank(matches.flatMap(x=>x.perfumer.split(',').map(v=>v.trim())))})
 }
 if(m.mode==='search'){const {found,...rest}=search(m,extra);return {seq:m.seq,...rest,out:found.map(x=>x.r)}}
 return {seq:m.seq,error:true}
 }catch(e){ready=null;return ({seq:m.seq,error:true})}
}

onmessage=async({data})=>postMessage(await queryCatalog(data))
