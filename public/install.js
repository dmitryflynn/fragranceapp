// On a phone, KOLONE runs from the Home Screen only. Someone who still has it open
// in a browser tab sees how to add it instead of the app. Computers are not affected.
// vercel/install.mjs does the same on the sign-in pages. Keep `applePhone` alike.
//
// The app keeps running underneath, so anything saved only in this browser still
// reaches the account. That way the Home Screen copy opens with the same shelf.
const inBrowserTab=()=>(applePhone()||/Android/.test(navigator.userAgent))&&!homeScreen()&&!globalThis.webkit?.messageHandlers?.feedback
let installAsk=null
addEventListener('beforeinstallprompt',e=>{
 if(!inBrowserTab())return
 e.preventDefault();installAsk=e
 const b=document.querySelector('#installNow');if(b)b.hidden=false
})
const shareGlyph='<svg width=20 height=20 viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-label="Share icon"><path d="M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg>'
function installSteps(){
 return applePhone()?[`Tap Share ${shareGlyph}. You may need to tap ••• first.`,'Tap Add to Home Screen, then Add.','Open KOLONE from your Home Screen and sign in.']:['Open the browser menu ⋮.','Tap Add to Home screen or Install app.','Open KOLONE from your Home Screen.']
}
// A friend link opens in the browser, so its code has to be carried over by hand.
const friendInLink=(href=location.href)=>/#friend=([0-9A-Za-z-]{16,24})$/.exec(href)?.[1]||''
function installPage(){
 const friend=friendInLink(),unsaved=!!lastLocal&&!backupOn()
 return `<div><h1>Add KOLONE to your Home Screen</h1><p>On a phone, KOLONE opens from your Home Screen.</p>
 <ol>${installSteps().map(s=>`<li>${s}</li>`).join('')}</ol>
 <button class="pill wide" id=installNow ${installAsk?'':'hidden'} onclick="installAsk?.prompt()">Install KOLONE</button>
 ${unsaved?'<section class=signal><p>Your shelf is only saved in this browser. Save it to your account first, so it is there when you open the app.</p><button class="chip wide" onclick="saveForInstall()">Save my shelf</button></section>':''}
 ${friend?`<section class=signal><p>To add your friend, open Friends in the app and enter this code.</p><p class=friendCodeText>${esc(friend)}</p><button class="chip wide" onclick="copyFriend(this)">Copy code</button></section>`:''}</div>`
}
function saveForInstall(){
 if(!local.put('cloud','on'))return message('Device storage unavailable')
 syncEpoch++;syncVault();requireInstall()
}
async function copyFriend(button){
 try{await navigator.clipboard.writeText(friendInLink());button.textContent='Copied'}catch{getSelection().selectAllChildren(document.querySelector('.friendCodeText'))}
}
// Returns true when the app should stay closed on this screen.
function requireInstall(){
 if(!inBrowserTab())return false
 let gate=document.querySelector('#installGate')
 if(!gate){
  gate=document.createElement('section');gate.id='installGate';gate.setAttribute('aria-label','Add to Home Screen')
  document.body.append(gate)
 }
 gate.innerHTML=installPage()
 for(const el of document.body.children)if(el!==gate&&!['SCRIPT','STYLE','LINK','DIALOG'].includes(el.tagName))el.inert=true
 document.documentElement.classList.add('installing')
 return true
}
