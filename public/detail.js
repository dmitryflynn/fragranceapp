function accordChart(r){
 const rows=r[7]
 if(!rows.length)return ''
 const bars=rows.map((name,i)=>{
 const art=familyArt(name)
 return `<button class=accordLine style="--length:${100-62*i/Math.max(1,rows.length-1)}%" onclick="followNote(map[detail][7][${i}],true)">${art}<span>${esc(name)}</span><i class=track><i></i></i>${icon('right',15)}</button>`
 }).join('')
 return `<section class=accordChart><div class=detailHeading><h2>Main accords</h2><small>Ranked</small></div>${bars}</section>`
}
const seasonPaths=[
 'M12 22v-9M12 18Q3 18 3 9q9 0 9 9Zm0-5Q12 3 21 3q0 10-9 10Z',
 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
 'M3 21 16 8M6 18C1 6 13 7 20 3c1 10-3 19-14 15ZM10 14h5m-3-2V8',
 'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 10l4-1-1-4m12 14-1-4 4-1M3 14l4 1-1 4M18 5l-1 4 4 1'
]
function seasonGallery(when,r){
 const [first,second]=when
 const scores=r?new Map(seasonScores(r)):null,tied=second&&scores?.get(first)===scores?.get(second)
 const level=s=>s===first||tied&&s===second?'Best':s===second?'Good':''
 const headline=!first?'':tied?`Best in ${first.toLowerCase()} and ${second.toLowerCase()}`:`Best in ${first.toLowerCase()}${second?`, also good in ${second.toLowerCase()}`:''}`
 const why=r?when.map(s=>[s,seasonReasons(r,s)]).filter(x=>x[1].length):[]
 return `<section class=seasonGallery><h2>When to wear</h2>${first?`<p class=seasonLead>${headline}</p>`:''}
 <div class=seasonGrid role=list>${seasons.map((s,i)=>`<div role=listitem class="${when.includes(s)?'ideal':''}" data-level="${level(s)}"><svg width="25" height="25" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${seasonPaths[i]}"/></svg><span>${s}</span>${level(s)?`<b>${level(s)}</b>`:''}</div>`).join('')}</div>
 ${why.length?`<dl class=seasonWhy>${why.map(([s,v])=>`<div><dt>${s}</dt><dd>${v.map(esc).join(', ')}</dd></div>`).join('')}</dl><p>Our estimate from its accords and notes, so trust your own nose.</p>`:''}${first?'':'<p>Not enough scent data to suggest a season</p>'}</section>`
}
function shelfSpotlight(r){
 const {closest,newNotes,valid,overlap}=shelfCheck(r)
 if(!valid)return ''
 const other=map[closest]
 const line=newNotes.length?`${newNotes.length} of ${valid} listed notes ${newNotes.length===1?'is':'are'} unique to this scent on your shelf.`:'All listed notes appear in your other bottles.'
 return `<section class=shelfSpotlight><small>${state.Shelf.includes(detail)?'Among your bottles':'Compared with your shelf'}</small>
 <p>${state.Shelf.includes(detail)?line:newNotes.length?`${newNotes.length} of ${valid} listed notes would be new to your shelf.`:'You already own scents with all of these notes.'}</p>
 ${other?`<button onclick="compareTo('${closest}')">${bottleImage(closest,other)}<span><small>${overlapPercent(r)}% note overlap · ${overlap.length} shared</small>${scentTitle(other[0],other[1])}${brandRef(other[1])}</span>${icon('right',18)}</button>`:''}</section>`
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
 const {closest,overlap,valid}=shelfCheck(r)
 const compare=!owned&&closest&&overlap.length>=3&&overlap.length>=valid*.5
 const stores=[
  ['Compare prices','Google Shopping · many stores','https://www.google.com/search?udm=28&q=',name+' fragrance'],
  ['Samples & decants','Google Shopping · try before a bottle','https://www.google.com/search?udm=28&q=',name+' sample decant'],
  ['FragranceX','Full bottles','https://www.fragrancex.com/search/search_results?stext=',name.replace(/\bJ'(\p{L})/gu,(_,c)=>'J'+c.toLowerCase())]
 ]
 if(owned||state.Samples.includes(r[8]))stores.push(...stores.splice(1,1))
 return `<section class=sourcing aria-labelledby=whereHeading>
 <div class=detailHeading><h2 id=whereHeading>Where to get</h2><small>US</small></div>
 ${compare?`<button class=shopCompare onclick="compareTo('${closest}')"><span>Compare with ${esc(map[closest][0])}<small>Already on your shelf · ${overlap.length} shared notes</small></span>${icon('right',18)}</button>`:''}
 <p>Each link searches for ${esc(name)}. Check the seller, size and concentration before you buy.</p>
 ${stores.map(([label,type,url,query])=>`<a href="${url}${encodeURIComponent(query)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label)}: search for ${esc(name)} in a new tab"><span>${esc(label)}<small>${type}</small></span>${icon('right',19)}</a>`).join('')}
 <p class=shopNote>KOLONE does not sell fragrances, earns nothing from these links and does not vet sellers.</p>
 <details><summary>Compare price per mL</summary>
 <p>Enter two prices for the same concentration, including shipping.</p>
 <div class=costGrid oninput="updateValue(this)">${['A','B'].map(k=>`<fieldset><legend>Option ${k}</legend>${['Price ($)','Size (mL)'].map(t=>`<label>${t}<input inputmode=decimal autocomplete=off maxlength=10 placeholder="0" aria-label="Option ${k} ${t}"></label>`).join('')}<output></output></fieldset>`).join('')}</div>
 <div class=costResult role=status aria-live=polite></div></details></section>`
}
function unitCost(price,size){
 const values=[price,size].map(x=>/^\d*([.,]\d+)?$/.test(x.trim())?Number(x.trim().replace(',','.')):NaN)
 return values.every(x=>Number.isFinite(x)&&x>0)?values[0]/values[1]:null
}
function updateValue(grid){
 const costs=Array.from(grid.querySelectorAll('fieldset'),field=>{
  const fields=Array.from(field.querySelectorAll('input'),i=>i.value)
  const cost=unitCost(...fields)
  field.querySelector('output').textContent=cost?(cost<.01?'Under $0.01':'$'+cost.toFixed(2))+' / mL':fields.every(Boolean)?'Use positive numbers':''
  return cost
 })
 const [a,b]=costs
 const diff=Math.round(100*Math.abs(a-b)/Math.max(a,b))
 grid.nextElementSibling.textContent=!a||!b?'':!diff?'Within 1% per mL':`Option ${a<b?'A':'B'} costs ${diff===100?'over 99':diff}% less per mL.`
}
