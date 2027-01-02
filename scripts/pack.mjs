// Puts the app's scripts together in one file and its styles in another, without the comments.
//
// Every opening used to ask the server about 46 files, one by one, before anything could be
// tapped. Now it asks for the page and for who is signed in. The rest is already on the phone,
// because each packed file is named after what is in it and is kept until a release changes it.
//
// public/ stays the source, and public/index.html still lists the files and their order.
import {createHash} from 'node:crypto'
import {transformSync} from 'esbuild'
const once=(text,from,to)=>{
 if(text.split(from).length!==2)throw Error('Expected once while packing: '+from)
 return text.replace(from,()=>to)
}
// Which picture belongs to which brand and note. It is a third of everything and changes on few
// releases, so it has a file of its own that stays on the phone when only the app changes.
const pictures=['brand-marks.js','note-images.js']
export function pack(read){
 const files={}
 // Names at the top level stay, because buttons in the page call them.
 const add=(name,type,text)=>{
  const code=transformSync(text,{loader:type,legalComments:'none',charset:'utf8',...type==='css'?{minifyWhitespace:true}:{minify:true}}).code
  const path=name+'-'+createHash('sha256').update(code).digest('hex').slice(0,16)+'.'+type
  files[path]=code
  return path
 }
 const join=names=>names.map(read).join('\n;\n')
 // The two workers bring their own copies of what they share with the page.
 const search=add('search','js',join(['frequency.js','model.js','stock.js'])+'\n;\n'+once(read('search.js'),"importScripts('frequency.js','model.js','stock.js')",''))
 const cutout=add('cutout','js',read('photos.js')+'\n;\n'+once(read('cutout.js'),"importScripts('photos.js')",''))
 let html=read('index.html')
 const scripts=[...html.matchAll(/<script defer src=([\w-]+\.js)><\/script>/g)].map(m=>m[1]).filter(n=>n!=='client-session.js')
 const styles=[...html.matchAll(/<link rel=stylesheet href=([\w-]+\.css)>/g)].map(m=>m[1])
 if(scripts.at(-1)!=='app.js'||styles.length<2)throw Error('The page lists its files in a new way')
 if(pictures.some(n=>!scripts.includes(n)))throw Error('The picture lists moved')
 let code=join(scripts.filter(n=>!pictures.includes(n)))
 code=once(code,"new Worker('search.js')","new Worker('/"+search+"')")
 code=once(code,"new Worker('/cutout.js')","new Worker('/"+cutout+"')")
 const app=add('app','js',code),lists=add('pictures','js',join(pictures)),style=add('app','css',styles.map(read).join('\n'))
 for(const n of scripts)html=once(html,`<script defer src=${n}></script>`,n==='app.js'?`<script defer src=/${lists}></script><script defer src=/${app}></script>`:'')
 for(const [i,n] of styles.entries())html=once(html,`<link rel=stylesheet href=${n}>`,i?'':`<link rel=stylesheet href=/${style}>`)
 // The offline copy holds the packed files in place of the ones inside them.
 const inside=new Set([...scripts,...styles,'search.js','cutout.js'].map(n=>'/'+n))
 const sw=read('sw.js').replace(/const shell=(\[.*\])/,(all,list)=>'const shell='+JSON.stringify([...Object.keys(files).map(n=>'/'+n),...JSON.parse(list.replaceAll("'",'"')).filter(n=>!inside.has(n))]))
 if(!sw.includes(app))throw Error('The offline list was not found')
 return {html,sw,files}
}
