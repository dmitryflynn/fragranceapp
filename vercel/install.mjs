// Phones use KOLONE from the Home Screen only. A browser tab there cannot send
// reminders and can lose its storage, and signing in twice confuses people. So the
// sign-in pages show how to add KOLONE first. Computers are not affected.
//
// This is guidance, not security. Access is still decided by the session.
// public/install.js does the same for someone already signed in. Keep `phone` alike.
export const installHead='<link rel=manifest href=/app.webmanifest><link rel=apple-touch-icon href=/icon.png><meta name=apple-mobile-web-app-title content=KOLONE><meta name=apple-mobile-web-app-capable content=yes><meta name=apple-mobile-web-app-status-bar-style content=black-translucent>'
export const wordmark='<svg aria-hidden=true width="156" viewBox="0 0 344 62" fill="none" stroke="currentColor" stroke-width="8"><path d="M5 17V60M6 44L43 18M21 34L45 58M79 21C50 21 50 56 79 56S108 21 79 21ZM119 17V56H156M233 60V21H236L270 56H273V17M339 21H295V56H339M295 38H335"/><rect x="173" y="21" width="39" height="35" rx="11"/><path fill="currentColor" stroke="none" d="M180 0H205L201 10H184Z"/></svg>'
// The first thing anyone sees is the water from the website, by day or at dusk.
const look=`@font-face{font-family:DM;src:url(/dm.woff2) format('woff2');font-weight:100 1000;font-display:swap}
:root{--ink:#11181f;--card:#fffffff2;--field:#f0f4f8;--quiet:#4d5f6e}
html{background:#5b7088;min-height:100%}html:before{content:'';position:fixed;inset:0;z-index:-1;background:url(/sea-day.webp) 50% 100%/cover}
body{display:flex;flex-direction:column;box-sizing:border-box;min-height:100vh;min-height:100dvh;max-width:430px;margin:0 auto;padding:calc(env(safe-area-inset-top) + 34px) 20px calc(env(safe-area-inset-bottom) + 22px);font-family:DM,-apple-system,system-ui,sans-serif;letter-spacing:-.015em;color:var(--ink)}
h1{margin:0 0 auto;text-align:center;line-height:0}h1 svg{width:156px;height:auto}
h2{margin:9vh 0 10px;font-size:clamp(38px,11.5vw,48px);line-height:1.02;font-weight:570;letter-spacing:-.05em;text-wrap:balance}
p{margin:0;font-size:17px;max-width:32ch}h2+p{margin-bottom:26px}
body>form,#install ol,#keep{margin:0;padding:20px;border-radius:30px;background:var(--card);box-shadow:0 24px 60px -24px #0b1a2b66}
label{display:block;font-size:15px;color:var(--quiet)}input{height:54px;margin:8px 0 12px;padding:0 18px;border:0;border-radius:18px;background:var(--field);font-size:17px}
button{min-height:54px;margin:0;font-size:17px;font-weight:570}
input:focus-visible,button:focus-visible,a:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
[role=alert]{margin:0 0 14px;padding:13px 18px;border-radius:18px;background:var(--card);max-width:none}
form+p{margin:18px auto 0;max-width:none;color:#fff;font-size:16px}
@media(prefers-color-scheme:dark){:root{--ink:#f3f7fa;--card:#141a21eb;--field:#242d37;--quiet:#a9b6c2}html{background:#1a1622}html:before{background-image:linear-gradient(#0b0f1a8c,#0b0f1a59),url(/sea-dusk.webp)}}`
export const installStyle=look+'#install,.adding>:not(#install,h1,script){display:none}.adding #install{display:block}#install ol{padding-left:42px}#install #add,#keep{margin-top:12px}#keep button{margin-top:12px}#install li{margin:12px 0}#install svg{width:20px;height:20px;vertical-align:-4px}#code{font-weight:700;letter-spacing:.04em;overflow-wrap:anywhere}'
export const installBody='<section id=install hidden><h2>Add KOLONE to your Home Screen</h2><p>On a phone, KOLONE opens from your Home Screen.</p><ol></ol><button id=add hidden>Install KOLONE</button><div id=keep hidden><p>Copy your code now. You will need it to sign in.</p><p id=code></p><button id=copy>Copy code</button></div></section>'
// The first line keeps the plain strip behind the clock before iOS 26. See public/index.html.
export const installScript=`(()=>{
if('standalone' in navigator&&!CSS.supports('anchor-name','--a'))document.querySelector('meta[name$=status-bar-style]')?.remove()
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
