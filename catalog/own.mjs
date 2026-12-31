// Scents added by hand because neither data source has them. Notes come from what
// the brand and wearers published, checked against more than one page where possible.
//
// Hawthorne sells Work and Play in several versions under the same bottle. An id is
// 9000, the id of the photo to use, then a two-digit version. See photoOf() in model.js.
const row=(id,name,notes,accords,nose='',year='')=>[name,'Hawthorne',year,'',notes,'',nose,accords,id,'men','','']
export const ownRecords=[
 row('90004160301','Work (Fresh and Aquatic)','bergamot, juniper, pear, basil, sandalwood',['fresh','aquatic','aromatic','woody'],'Olivier Gillotin'),
 row('90004160302','Work (Woody and Airy)','bitter orange, lavender, vetiver, cedar, sandalwood, patchouli',['woody','citrus','aromatic','earthy'],'Olivier Gillotin'),
 row('90004160303','Work (Aromatic and Woody)','lemon, vetiver, balsam fir, violet leaf',['woody','aromatic','green','citrus'],'Olivier Gillotin'),
 row('90004160304','Work (Botanic and Woody)','chamomile, mandarin orange, suede, rose, saffron, ylang-ylang, vetiver, cedar',['woody','floral','leather','warm spicy'],'Olivier Gillotin'),
 row('90004160305','Work (Citrus and Woody)','grapefruit, neroli, petitgrain, vetiver',['citrus','woody','green','fresh'],'Rodrigo Flores-Roux'),
 row('90004160401','Play (Warm and Aromatic)','bergamot, lavender, tonka bean, cedar',['aromatic','woody','sweet','citrus']),
 row('90004160402','Play (Smoky and Earthy)','clary sage, nutmeg, cypress, guaiac wood, palo santo, oak, patchouli',['woody','smoky','earthy','aromatic'],'','2020'),
 row('90004160403','Play (Sophisticated and Spicy Oud)','bitter orange, cardamom, clary sage, geranium, vetiver, agarwood (oud)',['oud','warm spicy','woody','aromatic'],'Olivier Gillotin','2020')
]
// Well-known scents the other sources left out. They skipped most scents whose notes are
// published as one flat list instead of top, heart and base, and nearly all of Le Labo is
// like that. A flat list goes in the heart slot. The id is Fragrantica's, so the photo
// loads by itself. Facts were read from each scent's Fragrantica page in December 2026.
const flat=text=>text.trim().split('\n').map(line=>{
 const [id,name,brand,year,gender,nose,accords,notes]=line.split('|').map(v=>v.trim())
 return [name,brand,year,'',notes,'',nose,accords.split(', '),id,gender,'','']
})
ownRecords.push(...flat(`
12201|Santal 33|Le Labo|2011|unisex|Frank Voelkl|woody, powdery, leather, warm spicy, violet|sandalwood, leather, papyrus, virginia cedar, cardamom, violet, iris, amber
6327|Bergamote 22|Le Labo|2006|unisex|Daphné Bugey|citrus, aromatic, woody, fresh spicy, white floral|bergamot, vetiver, grapefruit, orange blossom, petitgrain, musk, cedar, vanilla, amber
69731|The Matcha 26|Le Labo|2021|unisex||woody, fruity, citrus, green, aromatic|fig, cedar, matcha tea, bitter orange, vetiver
18382|Lys 41|Le Labo|2013|women|Daphné Bugey|white floral, tuberose, animalic, vanilla, musky|tuberose, lily, jasmine, vanilla, musk, woody notes
51697|Tonka 25|Le Labo|2018|unisex|Daphné Bugey|woody, vanilla, amber, musky, powdery|musk, atlas cedar, tonka bean, orange blossom, styrax, vanilla
6328|Vetiver 46|Le Labo|2006|unisex|Mark Buxton|woody, amber, fresh spicy, aromatic, warm spicy|tahitian vetiver, olibanum, pepper, guaiac wood, labdanum, cedar, cloves, bergamot, amber, vanilla
18383|Ylang 49|Le Labo|2015|women|Frank Voelkl|woody, earthy, patchouli, yellow floral, mossy|ylang-ylang, patchouli, oakmoss, tahitian gardenia, vetiver, benzoin, sandalwood
6331|Fleur d’Oranger 27|Le Labo|2006|unisex|Francoise Caron|citrus, white floral, aromatic, fresh spicy, sweet|orange blossom, petitgrain, bergamot, lemon
57513|Baie 19|Le Labo|2019|unisex||ozonic, patchouli, woody, musky, green|ozonic notes, patchouli, green leaves, juniper berries, ambroxan, musk
101776|Eucalyptus 20|Le Labo|2025|unisex||woody, amber, aromatic, fresh spicy, camphor|olibanum, cedarwood, eucalyptus, gurjan balsam, red thyme, labdanum, hyssop, musk
6334|Ambrette 9|Le Labo|2006|unisex|Michel Almairac|musky, fruity, floral, sweet, aldehydic|ambrette (musk mallow), fruity notes, musk, aldehydes, amalfi lemon, amber
6337|Jasmin 17|Le Labo|2006|unisex|Maurice Roucel|white floral, citrus, fresh, powdery, sweet|orange blossom, jasmine, bitter orange, neroli, vanilla, musk, palmarosa, amber, sandalwood, litsea cubeba
7848|Labdanum 18|Le Labo|2006|unisex|Maurice Roucel|musky, amber, woody, vanilla, leather|french labdanum, vanilla, civet, musk, castoreum, resins, tonka bean, gurjan balsam, birch, patchouli, cinnamon
6336|Iris 39|Le Labo|2006|unisex|Frank Voelkl|powdery, violet, iris, woody, musky|iris, patchouli, violet, musk, civet, ylang-ylang, ginger, lime, cardamom, rose
1826|Oud Wood|Tom Ford|2007|unisex|Richard Herpin|woody, warm spicy, oud, aromatic, vanilla|agarwood (oud), brazilian rosewood, cardamom, sandalwood, sichuan pepper, vanilla, vetiver, tonka bean, amber
46767|Oud Wood Intense|Tom Ford|2017|unisex||woody, fresh spicy, aromatic, leather, oud|castoreum, agarwood (oud), cypress, juniper, angelica, ginger
45192|Oud Minérale|Tom Ford|2017|unisex|Shyamala Maisondieu|marine, salty, aromatic, amber, aquatic|sea notes, sea salt, seaweed, agarwood (oud), ambergris, pink pepper, styrax, balsam fir, pepperwood or hercules club
49755|Ombre Nomade|Louis Vuitton|2018|unisex|Jacques Cavallier|amber, oud, warm spicy, rose, smoky|agarwood (oud), rose, incense, raspberry, saffron, amberwood, benzoin, birch, geranium
53947|Afternoon Swim|Louis Vuitton|2019|unisex|Jacques Cavallier|citrus, fresh spicy, amber, sweet, animalic|mandarin orange, sicilian orange, bergamot, ambergris, ginger
68357|Symphony|Louis Vuitton|2021|unisex|Jacques Cavallier|citrus, fresh spicy, aromatic, fresh, floral|grapefruit, bergamot, ginger
49753|Nouveau Monde|Louis Vuitton|2018|men|Jacques Cavallier|leather, warm spicy, oud, amber, woody|agarwood (oud), leather, cacao, rose, saffron, amberwood, caramel, olibanum, vanilla, patchouli, black currant
60388|California Dream|Louis Vuitton|2020|unisex|Jacques Cavallier|musky, citrus, fruity, sweet, powdery|mandarin orange, musk, pear, ambrette (musk mallow), benzoin
66436|Pur Oud|Louis Vuitton|2021|unisex|Jacques Cavallier|oud, fresh spicy|agarwood (oud), ambrettolide, helvetolide
55040|Les Sables Roses|Louis Vuitton|2019|unisex|Jacques Cavallier|rose, oud, warm spicy, amber, fresh spicy|rose, bulgarian rose, agarwood (oud), saffron, ambergris, black pepper
53946|Cactus Garden|Louis Vuitton|2019|unisex|Jacques Cavallier|citrus, fresh spicy, aromatic, herbal, green|lemongrass, mate, calabrian bergamot
65147|H24|Hermes|2021|men|Christine Nagel|aromatic, yellow floral, soft spicy, woody, green|clary sage, narcissus, palisander rosewood, sclarene
75811|H24 Eau de Parfum|Hermes|2022|men|Christine Nagel|mossy, aromatic, earthy, woody, soft spicy|oakmoss, clary sage, sclarene, narcissus, brazilian rosewood
30499|Spicebomb Extreme|Viktor Rolf|2015|men|Carlos Benaim, Jean-Christophe Hérault|vanilla, tobacco, warm spicy, sweet, cinnamon|vanilla, tobacco, cinnamon, cumin, bourbon whiskey, saffron
42260|Side Effect|Initio Parfums Prives|2016|unisex||warm spicy, tobacco, rum, cinnamon, woody|rum, tobacco, cinnamon, saffron, sandalwood, hedione
66097|Musk Therapy|Initio Parfums Prives|2021|unisex||citrus, musky, floral, powdery, fruity|white musk, musk, black currant, bergamot, mandarin orange, magnolia, white sandalwood, hedione
42259|High Frequency|Initio Parfums Prives|2016|unisex||floral, almond, fresh, nutty, fruity|almond, hedione, magnolia, heliotrope, vanilla, jasmine, sandalwood
30991|Blessed Baraka|Initio Parfums Prives|2015|unisex|Alberto Morillas|amber, powdery, woody, musky, vanilla|amber, sandalwood, musk, vanilla, white flowers
2762|Chergui|Serge Lutens|2001|unisex|Christopher Sheldrake|amber, sweet, tobacco, honey, powdery|tobacco leaf, honey, amber, hay, incense, sandalwood, iris, musk, rose
2760|Ambre Sultan|Serge Lutens|1993|unisex|Christopher Sheldrake|amber, aromatic, fresh spicy, balsamic, warm spicy|resins, amber, myrrh, bay leaf, benzoin, sandalwood, vanilla, coriander, oregano, patchouli, angelica, myrtle
478|Un Bois Vanille|Serge Lutens|2003|unisex|Christopher Sheldrake|vanilla, sweet, woody, coconut, powdery|vanilla, coconut milk, beeswax, black licorice, sandalwood, tonka bean, bitter almond, benzoin, guaiac wood, musk
15547|Santal Majuscule|Serge Lutens|2012|unisex||woody, warm spicy, rose, cacao, powdery|sandalwood, damask rose, cacao
40817|Petit Matin|Maison Francis Kurkdjian|2016|unisex|Francis Kurkdjian|citrus, musky, white floral, aromatic, lavender|italian lemon, orange blossom, musk, lavender, ambroxan, hawthorn
61779|L’Homme À la Rose|Maison Francis Kurkdjian|2020|men|Francis Kurkdjian|rose, amber, citrus, woody, aromatic|may rose, damask rose, grapefruit, amberwood, sage, spanish labdanum
26252|Masculin Pluriel|Maison Francis Kurkdjian|2014|men|Francis Kurkdjian|woody, lavender, aromatic, earthy, patchouli|lavender, vetiver, patchouli, cedar, leather, woody notes
14610|Oud|Maison Francis Kurkdjian|2012|unisex|Francis Kurkdjian|warm spicy, oud, aromatic, woody, balsamic|saffron, elemi, agarwood (oud), patchouli, cedar
49100|Eau Duelle Eau de Parfum|Diptyque|2013|unisex|Fabrice Pellegrin|vanilla, amber, balsamic, smoky, powdery|bourbon vanilla, incense, cypriol oil or nagarmotha, pink pepper
9241|Eau Duelle Eau de Toilette|Diptyque|2010|unisex|Fabrice Pellegrin|aromatic, vanilla, fresh spicy, warm spicy, balsamic|bourbon vanilla, elemi resin, juniper, cardamom, pink pepper, olibanum, black tea, musk, ambergris, bergamot, saffron
48680|Tempo Eau de Parfum|Diptyque|2018|unisex|Olivier Pescheux|aromatic, patchouli, woody, soft spicy, warm spicy|patchouli, mate, clary sage, pink pepper, violet leaf, bergamot
78658|L’Eau Papier|Diptyque|2023|unisex|Fabrice Pellegrin|musky, powdery, yellow floral, woody, sweet|musk, white musk, sesame, mimosa, woody notes
49104|Tam Dao Eau de Parfum|Diptyque|2013|unisex|Daniel Moliere|woody, powdery, warm spicy, aromatic, amber|sandalwood, cedar, amberwood, coriander, musk, lime, ginger, vanilla
49098|Do Son Eau de Parfum|Diptyque|2013|unisex|Fabrice Pellegrin|tuberose, white floral, musky, animalic, green|tuberose, orange leaf, musk, pink pepper
53537|Whispers in the Library|Maison Martin Margiela|2019|unisex||woody, vanilla, fresh spicy, powdery, warm spicy|pepper, vanilla, precious woods, cedar
95923|Afternoon Delight|Maison Martin Margiela|2024|unisex|Carlos Benaim|vanilla, sweet, powdery, woody, musky|vanilla, whipped cream, madeleine, sandalwood, musk
41780|Sycomore Eau de Parfum|Chanel|2016|unisex||woody, aromatic, fresh spicy, earthy, warm spicy|vetiver, cypress, juniper, sandalwood, spices, pink pepper, tobacco, aldehydes, violet
113429|Bleu de Chanel L’Exclusif|Chanel|2025|men|Olivier Polge|woody, amber, powdery, musky, balsamic|amber, woody notes, labdanum, sandalwood
2186|Chocolate Greedy|Montale|2007|unisex|Pierre Montale|vanilla, cacao, warm spicy, sweet, citrus|cacao, vanilla, tonka bean, bitter orange, dried fruits, coffee
1148|Roses Musk|Montale|2009|women|Pierre Montale|rose, musky, powdery, floral, white floral|rose, musk, jasmine
1142|Black Aoud|Montale|2006|men|Pierre Montale|rose, oud, patchouli, musky, woody|rose, agarwood (oud), patchouli, musk, french labdanum, mandarin orange
30509|Honey Aoud|Montale|2015|unisex|Pierre Montale|honey, oud, warm spicy, cinnamon, sweet|honey, agarwood (oud), cinnamon, amber, madagascar vanilla, leather, patchouli, flowers
2793|En Passant|Frederic Malle|2000|women|Olivia Giacobetti|floral, fresh, green, ozonic, aquatic|lilac, cucumber, white musk, cedar
40200|Baraonda|Nasomatto|2016|unisex|Alessandro Gualtieri|woody, whiskey, musky, rose, floral|whiskey, woody notes, ambrette (musk mallow), rose, ambroxan, musk
62775|Fantomas|Nasomatto|2020|unisex|Alessandro Gualtieri|sweet, smoky, plastic, ozonic, aquatic|melon, plastic, rubber, sweet notes, smoke, gunpowder, caramel, tropical fruit, earthy notes, cashmeran, patchouli
10296|Not A Perfume|Juliette Has A Gun|2010|women|Romano Ricci|amber, woody, musky, balsamic, warm spicy|cetalox
1197|Polo Black|Ralph Lauren|2005|men|Pierre Negrin|tropical, fruity, woody, sweet, citrus|mango, sandalwood, tangerine, patchouli, tonka bean, sage, lemon, wormwood
60035|1 Million Parfum|Paco Rabanne|2020|men|Quentin Bisch, Christophe Raynaud, Sonia Constant|white floral, tuberose, amber, animalic, woody|tuberose, solar notes, salt, monoi oil, leather, ambergris, cashmeran, labdanum, pine
40544|Russian Leather|Memo Paris|2016|unisex|Alienor Massenet|aromatic, woody, fresh spicy, green, leather|pine tree, cypress, russian leather, lavender, fern, cedar needles, rosemary, mint, basil, clary sage, guaiac wood, patchouli, tonka bean, coriander, nutmeg
66043|Radical Rose|Matiere Premiere|2020|unisex|Aurélien Guichard|rose, warm spicy, patchouli, woody, amber|rose, patchouli, saffron, labdanum, pepper
69069|Hibiscus Mahajád|Maison Crivelli|2021|unisex|Quentin Bisch|floral, rose, vanilla, aromatic, green|hibiscus, damask rose, vanilla, cassis, leather, peppermint, ambrette (musk mallow), cinnamon
44120|Pacific Rock Moss|Goldfield Banks Australia|2016|unisex|Francois Merle-Baudoin, Hamid Merati-Kashani|aromatic, citrus, mossy, woody, herbal|italian lemon, sage, moss, virginia cedar, geranium
60923|Bohemian Lime|Goldfield Banks Australia|2020|unisex||citrus, woody, aromatic, earthy, fresh spicy|finger lime, haitian vetiver, bergamot, moroccan cedar, australian sandalwood, coriander
63079|Cheirosa ’71|Sol De Janeiro|2020|women|Jérôme Epinette|sweet, caramel, vanilla, nutty, salty|caramel, macadamia, vanilla, white chocolate, sea salt, coconut blossom
57918|Parade|Celine|2019|unisex||citrus, aromatic, earthy, woody, fresh spicy|neroli, bergamot, vetiver, oakmoss, musk
57925|Black Tie|Celine|2019|unisex||powdery, vanilla, iris, woody, earthy|vanilla, orris, musk, cedar, moss
57924|Reptile|Celine|2019|unisex||woody, mossy, fresh spicy, leather, musky|cedar, pepper, tree moss, leather, musk
12928|Oud Bergamot|Jo Malone London|2010|unisex|Christine Nagel|citrus, oud, woody, fresh spicy, aromatic|agarwood (oud), bergamot, virginia cedar, orange, amalfi lemon
61928|Cypress Grapevine Cologne Intense|Jo Malone London|2020|unisex|Sophie Labbé|woody, aromatic, green, fresh spicy|cypress, woody notes, vine`))
