// Shown wherever house names, logos or bottles appear.
const brandTerms=`<p>KOLONE is an independent fragrance journal. It is not affiliated with, sponsored by or endorsed by any brand, perfumer or store shown here. KOLONE does not sell fragrances or vet sellers.</p>
 <p>Brand names, fragrance names, logos and bottle designs belong to their respective owners. Logos are loaded from Brandfetch. They appear only to identify the fragrances people collect and discuss.</p>
 <p>Notes, accords, ratings and matches come from third party data and KOLONE estimates. They are not statements by the brands and may be incomplete or wrong. Check the label for ingredients and allergens.</p>`
const brandNotice=()=>`<footer class=brandNotice><details><summary>Not affiliated with the brands shown. Trademarks belong to their owners.</summary>${brandTerms}</details></footer>`
// Brandfetch sends the logos straight to the phone, and only when asked with this public id.
// Without an id every brand shows its name. Their rules: no copies, no passing through our server,
// and the request must say which site it came from.
const brandfetchId=''
// Shape of each logo seen on this phone, width over height. 0 means there is none to show.
const shapes=new Map()
function markSource(name){
 return brandfetchId&&Object.hasOwn(brandSites,name)&&shapes.get(name)!==0?'https://cdn.brandfetch.io/domain/'+brandSites[name]+'/w/480/h/160/theme/dark/fallback/404/logo?c='+brandfetchId:''
}
// Square logos turn into specks on one line of text, so the name stands beside them.
const tallMark=name=>!(shapes.get(name)>=1.7)
function fitMark(img){
 const name=img.dataset.mark,shape=img.naturalWidth/img.naturalHeight||0
 shapes.set(name,shape)
 if(!shape)return img.onerror()
 const label=img.nextElementSibling,box=img.closest('.cardMark,.brandRef.compact')
 if(!label)return
 // A wide logo already says the name, so the name beside it can go.
 if(box&&!tallMark(name)){box.classList.remove('withName');label.hidden=true;img.alt=tidyName(name)}
 if(label.matches('.markText')&&tallMark(name))label.hidden=false
}
if(typeof document!=='undefined'){
 document.addEventListener('load',e=>{if(e.target.dataset?.mark)fitMark(e.target)},true)
 // Offline is not the same as having no logo, so that is tried again next time.
 document.addEventListener('error',e=>{if(e.target.dataset?.mark&&navigator.onLine)shapes.set(e.target.dataset.mark,0)},true)
}
// Two letters at most, skipping words that many houses share.
function initials(name){
 const words=name.split(/[\s&+.\-/]+/).filter(w=>/[\p{L}\p{N}]/u.test(w))
 const own=words.filter(w=>!/^(the|de|di|du|la|le|les|by|and|et|parfums?|perfumes?|fragrances?|profumi)$/i.test(w))
 return (own.length?own:words).slice(0,2).map(w=>[...w][0].toUpperCase()).join('')||name.slice(0,1)
}
function wordmark(name,mini=false){
 const file=markSource(name)
 const letters=mini?'<b class=initial '+(file?'hidden ':'')+'aria-hidden=true>'+esc(initials(name))+'</b>':''
 if(!file)return mini?letters:esc(tidyName(name))
 const beside=shapes.has(name)&&tallMark(name)
 return `<img class="houseMark" data-mark="${esc(name)}" src="${esc(file)}" alt="${mini?'':esc(tidyName(name))}" loading="${mini?'lazy':'eager'}" onerror="this.hidden=true;if(this.nextElementSibling)this.nextElementSibling.hidden=false">${mini?letters:'<span class=markText '+(beside?'':'hidden')+'>'+esc(tidyName(name))+'</span>'}`
}
function normalizeCollection(user){
 // Houses that were listed under two spellings, so following one still works.
 const renamed={'Matiere Premiere':'Matière Première',MiimMiic:'MIIM.MIIC',Str8:'STR8','Christopher DiCas':'Christopher Dicas'}
 if(user.houses)user.houses=[...new Set(user.houses.map(h=>renamed[h]||h))]
 for(const key of ['lovedNotes','avoidedNotes'])if(user[key])user[key]=[...new Set(user[key].map(canonicalNote))]
 if(user.lovedNotes)user.lovedNotes=user.lovedNotes.filter(n=>!user.avoidedNotes?.includes(n))
 const owned=new Set(user.Shelf)
 user.Shelf=[...owned]
 for(const k of ['Wishlist','Samples'])user[k]=[...new Set(user[k])].filter(id=>!owned.has(id))
}
function setCollection(user,k,id){
 if(k!=='Shelf'&&user.Shelf.includes(id))return false
 const a=user[k],index=a.indexOf(id)
 if(index!==-1)a.splice(index,1)
 else a.unshift(id)
 normalizeCollection(user)
 return true
}

