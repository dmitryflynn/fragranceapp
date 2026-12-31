// Data controls rendered by the server, so the app itself needs no changes.
const htmlText=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const pageHeaders={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}
function serverPage(title,body,status=200){
 return new Response('<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>'+title+' · KOLONE</title><style>:root{color-scheme:light dark}body{font:16px/1.5 -apple-system,system-ui,sans-serif;max-width:560px;margin:auto;padding:32px 20px}h1{font-size:26px}h2{font-size:19px;margin-top:36px}li{margin:12px 0}input{font:inherit;padding:12px;width:100%;box-sizing:border-box;margin:8px 0}button{font:inherit;padding:10px 16px;cursor:pointer}img{height:60px;vertical-align:middle;margin-right:12px}form.inline{display:inline}</style><h1>'+title+'</h1>'+body+'</html>',{status,headers:pageHeaders})
}
function download(name,value){
 return new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json','Content-Disposition':'attachment; filename="'+name+'"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
}
// Everything someone saved online: their collection, backups, photos, reminders and friends.
async function eraseOnline(env,who){
 const keys=vaultKeys(who)
 // Mark first, so a syncing device cannot write between the steps.
 await env.BUCKET.put(keys.current,JSON.stringify({schema:'kolone-deleted',deleted:Date.now()}))
 await env.BUCKET.delete([keys.history])
 await removeAllPhotos(env,who)
 await forgetPerson(env.BUCKET,who)
}
async function accountPage(req,env){
 const who=account(req,env),bucket=env.BUCKET
 if(!who)return fail(401)
 if(!bucket)return fail(503)
 const keys=vaultKeys(who),url=new URL(req.url)
 const scope=await scopeFor(req,env)
 const field='<input type=hidden name=account value="'+scope+'">'
 if(req.method==='POST'){
  if(!sameOrigin(req))return fail(403)
  if(limited('account:'+who,20))return slowDown()
  const raw=await bounded(req.body,4000)
  if(!raw)return fail(413)
  const form=new URLSearchParams(new TextDecoder().decode(raw)),action=form.get('action')
  if((env.REQUIRE_SCOPE||form.has('account'))&&form.get('account')!==scope)return fail(403)
  if(action==='photo'){
   if(!/^\d{1,14}$/.test(form.get('id')||''))return fail(400)
   await removePhoto(env,who,form.get('id'))
  }else if(action==='resume'){
   const old=await bucket.get(keys.current)
   if((await parsed(old))?.schema==='kolone-deleted')await bucket.delete([keys.current])
  }else if(action==='delete'){
   if(form.get('confirm')!=='DELETE')return serverPage('Nothing was deleted','<p>Type DELETE in capitals to confirm.</p><p><a href=/account>Back</a></p>',400)
   await eraseOnline(env,who)
  }else return fail(400)
  return new Response(null,{status:303,headers:{Location:'/account','Cache-Control':'no-store'}})
 }
 if(req.method!=='GET')return fail(405)
 const stored=await parsed(await bucket.get(keys.current))
 const signOut=trustGateway?'':'<h2>Session</h2><form method=post action=/logout><button>Sign out on this device</button></form><p>Lost a device, or signed in on one that is not yours?</p><form method=post action=/logout><input type=hidden name=scope value=all><button>Sign out everywhere</button></form><p>Signing out does not remove the collection saved in that browser.</p>'
 if(stored?.schema==='kolone-deleted')return serverPage('Your data','<p>Your online collection, backups and photos were deleted. Online backup is off. Data saved on your devices was not touched.</p><form method=post>'+field+'<input type=hidden name=action value=resume><button>Turn online backup on again</button></form>'+signOut+'<p><a href=/>Back to KOLONE</a></p>')
 const {entries}=await readHistory(bucket,who)
 const current=stored?.schema==='kolone-v2'?stored.current:stored
 const get=url.searchParams.get('download')
 if(get){
  const record=get==='current'?current:entries.find(x=>String(x.saved)===get)?.record
  return record?download('KOLONE-'+(get==='current'?'current':new Date(Number(get)).toISOString().slice(0,16).replace(/[T:]/g,'-'))+'.json',{version:1,collection:record}):fail()
 }
 const {photos}=await photoIndex(env,who,true)
 return serverPage('Your data',
  '<p>To restore a backup, download it here and use Import in the app settings.</p><h2>Backups</h2>'+
  (current?'<ul><li><a href="/account?download=current">Current collection</a> · '+collectionSize(current)+' entries</li>'+entries.map(x=>'<li><a href="/account?download='+x.saved+'">'+htmlText(new Date(x.saved).toISOString().slice(0,16).replace('T',' '))+' UTC</a> · '+collectionSize(x.record)+' entries</li>').join('')+'</ul>':'<p>Nothing is backed up yet. Turn on backup in the app settings.</p>')+
  '<h2>Photos</h2>'+(Object.keys(photos).length?'<ul>'+Object.keys(photos).map(id=>'<li><img loading=lazy alt="" src="/bottle/'+id+'/128"><form method=post class=inline>'+field+'<input type=hidden name=action value=photo><input type=hidden name=id value='+id+'><button>Remove photo</button></form></li>').join('')+'</ul>':'<p>No uploaded photos.</p>')+
  signOut+'<h2>Delete online data</h2><p>This removes your online collection, every backup and your photos. It also turns off reminders and removes you from your friends’ lists. It cannot be undone. Copies on your devices stay.</p><form method=post>'+field+'<input type=hidden name=action value=delete><label>Type DELETE to confirm<input name=confirm autocomplete=off></label><button>Delete everything online</button></form><p><a href=/>Back to KOLONE</a></p>')
}
