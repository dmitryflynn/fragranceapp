// Color only ever means something here. Each family has one muted, natural shade, used
// for its bar and nowhere else.
const accordShades=[[/citrus|yellow/,'#d3a63a'],[/fruit|cherry|tropical|coconut|lactonic/,'#cf6f5b'],[/rose|floral|tuberose|violet|iris/,'#c285a0'],[/powder|musk|soap|aldehyd/,'#a99cba'],[/amber|honey|balsam|rum|whiskey|wine|alcohol/,'#c07f35'],[/vanilla|sweet|caramel|chocolate|cacao|coffee|almond|nut/,'#c49a63'],[/fresh spicy|aromatic|herbal|lavender/,'#7f9a72'],[/warm spicy|cinnamon|spicy/,'#b0573d'],[/green|moss|patchouli|earth|conifer/,'#5f8562'],[/aqua|marine|ozon|fresh|salty|mineral/,'#5a9dbd'],[/wood|oud/,'#8d6b4b'],[/leather|tobacco|animal/,'#74503d'],[/smok|metal|camphor/,'#77838c']]
const accordShade=name=>accordShades.find(([rx])=>rx.test(name.toLowerCase()))?.[1]||'#6f8496'
function accordChart(r){
 const rows=r[7]
 if(!rows.length)return ''
 const bars=rows.map((name,i)=>{
 const art=familyArt(name)
 return `<button class=accordLine style="--length:${100-62*i/Math.max(1,rows.length-1)}%;--shade:${accordShade(name)}" data-note="${esc(name)}" onclick="followNote(this.dataset.note,true)">${art}<span>${esc(name)}</span><i class=track><i></i></i>${icon('right',15)}</button>`
 }).join('')
 return `<section class=accordChart><div class=detailHeading><h2>Main accords</h2></div>${bars}</section>`
}
const seasonPaths=[
 'M12 22v-9M12 18Q3 18 3 9q9 0 9 9Zm0-5Q12 3 21 3q0 10-9 10Z',
 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
 'M3 21 16 8M6 18C1 6 13 7 20 3c1 10-3 19-14 15ZM10 14h5m-3-2V8',
 'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 10l4-1-1-4m12 14-1-4 4-1M3 14l4 1-1 4M18 5l-1 4 4 1'
]
const seasonIcon=s=>`<svg width=25 height=25 viewBox="0 0 24 24" stroke=currentColor fill=none stroke-width=1.5 stroke-linejoin=round stroke-linecap=round aria-hidden=true><path d="${seasonPaths[seasons.indexOf(s)]}"/></svg>`
// The year as one line that rises where the scent fits. Each season has its own light.
const seasonShades=['#86ab7c','#dfb356','#c97a4a','#7fa9cf']
function seasonCurve(values,peaks){
 const y=v=>74-58*v,at=values.map((v,i)=>[40+80*i,y(v)])
 // The year goes round, so winter leads into spring at both ends, just past the card's edge.
 const points=[[-40,at[3][1]],...at,[360,at[0][1]]]
 const path=points.slice(1).reduce((d,[x,v],i)=>{const [px,pv]=points[i],half=(x-px)/2;return d+`C${px+half} ${pv.toFixed(1)} ${x-half} ${v.toFixed(1)} ${x} ${v.toFixed(1)}`},`M-40 ${at[3][1].toFixed(1)}`)
 const stops=seasonShades.map((c,i)=>`<stop offset="${.125+.25*i}" stop-color="${c}"/>`).join('')
 return `<svg class=seasonCurve viewBox="0 0 320 84" aria-hidden=true><defs><linearGradient id=yearLight gradientUnits=userSpaceOnUse x1=0 x2=320>${stops}</linearGradient><linearGradient id=yearFall x1=0 x2=0 y1=0 y2=1><stop stop-color="#fff" stop-opacity=".42"/><stop offset=1 stop-color="#fff" stop-opacity=0 /></linearGradient><mask id=yearMask><rect width=320 height=84 fill="url(#yearFall)"/></mask></defs>
 <path d="${path}V84H-40Z" fill="url(#yearLight)" mask="url(#yearMask)"/><path d="${path}" fill=none stroke="url(#yearLight)" stroke-width=2.5 />${peaks.map(i=>`<circle cx=${at[i][0]} cy=${at[i][1].toFixed(1)} r=5.5 fill="${seasonShades[i]}"/>`).join('')}</svg>`
}
const listed=a=>a.length>1?a.slice(0,-1).join(', ')+' and '+a.at(-1):a[0]||''
function seasonGallery(when,r){
 const [first,second]=when
 if(!first)return '<section class=seasonGallery aria-label="When to wear"><h2>When to wear</h2><p>Not enough scent data to suggest a season</p></section>'
 const scores=r?new Map(seasonScores(r)):new Map([[first,2],[second,1]]),top=scores.get(first),tied=second&&top===scores.get(second)
 const level=s=>s===first||tied&&s===second?'Best':s===second?'Good':''
 const headline=tied?`Best in ${first.toLowerCase()} and ${second.toLowerCase()}`:`Best in ${first.toLowerCase()}${second?`, good in ${second.toLowerCase()}`:''}`
 const why=r?when.map(s=>[s,seasonReasons(r,s)]).filter(x=>x[1].length):[]
 return `<section class=seasonGallery aria-label="${headline}"><h2>When to wear</h2><p class=seasonLead>${headline}</p>
 ${seasonCurve(seasons.map(s=>(scores.get(s)||0)/top),seasons.flatMap((s,i)=>level(s)?[i]:[]))}
 <div class=seasonGrid role=list>${seasons.map(s=>`<span role=listitem class="${when.includes(s)?'ideal':''}" data-level="${level(s)}">${s}</span>`).join('')}</div>
 ${why.length?`<div class=seasonWhy>${why.map(([s,v])=>`<p><i style="background:${seasonShades[seasons.indexOf(s)]}"></i>${esc(listed(v)).replace(/^./,c=>c.toUpperCase())} for ${s.toLowerCase()}</p>`).join('')}</div>`:''}</section>`
}
// The bottle someone owns that smells closest. Tapping it opens the full comparison.
function shelfSpotlight(r){
 const {closest,newNotes,valid,overlap}=shelfCheck(r),other=map[closest]
 if(!valid||!other)return `<button class="chip wide" onclick="pickSecond()">Compare with another scent ${icon('right',16)}</button>`
 const facts=[overlap.length+' shared '+(overlap.length===1?'note':'notes'),newNotes.length&&!state.Shelf.includes(detail)?newNotes.length+' new':''].filter(Boolean).join(' · ')
 return `<section class=shelfSpotlight><div class=row><h2>Closest you own</h2><button class=link onclick="pickSecond()" aria-label="Compare with another scent">Compare</button></div>
 <button class=closest onclick="compareTo('${closest}')">${bottleImage(closest,other)}<span>${scentTitle(other[0],other[1])}<small>${facts}</small></span>${icon('right',18)}</button></section>`
}