// These are local type pairings for product titles.
const titleGroups={
 classic:['Creed','Dior','Guerlain','Maison Francis Kurkdjian','Giorgio Armani','Jo Malone London','Bvlgari','Parfums De Marly','Penhaligon S','Frederic Malle','By Kilian','Tommy Bahama','Chloe','Roja Dove','Acqua Di Parma','Clive Christian','Cartier','Hermes','Lalique','Amouage','Xerjoff','Serge Lutens','Diptyque'],
 bold:['Tom Ford','Hugo Boss','Diesel','Burberry','Narciso Rodriguez','Paco Rabanne','Moschino','Calvin Klein','Givenchy','Kenzo'],
 spaced:['Chanel','Byredo','Celine','Louis Vuitton','Prada','Gucci','Yves Saint Laurent','Marc Jacobs','Versace','Azzaro','Loewe','Zara','Nishane'],
 label:['Le Labo','Maison Martin Margiela','Escentric Molecules','Comme Des Garcons']
}
const titleStyle=new Map(Object.entries(titleGroups).flatMap(([style,names])=>names.map(name=>[name,style])))
function brandRef(name,mode='compact',meta=''){
 const file=markSource(name)
 const showName=!file||mode==='inline'||(mode!=='display'&&tallMark(name))
 const logo=file?`<img class=refLogo data-mark="${esc(name)}" alt="${showName?'':esc(tidyName(name))}" src="${esc(file)}" decoding="async" loading="${mode==='display'?'eager':'lazy'}" onerror="this.hidden=true;this.nextElementSibling.hidden=false">`:''
 return `<span class="brandRef ${mode}">${logo}<span class=refText ${showName?'':'hidden'}>${esc(tidyName(name))}</span>${meta?`<small>${esc(meta)}</small>`:''}</span>`
}
function scentTitle(name,brand,tag='h3'){
 return `<${tag} class="fragrance-name" data-type="${titleStyle.get(brand)||'modern'}">${esc(tidyName(name))}</${tag}>`
}
function scentRef(r,meta='',tag='h3'){
 return brandRef(r[1],tag==='h1'?'display':'compact',meta)+scentTitle(r[0],r[1],tag)
}
function inlineScent(r){
 return `<span class=inlineScent>${brandRef(r[1],'compact')}${scentTitle(r[0],r[1],'span')}</span>`
}
// A fixed slot keeps the brand artwork out of the title's line box.
function cardMark(name){
 const file=markSource(name),label=esc(tidyName(name))
 // Square artwork is too small to read here by itself, so the name stands beside it.
 const beside=!!file&&tallMark(name)
 const image=file?`<img data-mark="${esc(name)}" src="${esc(file)}" alt="${beside?'':label}" loading="lazy" decoding="async" onerror="this.hidden=true;this.nextElementSibling.hidden=false">`:''
 return `<span class="cardMark${beside?' withName':''}">${image}<span class=markFallback ${file&&!beside?'hidden':''}>${label}</span></span>`
}
