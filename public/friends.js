// Friends: see what they wear today and compare taste. The rules live on the
// server in worker/friends.js. This file only shows what it is given, and treats
// every name in it as untrusted text.
let friendList=null,friendsJoined=false,friendsAt=0
const callFriends=async body=>{
 const r=await fetch('/api/friends',{...(body?{method:'POST',body:JSON.stringify(body)}:{}),headers:apiHeaders,cache:'no-store',signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Object.assign(Error('Friends '+r.status),{status:r.status})
 return r.json()
}
// The whole of what friends can see. Add a field here only after reading HABITS.md.
function myCard(){
 const w=state.wears.find(x=>x.day===localDay())
 return {name:state.name||'A friend',wear:w?{day:w.day,id:w.id,name:w.name,brand:w.brand}:null,
  taste:[...tasteWeights()].sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,40).map(([k,v])=>[k,Math.round(v*100)/100])}
}
// Keep the shared card current, only for people who joined, only when it changed.
async function shareCard(){
 if(local.get('friends')!=='on')return
 const card=myCard(),stamp=JSON.stringify(card)
 if(stamp===local.get('friendCard'))return
 await callFriends({action:'share',card});local.put('friendCard',stamp)
}
async function loadFriends(fresh){
 if(!fresh&&(local.get('friends')!=='on'||Date.now()-friendsAt<600000))return
 try{
  const d=await callFriends()
  friendList=d.friends;friendsJoined=d.joined;friendsAt=Date.now()
  local.put('friends',d.joined?'on':'off')
  const strip=$('#friendsStrip');if(strip)strip.outerHTML=friendsStrip()
 }catch(e){if(!fresh)throw e;friendList??=[]
  const host=$('#friendRows');if(host)host.innerHTML='<p>Could not load friends.</p><button class=chip onclick="loadFriends(true)">Try again</button>';return}
 const host=$('#friendRows');if(host)host.innerHTML=friendRows()
}
// The id goes inside an onclick, where escaping HTML is not enough. The server only
// stores digits. Checking again here means one mistake there is not a hole.
const wearingToday=f=>f.wear?.day===localDay()&&/^\d{1,14}$/.test(f.wear.id)
function friendsStrip(){
 const out=(friendList||[]).filter(wearingToday)
 if(!out.length)return '<div id=friendsStrip hidden></div>'
 return `<section class="signal friendsStrip" id=friendsStrip><small>Friends today</small>${out.slice(0,4).map(f=>`<button onclick="openItem('${esc(f.wear.id)}')"><strong>${esc(f.name)}</strong><span>${esc(f.wear.name)}</span>${icon('right',16)}</button>`).join('')}</section>`
}
const friendsLink=()=>`<button class=gapLink onclick="go('Friends')"><span>Friends</span>${icon('right',18)}</button>`
function friendsPage(){
 return `<div class="panel friendsPage"><h1 tabindex=-1>Friends</h1><p>Friends see your name, what you wear today and which notes you like. Nothing else.</p>
 <button class="pill wide" onclick="inviteFriend(this)">Add a friend</button>
 <div id=friendRows>${friendList?friendRows():'<div class=skeleton role=status aria-label="Loading friends"></div>'}</div>
 <form class=friendCode onsubmit="event.preventDefault();confirmFriend(this.code.value)"><label>Got a friend code?<input name=code autocomplete=off autocapitalize=characters maxlength=24 required placeholder="ABCD-1234-EFGH-5678"></label><button class=chip>Add</button></form></div>`
}
function friendRows(){
 const rows=friendList.map((f,i)=>`<div class=friendRow><button onclick="compareFriend(${i})"><span class=friendMark aria-hidden=true>${esc(f.name.slice(0,1).toUpperCase())}</span><span><strong>${esc(f.name)}</strong><small>${wearingToday(f)?'Wearing '+esc(f.wear.name):'Nothing logged today'}</small></span><b>${tasteMatch(f)??'–'}${tasteMatch(f)==null?'':'%'}</b></button></div>`).join('')
 return (rows||'<p>No friends yet. Send someone your link to start.</p>')+(friendsJoined?'<button class=link onclick="leaveAllFriends()">Stop sharing and remove all friends</button>':'')
}
// Share the direction of two tastes, from 0 to 100. Fifty means no overlap.
function tasteMatch(f){
 const mine=tasteWeights(),theirs=new Map(f.taste)
 let dot=0,a=0,b=0
 for(const v of mine.values())a+=v*v
 for(const [k,v] of theirs){b+=v*v;dot+=v*(mine.get(k)||0)}
 return a&&b?Math.max(0,Math.min(100,Math.round(50+50*dot/Math.sqrt(a*b)))):null
}
function compareFriend(i){
 const f=friendList[i];if(!f)return
 const mine=tasteWeights(),match=tasteMatch(f)
 const words=test=>[...new Set(f.taste.filter(([k,v])=>test(v,mine.get(k)||0)).map(([k])=>k.slice(1)))].slice(0,5).map(esc).join(', ')
 const both=words((t,m)=>t>.15&&m>.15),split=words((t,m)=>t*m<0&&Math.min(Math.abs(t),Math.abs(m))>.12),skip=words((t,m)=>t<-.15&&m<-.15)
 const d=sheet('You and '+f.name,`${match==null?'<p>Rate a few more scents to compare taste.</p>':`<p class=matchScore><strong>${match}%</strong> taste match</p>`}
 ${both?`<h3>You both like</h3><p>${both}</p>`:''}${skip?`<h3>You both skip</h3><p>${skip}</p>`:''}${split?`<h3>You disagree on</h3><p>${split}</p>`:''}
 ${wearingToday(f)?`<button class="chip wide" data-open>See ${esc(f.wear.name)}</button>`:''}<button class=link data-remove>Remove ${esc(f.name)}</button>`,'page')
 const open=d.querySelector('[data-open]');if(open)open.onclick=()=>{d.close();openItem(f.wear.id)}
 d.querySelector('[data-remove]').onclick=async e=>{
  if(e.target.dataset.sure!=='yes'){e.target.dataset.sure='yes';e.target.textContent='Tap again to remove';return}
  try{await callFriends({action:'remove',id:f.id});d.close();message('Removed');loadFriends(true)}catch{message('Could not remove. Try again.')}
 }
}
async function inviteFriend(button){
 if(!state.name)return message('Add your name in Edit profile first')
 button.disabled=true
 try{
  const {code}=await callFriends({action:'link',card:myCard()})
  local.put('friends','on');friendsJoined=true
  const url=location.origin+'/#friend='+code
  const d=sheet('Add a friend',`<p>Works once, for 7 days. Your friend needs a KOLONE account.</p><input readonly aria-label="Friend link" value="${esc(url)}"><p class=friendCodeText>${esc(code)}</p><button class="pill wide">Share link</button>`)
  d.querySelector('.pill').onclick=()=>shareOut({title:'KOLONE',text:'Add me on KOLONE',url},d.querySelector('.pill'))
 }catch{message('Could not make a link. Try again.')}
 button.disabled=false
}
// Ask first. Accepting shares your card with them too.
async function confirmFriend(code){
 let name
 try{({name}=await callFriends({action:'peek',code}))}
 catch(e){return message(e.status===409?'That is your own code':e.status===404?'That code expired or was already used':'Could not check that code')}
 const d=sheet('Add '+name+'?',`<p>You will see each other’s name, today’s scent and favorite notes.</p><button class="pill wide">Add friend</button>`)
 d.querySelector('.pill').onclick=async e=>{
  e.target.disabled=true
  try{await callFriends({action:'accept',code,card:myCard()});local.put('friends','on');d.close();message('You and '+name+' are connected');friendList=null;go('Friends')}
  catch(x){e.target.disabled=false;message(x.status===404?'That code was just used':x.status===409?'One of you has reached 50 friends':'Could not add. Try again.')}
 }
}
async function leaveAllFriends(){
 const d=sheet('Stop sharing?','<p>This removes every friend and deletes what you shared. You can start again later.</p><button class="pill wide">Remove all</button>')
 d.querySelector('.pill').onclick=async()=>{
  try{await callFriends({action:'leave'});local.put('friends','off');local.put('friendCard','');friendList=[];friendsJoined=false;d.close();go('Friends')}catch{message('Could not remove. Try again.')}
 }
}
// The phone's share menu, or the clipboard where there is none.
async function shareOut(data,button){
 try{
  if(navigator.share)await navigator.share(data)
  else{await navigator.clipboard.writeText(data.url||data.text);button.textContent='Copied'}
 }catch(e){if(e.name!=='AbortError')message('Could not share from this browser')}
}