// The catalog lost its apostrophes. Put them back so stores recognize the name.
function shopName([title,brand]){
 const fix=v=>v.replace(/\b([DLJ]) (?=[aeiouhy\u00c0-\u024f])/gi,"$1'").replace(/(\p{L}) S\b/gu,"$1's")
 const name=fix(title).replace(/ (19|20)\d\d$/,''),house=fix(brand)
 return (name.toLowerCase().includes(house.toLowerCase())?name:house+' '+name).trim().replace(/[\uD800-\uDFFF]/gu,'\uFFFD')
}
function whereToGet(r){
 const name=shopName(r)
 const owned=state.Shelf.includes(r[8])
 // Label, store, link, search words, drawing. The drawings are KOLONE's own.
 const stores=[
  ['Prices','Google','https://www.google.com/search?udm=28&q=',name+' fragrance','M4 4h7l9 9-7 7-9-9ZM8.2 8.2h.01'],
  ['Samples','Google','https://www.google.com/search?udm=28&q=',name+' sample decant','M9.5 3h5M10.5 3v4M13.5 3v4M9 7h6v12q0 2-2 2h-2q-2 0-2-2ZM9 13h6'],
  ['Bottles','FragranceX','https://www.fragrancex.com/search/search_results?stext=',name.replace(/\bJ'(\p{L})/gu,(_,c)=>'J'+c.toLowerCase()),'M9.5 3h5v5h-5ZM7 8h10q2 0 2 2v9q0 2-2 2H7q-2 0-2-2v-9q0-2 2-2ZM8.5 13h7v4h-7Z']
 ]
 if(owned||state.Samples.includes(r[8]))stores.push(...stores.splice(1,1))
 return `<section class=sourcing aria-labelledby=whereHeading>
 <div class=detailHeading><h2 id=whereHeading>Where to get</h2></div>
 <div class=storeTiles>${stores.map(([label,store,url,query,path])=>`<a href="${url}${encodeURIComponent(query)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label)} on ${store}: search for ${esc(name)} in a new tab"><svg width=26 height=26 viewBox="0 0 24 24" fill=none stroke=currentColor stroke-width=1.5 stroke-linecap=round stroke-linejoin=round aria-hidden=true><path d="${path}"/></svg><span>${esc(label)}</span><small>${store}</small></a>`).join('')}</div></section>`
}
