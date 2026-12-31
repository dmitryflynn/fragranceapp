const noteFamilies=[
 [/wood|cedar|oak|fir\b|pine\b|birch|cypress|vet[iy]ver|patchouli|sandal|bamboo/,'woody'],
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
const pictureAliases={tagetes:'marigold',fruity:'fruity notes',syringa:'lilac','maple sap':'maple','ocotea quixos':'ishpink, ocotea quixos','mountain tea':'sideritis, mountain tea',cupuacu:'cupuacu, cupuassu, copoasu','orange blossom absolute':'orange blossom','skeleton flower (diphylleia grayi)':'skeleton flower','white camellia':'camellia',acacia:'acácia','tiger lily':'tyger lily','colombian coffee':'coffee','coral orchid':'orchid','hazel blossom':'hazel bloosom','apple liqueur':'apple licor','romanian tagetes':'marigold','tree moss':'moss'}
// A family is represented by a familiar ingredient, never by an invented note.
const familyExamples={woody:'cedar',citrus:'grapefruit',floral:'jasmine',sweet:'honey',fresh:'mint',aromatic:'lavender',green:'green tea',musky:'musk',fruity:'peach',powdery:'iris',aquatic:'sea water','warm spicy':'cinnamon','fresh spicy':'ginger','soft spicy':'nutmeg','white floral':'gardenia','yellow floral':'ylang-ylang',earthy:'patchouli',mossy:'oakmoss',tropical:'mango',balsamic:'benzoin',animalic:'ambergris',marine:'sea notes',salty:'sea salt',smoky:'incense',lactonic:'milk',herbal:'sage',nutty:'almond',mineral:'mineral notes',wine:'red wine',soapy:'soap'}
function familyArt(label){
 return noteArt(Object.hasOwn(familyExamples,label)?familyExamples[label]:label)
}
function retryIngredient(img){
 const match=img.getAttribute('src').match(/^\/ingredient\/(\d+)$/)
 if(match){
  img.src='https://fimgs.net/mdimg/sastojci/t.'+match[1]+'.jpg'
  return
 }
 img.closest('.joinNote,.joinFamily')?.classList.add('unavailable')
 if(img.nextElementSibling)img.nextElementSibling.hidden=false
 img.remove()
}
// Drawn for KOLONE, because the supplier photos of these two are hard to recognize.
const drawnNotes=[[/\b(oud|agarwood)\b/,'oud'],[/\bvet[iy]ver\b/,'vetiver']]
function noteArt(label,size=30){
 const drawn=drawnNotes.find(([rx])=>rx.test(label))?.[1]
 const imageKey=Object.hasOwn(pictureAliases,label)?pictureAliases[label]:label
 const localPhoto=typeof photoNames!=='undefined'&&photoNames.has(label)
 const id=typeof noteImages!=='undefined'&&Object.hasOwn(noteImages,imageKey)&&noteImages[imageKey]
 const src=drawn?'botanicals/'+drawn+'.webp':localPhoto?'botanicals/'+label+'.webp':Number.isInteger(id)?'/ingredient/'+id:''
 if(!src)return noteSymbol(label,size)
 return `<img loading=lazy decoding=async referrerpolicy=no-referrer class=notePhoto src="${src}" alt="" onerror="retryIngredient(this)"><span hidden aria-hidden=true>${noteSymbol(label,size)}</span>`
}
function noteTile(label){
 return `<button class=ingredient onclick="browseIngredient(this.lastElementChild.textContent)">${noteArt(label)}<span>${esc(label)}</span></button>`
}
function pyramid(r){
 if(!notesOf(r).length)return '<p class=muted>The notes for this one aren’t known yet.</p>'
 return ['Top','Heart','Base'].map((name,i)=>{
 const arr=[...new Set(r[i+3].split(',').map(v=>v.trim()).filter(v=>v&&v!=='unknown'))]
 return `<section class=tier><small>${name}</small><div class=ingredients>${arr.length?arr.map(noteTile).join(''):'<p class=muted>Not listed</p>'}</div></section>`
 }).join('')
}
let exactNote=''
function browseIngredient(v){
 noteLens(v.toLowerCase())
}
