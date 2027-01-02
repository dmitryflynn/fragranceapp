// What a scent smells like overall, worked out from its notes. These are KOLONE's own rules:
// each note belongs to one or more families, a family scores by how many notes it has and how
// early they are listed, and the strongest lead. Our sources publish notes, not profiles.
const rules=[
 [/\b(lemon|bergamot|grapefruit|lime|mandarins?|oranges?|tangerine|clementine|yuzu|citron|citrus(es)?|pomelo|kumquat|petitgrain|neroli|verbena|lemongrass|litsea cubeba)\b(?! (blossom|flower))/,['citrus',1]],
 [/\b(lemon|bergamot|lime|yuzu|verbena|lemongrass|petitgrain|neroli|mint|spearmint|peppermint|shiso|eucalyptus|aldehydes?|litsea cubeba|cucumber|ginger|ambroxan|hedione)\b/,['fresh',.55]],
 [/\b(jasmine|tuberose|gardenia|neroli|orange (blossom|flower)|(african )?orange flower|frangipani|tiare|lily|lily-of-the-valley|white flowers|honeysuckle|ylang-ylang|magnolia)\b/,['white floral',.9]],
 [/\b(rose|may rose|rose de mai|peony|rose water)\b(?! (hip|apple))|\broses?\b(?!wood)/,['rose',.95],['floral',.45]],
 [/\b(peony|freesia|magnolia|lilac|cyclamen|hibiscus|orchid|lotus|water lily|floral notes|osmanthus|carnation|geranium|violet|iris|orris|mimosa|heliotrope|narcissus|hyacinth|sweet pea|wisteria|cherry blossom|apple blossom|peach blossom|pear blossom|lily|lily-of-the-valley|champaca|hawthorn|amaryllis|tulip|poppy|broom|hedione|petalia|mahonial|pomarose|clover|myrtle|chamomile)\b/,['floral',.9]],
 [/\b(ylang-ylang|mimosa|narcissus|osmanthus|marigold|immortelle|broom|champaca)\b/,['yellow floral',.5]],
 [/\btuberose\b/,['tuberose',.6]],[/\bviolet\b/,['violet',.5]],[/\b(iris|orris)\b/,['iris',.65]],
 [/\b(cedar|sandalwood|vetiver|patchouli|guaiac|cypress|pine|fir|oak|birch|teak|ebony|mahogany|rosewood|papyrus|cypriol|amyris|driftwood|bamboo|oud|palo santo|cashmeran|cashmere wood|iso e super|akigalawood|clearwood|georgywood|blonde woods|white woods|dry woods|woody notes|woodsy notes|precious woods|amberwood|sycamore|juniper|hinoki|olive tree|ironwood)\b/,['woody',1]],
 [/\bpatchouli\b/,['patchouli',.5],['earthy',.5]],[/\b(vetiver|earthy notes|mushroom|truffle|cypriol|angelica|carrot seeds)\b/,['earthy',.5]],
 [/\b(pine|fir|cypress|balsam fir|juniper)\b/,['conifer',.3]],
 [/\b(oud|agarwood)\b/,['oud',1.25]],
 [/\b(leather|suede|birch tar|castoreum|styrax)\b/,['leather',1.15]],
 [/\b(incense|smoke|birch tar|olibanum|frankincense|palo santo|guaiac wood|lapsang souchong tea)\b/,['smoky',.75]],
 [/\b(tobacco|tobacco leaf)\b/,['tobacco',1.1]],
 [/\b(amber|labdanum|ambroxan|amberwood|benzoin|ambergris|cetalox|amber xtreme|opoponax|styrax|myrrh|red amber|resins|olibanum|frankincense)\b/,['amber',.95]],
 [/\b(benzoin|myrrh|opoponax|peru balsam|tolu balsam|elemi|labdanum|styrax|resins|olibanum|frankincense|balsamic notes|mastic or lentisque|galbanum)\b/,['balsamic',.55]],
 [/\b(ambergris|civet|castoreum|musk|ambrette|costus|leather|cumin|indole|muscone)\b/,['animalic',.3]],
 [/\b(musk|white musk|ambrette|ambrettolide|cashmeran|muscone|helvetolide|sylkolide|cetalox|skin|cotton)\b/,['musky',.95]],
 [/\b(iris|orris|violet|heliotrope|musk|white musk|powdery notes|rice powder|rice|mimosa|almond|vanilla|aldehydes?|opoponax|ambrette)\b/,['powdery',.5]],
 [/\b(vanilla|vanilla orchid|vanillin|bourbon vanilla|vanilla caviar)\b/,['vanilla',1.15]],
 [/\b(vanilla|tonka bean|caramel|praline|honey|sugar|brown sugar|cotton candy|toffee|marshmallow|chocolate|cacao|coumarin|benzoin|milk|cream|whipped cream|butter|meringue|ice cream|bubble gum|sweet notes|gourmand accord|maple|dulce de leche|panna cotta|cake|gingerbread|popcorn|dates|licorice|amaretto|almond milk|rum|sugar cane|salted caramel|dried fruits|plum|raspberry|strawberry|cherry|coconut milk|powdered sugar|condensed milk)\b/,['sweet',.8]],
 [/\b(caramel|toffee|dulce de leche|brown sugar|salted caramel)\b/,['caramel',.7]],
 [/\bhoney|beeswax\b/,['honey',.7]],[/\b(chocolate|cacao|dark chocolate|white chocolate)\b/,['chocolate',.8]],
 [/\bcoffee\b/,['coffee',.9]],[/\b(coconut|coconut milk|coconut water)\b/,['coconut',.8]],
 [/\b(almond|bitter almond|amaretto|almond milk)\b/,['almond',.7]],[/\b(hazelnut|pistachio|chestnut|almond|praline|macadamia|walnut|peanut|sesame)\b/,['nutty',.55]],
 [/\b(milk|cream|whipped cream|butter|coconut milk|almond milk|lactones|ice cream|milk mousse|panna cotta|rice)\b/,['lactonic',.7]],
 [/\bcherry\b(?! blossom)/,['cherry',.7]],[/\b(rum|cognac)\b/,['rum',.55]],[/\b(whiskey|bourbon whiskey)\b/,['whiskey',.7]],[/\bchampagne\b/,['champagne',.6]],
 [/\b(apple|pear|peach|plum|apricot|raspberry|strawberry|blackberry|blueberry|black currant|red currant|red berries|wild berries|red fruits|fruity notes|litchi|pineapple|mango|passion fruit|guava|melon|watermelon|cherry|fig|quince|pomegranate|nectarine|rhubarb|banana|kiwi|dragon fruit|tropical fruits|grapes|dates|dried fruits|osmanthus|star fruit|boysenberry|dewberry|forest fruits)\b(?! (blossom|leaf|tree))/,['fruity',1]],
 [/\b(pineapple|mango|passion fruit|coconut|guava|banana|kiwi|dragon fruit|tropical fruits|tiare flower|frangipani|papaya|star fruit|monoi)\b/,['tropical',.7]],
 [/\b(cinnamon|clove|nutmeg|saffron|cardamom|pimento|cumin|star anise|turmeric|paprika|spicy notes|spices|cassia|caraway|sesame)\b/,['warm spicy',.95]],
 [/\b(pepper|black pepper|white pepper|pink pepper|sichuan pepper|red pepper|ginger|coriander|juniper berries|cardamom|timur|nutmeg|bay leaf|elemi)\b/,['fresh spicy',.8]],
 [/\b(carnation|pink pepper|cardamom|saffron|nutmeg)\b/,['soft spicy',.35]],
 [/\b(anise|star anise|licorice|absinthe|tarragon|fennel)\b/,['anis',.6]],
 [/\blavender\b/,['lavender',.95]],
 [/\b(lavender|sage|clary sage|rosemary|thyme|basil|mint|artemisia|wormwood|tarragon|oregano|bay leaf|juniper|juniper berries|aromatic notes|geranium|cypress|fern|eucalyptus|myrtle|cardamom|coriander|absinthe|herbal notes|fir|pine|santolina|lavandin|caraway|angelica|davana)\b/,['aromatic',.85]],
 [/\b(sage|clary sage|thyme|artemisia|chamomile|hay|tea|green tea|black tea|white tea|mate|oregano|herbal notes|wormwood|immortelle|cannabis|basil)\b/,['herbal',.55]],
 [/\b(green notes|green leaves|violet leaf|fig leaf|galbanum|grass|ivy|tea|green tea|white tea|mate|tomato leaf|bamboo|mint|green apple|patchouli leaf|basil|hyacinth|lily-of-the-valley|fern|vetiver|aloe|cucumber|cactus|rhubarb|petitgrain|verbena|shiso|fig tree|carrot)\b/,['green',.7]],
 [/\b(oakmoss|moss|lichen)\b/,['mossy',1],['earthy',.4],['woody',.3]],
 [/\b(sea notes|water notes|seaweed|calone|calypsone|water lily|lotus|melon|watermelon|cucumber|driftwood|coconut water|ozonic notes|rain)\b/,['aquatic',.9]],
 [/\b(sea notes|seaweed|sea salt|salt|driftwood|calypsone)\b/,['marine',.7]],[/\b(sea salt|salt|salted caramel)\b/,['salty',.7]],
 [/\b(ozonic notes|calone|aldehydes?|cyclamen|solar notes|air)\b/,['ozonic',.45]],
 [/\b(aldehydes?)\b/,['aldehydic',.9]],[/\b(soap|aldehydes?|cotton)\b/,['soapy',.3]],
 [/\b(mineral notes|flint|stone|sand|ink|metallic notes|salt)\b/,['mineral',.55]],[/\bmetallic notes\b/,['metallic',.7]],[/\bcannabis\b/,['cannabis',.9]]
]
const known=new Map()
const familiesOf=note=>{
 if(!known.has(note)){
  const found=new Map()
  for(const [rx,...list] of rules)if(rx.test(note))for(const [family,weight] of list)found.set(family,Math.max(found.get(family)||0,weight))
  known.set(note,[...found])
 }
 return known.get(note)
}
// The base lasts longest, so it counts a little more. The first notes in a list lead it.
const tierWeight=[.9,1,1.1]
export function accordsOf(top,heart,base){
 const sum=new Map()
 ;[top,heart,base].forEach((tier,t)=>tier.split(', ').filter(Boolean).forEach((note,i)=>{
  for(const [family,weight] of familiesOf(note))sum.set(family,(sum.get(family)||0)+weight*tierWeight[t]/(1+i*.12))
 }))
 const ranked=[...sum].sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:1)),most=ranked[0]?.[1]||0
 return ranked.filter(([,v])=>v>=most*.28).slice(0,5).map(([family])=>family)
}
