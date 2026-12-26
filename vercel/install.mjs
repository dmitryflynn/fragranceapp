// Phones use KOLONE from the Home Screen only. A browser tab there cannot send
// reminders and can lose its storage, and signing in twice confuses people. So the
// sign-in pages show how to add KOLONE first. Computers are not affected.
//
// This is guidance, not security. Access is still decided by the session.
// public/install.js does the same for someone already signed in. Keep `phone` alike.
export const installHead='<link rel=manifest href=/app.webmanifest><link rel=apple-touch-icon href=/icon.png><meta name=apple-mobile-web-app-title content=KOLONE><meta name=apple-mobile-web-app-capable content=yes>'
export const installStyle='#install,.adding>:not(#install,h1,script){display:none}.adding #install{display:block}#install ol{padding-left:22px}#install li{margin:12px 0}#install svg{width:20px;height:20px;vertical-align:-4px}#code{font-weight:700;letter-spacing:.04em;overflow-wrap:anywhere}'
export const installBody='<section id=install hidden><h2>Add KOLONE to your Home Screen</h2><p>On a phone, KOLONE opens from your Home Screen.</p><ol></ol><button id=add hidden>Install KOLONE</button><div id=keep hidden><p>Copy your code now. You will need it to sign in.</p><p id=code></p><button id=copy>Copy code</button></div></section>'
// The first lines let the app background run behind the clock. See public/index.html.
export const installScript=`(()=>{
if('standalone' in navigator&&CSS.supports('anchor-name','--a')){const m=document.createElement('meta');m.name='apple-mobile-web-app-status-bar-style';m.content='black-translucent';document.head.append(m)}
const ua=navigator.userAgent,apple=/iPhone|iPad|iPod/.test(ua)||/Macintosh/.test(ua)&&navigator.maxTouchPoints>1,phone=apple||/Android/.test(ua)
if(!phone||matchMedia('(display-mode: standalone)').matches||navigator.standalone===true||window.webkit?.messageHandlers?.feedback)return
const $=s=>document.querySelector(s),inApp=apple?!/Safari\\//.test(ua)||/Instagram|FBAN|FBAV|Snapchat|TikTok|musical_ly/.test(ua):/; wv\\)|Instagram|FBAN|FBAV|Snapchat|TikTok|musical_ly/.test(ua)
const steps=[...(inApp?['Open this page in '+(apple?'Safari':'Chrome')+'.']:[]),apple?'Tap Share <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden=true><path d="M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg>. You may need to tap ••• first.':'Open the browser menu ⋮.',apple?'Tap Add to Home Screen, then Add.':'Tap Add to Home screen or Install app.','Open KOLONE from your Home Screen and sign in.']
$('#install ol').innerHTML=steps.map(s=>'<li>'+s+'</li>').join('')
$('#install').hidden=false;document.body.classList.add('adding')
const code=document.querySelector('input[name=code]')?.value
if(code){$('#keep').hidden=false;$('#code').textContent=code;$('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(code);$('#copy').textContent='Copied'}catch{getSelection().selectAllChildren($('#code'))}}}
let ask
addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;$('#add').hidden=false})
$('#add').onclick=()=>ask?.prompt()
})()`
