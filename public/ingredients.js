const noteFamilies=[
 [/wood|cedar|oak|fir\b|pine\b|birch|cypress|vetiver|patchouli|sandal|bamboo/,'woody'],
 [/bergamot|citr|grapefruit|lemon|orange$|lime\b|mandarin|yuzu|pomelo|tangerine/,'citrus'],
 [/flower|rose|jasmine|floral|lily|iris|violet|lavender|tuberose|ylang|geranium|blossom|peony|gardenia|neroli|orchid|magnolia|freesia|heliotrope|lilac/,'floral'],
 [/vanil|tonka/,'vanilla'],[/musk|ambrette|cashmer/,'musky'],
 [/moss|leaf|leaves|green|grass|tea\b|mint|ivy/,'green'],
 [/leather|suede/,'leather'],[/water|aquatic|sea\b|marine|rain|salt/,'aquatic'],
 [/fruit|apple|fig\b|currant|berr|melon|pear|plum|peach|cherry|mango|coconut|apricot|litchi/,'fruity'],
 [/oud|incense|smok|tobacco/,'oud'],[/amber|resin|balsam|benzoin|labdanum|myrrh/,'amber'],
 [/powder|cotton/,'powdery'],[/sugar|sweet|chocolate|honey|caramel|praline/,'sweet'],
 [/fresh|air|ozon/,'fresh'],[/herb|spic|seed|pepper|cinnamon|cardamom|ginger|nutmeg|saffron|sage|aromatic|clove|basil|rosemary/,'aromatic']
]
function noteSymbol(label,size=30){
 const family=noteFamilies.find(([pattern])=>pattern.test(label.toLowerCase()))?.[1]
 const path=family?accordPaths[family]:'M9 3h6m-5 0v5L4 18q-1 3 2 3h12q3 0 2-3L14 8V3M7 14h10'
 return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`
}
function noteTile(label){
 return `<button class=ingredient onclick="browseIngredient(this.lastElementChild.textContent)">${typeof photoNames!=='undefined'&&photoNames.has(label)?'<img loading=lazy class=notePhoto src="botanicals/'+label+'.webp" alt="">':noteSymbol(label)}<span>${esc(label)}</span></button>`
}
function pyramid(r){
 return ['Top','Heart','Base'].map((name,i)=>{
 const arr=[...new Set(r[i+3].split(',').map(v=>v.trim()).filter(v=>v&&v!=='unknown'))]
 return `<section class=tier><small>${name}</small><div class=ingredients>${arr.length?arr.map(noteTile).join(''):'<p class=muted>Not listed</p>'}</div></section>`
 }).join('')
}
let exactNote=''
function browseIngredient(v){
 noteLens(v.toLowerCase())
}
