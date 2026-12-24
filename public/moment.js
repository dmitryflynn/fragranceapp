// The wear moment: what someone sees after they log today's scent, and the quiet
// "On you now" card that Home shows for the rest of the day.
// It should feel like closing a good journal. No points, no confetti, no streaks.

// Rough hours after spraying at which a scent usually reaches each stage. Skin and
// strength change this, so the screen never gives exact times.
const stageHours=[0,.5,4],stageTimes=['Now','Within the hour','Hours from now']
const wearVerbs=['Opening with','At its heart','Settled into']
const ordinals=['','First','Second','Third','Fourth','Fifth','Sixth','Seventh','Eighth','Ninth','Tenth']
const nth=n=>ordinals[n]||n+(n%100>10&&n%100<14?'th':['th','st','nd','rd'][n%10]||'th')
const listed=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a.at(-1)
const daysApart=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/86400000)
// The two or three notes to name for each stage. Empty stages are left out.
const wearStory=(r,max=3)=>stageNotes(r).map((notes,i)=>({i,notes:notes.slice(0,max)})).filter(x=>x.notes.length)

// One true line about this wear, the most personal first. Every number comes from
// the diary, so nothing here can be invented.
function wearLine(id,day=localDay()){
 const all=state.wears,mine=all.filter(w=>w.id===id&&w.day<=day),n=mine.length
 if(!n)return ''
 if(all.length===1)return 'The first page of your diary.'
 if(n===1)return 'The first time you’ve worn it.'
 const before=mine.filter(w=>w.day<day).sort((a,b)=>b.day.localeCompare(a.day))[0],gap=before?daysApart(day,before.day):0
 if(gap>=60)return 'Back on your skin after '+Math.floor(gap/30)+' months.'
 if(gap>=21)return 'Back on your skin after '+Math.floor(gap/7)+' weeks.'
 if([10,25,50,75,100,150,200,250,300,365].includes(n))return nth(n)+' time wearing it. It’s part of you now.'
 // Said only when it is clearly ahead, never on a tie.
 const now=mine.find(w=>w.day===day),sky={Warm:'on warm days',Cool:'on cool days',Rain:'in the rain'}[now?.weather]
 const leads=list=>{const [a,b]=ranking(list.map(w=>w.id));return a?.[0]===id&&a[1]>=3&&a[1]>(b?.[1]||0)}
 if(sky&&leads(all.filter(w=>w.weather===now.weather)))return 'The one you reach for '+sky+'.'
 const month=mine.filter(w=>w.day.slice(0,7)===day.slice(0,7)).length
 if(leads(all))return n>=5?'Your signature. '+nth(n)+' time wearing it.':'Your most worn scent.'
 if(month>2)return nth(month)+' time this month.'
 if(gap===1)return 'Two days in a row.'
 if(before?.feel===1)return 'You loved it last time.'
 return nth(n)+' time wearing it.'
}

function wearMoment(id){
 const r=map[id]
 if(!r||document.querySelector('dialog[open]'))return
 const d=document.createElement('dialog'),story=wearStory(r)
 d.className='moment';d.setAttribute('aria-label','Wearing '+r[0]);d.tabIndex=-1;d.autofocus=true
 d.innerHTML=`<div class=momentStage>${bottleImage(id,r,true).replace(/\/(128|384)\?/,'/768?')}</div>
 <div class=momentText><small>${esc(r[1])}</small><h2>${esc(r[0])}</h2><p>${esc(wearLine(id))}</p></div>
 ${story.length>1?`<ol class=unfold>${story.map(x=>`<li><small>${stageTimes[x.i]}</small><span>${esc(listed(x.notes))}</span></li>`).join('')}</ol>`:''}
 <div class=momentEnd><button class=pill data-done>Done</button><button class=link data-undo>Undo</button></div>`
 d.querySelector('[data-undo]').onclick=e=>{e.stopPropagation();d.close();logWear(id);if(detail)render()}
 // The whole screen closes it, so it never holds anyone up.
 d.onclick=()=>d.close()
 d.onclose=()=>d.remove()
 document.body.append(d);d.showModal();d.focus({preventScroll:true})
}

// Which stage today's scent is in. Wears logged before this existed have no time.
function wearingNow(now=Date.now()){
 const w=state.wears.find(x=>x.day===localDay()&&map[x.id])
 if(!w)return null
 const hours=Number.isFinite(w.at)?(now-w.at)/3600000:-1
 const story=hours>=0?wearStory(map[w.id]).filter(x=>hours>=stageHours[x.i]).at(-1):null
 return {id:w.id,line:story?wearVerbs[story.i]+' '+listed(story.notes):wearLine(w.id)}
}
let choosingAnother=false
function wearingCard(){
 const w=choosingAnother?null:wearingNow()
 if(!w)return ''
 const r=map[w.id]
 return `<section id=rotation class=wearing><div class=row><small>Today</small><button class=link onclick="choosingAnother=true;rotationIndex=0;updateRotation()">Wear another</button></div>
 <h2>On you now</h2><button class=rotpick onclick="openItem('${w.id}')">${bottleImage(w.id,r)}<span>${scentRef(r)}<p>${esc(w.line)}</p></span></button></section>`
}
