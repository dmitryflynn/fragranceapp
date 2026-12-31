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
// Released after the September 2026 data was gathered. Read from each scent's Fragrantica
// page on December 31, 2026, for the best known brands. The notes are top, heart and base.
// A flat list sits in the heart slot, as above.
const tiered=text=>text.trim().split('\n').map(line=>{
 const [id,name,brand,year,gender,nose,accords,top,heart,base]=line.split('|').map(v=>v.trim())
 return [name,brand,year,top,heart,base,nose,accords.split(', '),id,gender,'','']
})
ownRecords.push(...tiered(`
150046|Les Exclusifs de Chanel Aubazine|Chanel|2027|unisex|Olivier Polge|rose, aromatic, woody, soft spicy, warm spicy||pink pepper, rose, spices, cedar, thyme|
143767|Paris – Saint-Moritz|Chanel|2026|unisex|Olivier Polge|musky, fruity, amber, sweet, powdery|pear|rose|musk, amber
146835|Modern Tropic|Tom Ford|2027|unisex|Anne Flipo|sweet, fruity, vanilla, green, musky|banana, banana leaf, green notes|vanilla, turmeric, vetiver|musk, olibanum, patchouli, sinfonide
148804|Eau de Soleil Bronze|Tom Ford|2026|unisex||floral, rum, tropical, coconut, cacao||rum, frangipani, cacao, coconut, yuzu|
143839|Tobacco Vanille Parfum|Tom Ford|2026|unisex|Shyamala Maisondieu, Rodrigo Flores-Roux|tobacco, vanilla, woody, whiskey, sweet|tobacco leaf, bitter orange|vanilla, ginger|whiskey, oak, ambrofix™
146286|Café 32|Le Labo|2026|unisex||amber, coffee, warm spicy, rose, fresh spicy||olibanum, coffee, damask rose, vanilla, labdanum, cedar|
145226|Gaultier Divine Collector Edition 2026|Jean Paul Gaultier|2026|women|Quentin Bisch|white floral, citrus, woody, yellow floral, patchouli|bergamot, calypsone, red berries|jasmine, lily, ylang-ylang|patchouli, musk, meringue
151200|Gaultier Divine Couture Elixir|Jean Paul Gaultier|2026|women||sweet, amber, fruity, warm spicy, powdery|raspberry|marshmallow|benzoin
145223|Le Male Collector Edition 2026|Jean Paul Gaultier|2026|men||lavender, aromatic, fresh spicy, vanilla, herbal|mint|lavender|vanilla
151400|Le Male Platinum|Jean Paul Gaultier|2026|men||green, aromatic, fresh spicy, lavender, herbal|lemon zest, salt|peppermint, mint, spearmint, lavender, sage, geranium|vanillin, ambrofix™
146416|Scandal Extase|Jean Paul Gaultier|2026|women||amber, warm spicy, vanilla, balsamic, fruity|apricot|benzoin|patchouli
146423|Scandal Pour Homme Extase|Jean Paul Gaultier|2026|men||citrus, caramel, musky, sweet, powdery|mandarin orange|caramel|musk
146574|Crécy|Parfums De Marly|2026|men||amber, woody, rose, iris, fruity|black currant, lavender|iris, rose|ambroxan, woody notes, benzoin
150750|Troubled Midnight|Prada|2026|unisex||sweet, patchouli, musky, warm spicy, amber|musk, incense|patchouli|dates
144107|Valentino Donna Born in Roma Rendez-Vous Ruby|Valentino|2026|women||fruity, white floral, sweet, vanilla, floral|strawberry|jasmine sambac|bourbon vanilla
144106|Valentino Born in Roma Rendez-Vous Ruby|Valentino|2026|men||sweet, fruity, lavender, aromatic, woody|raspberry, bergamot|lavender, gourmand accord, sage|woody notes, amber
150443|Terre d’Hermès Eau Absolue|Hermes|2027|men|Christine Nagel|woody, citrus, mineral, fresh spicy, aromatic|grapefruit|cedar|cedar, flint, mineral notes
143187|Ambrosia del Deserto|Gucci|2026|unisex|Nadège Le Garlantezec|sweet, fruity, rose, citrus, warm spicy|apricot, blood orange, angelica, cinnamon|rose, dates, immortelle, davana, pomarose|vanillin, patchouli, siam benzoin
149404|Mandarino Assoluto|Gucci|2026|unisex|Alberto Morillas|citrus, fruity, sweet, oud, woody|green mandarin|fig|agarwood (oud)
148785|Fame Pink|Paco Rabanne|2026|women|Alexandra Monet, Fabrice Pellegrin, Marie Salamagne|sweet, fruity, floral, musky, rose|raspberry, blackberry, pink pepper|peony, rose, violet|musk, cotton candy, ambrette (musk mallow), sandalwood
148787|Phantom Rock|Paco Rabanne|2026|men|Alexandra Carlin, Juliette Karagueuzoglou|aromatic, citrus, green, fresh spicy, lavender|lemon peel, bergamot, eucalyptus|rhubarb, lavender, geranium|sandalwood, vanilla
147888|Oud Montaigne Extrait|Paco Rabanne|2026|unisex|Fabrice Pellegrin|leather, oud, fruity, animalic, vanilla||leather, agarwood (oud), plum liquor, vanilla, patchouli|
149754|Idôle Berry Latte|Lancome|2026|women||fruity, rose, sweet, vanilla, lactonic|blackberry, raspberry|iris butter, may rose|bourbon vanilla, ube, milk
148932|Sauvage Special Reserve|Dior|2026|men|Francis Kurkdjian|woody, whiskey, warm spicy, fresh spicy, amber||whiskey, oak, spices, amber, calabrian bergamot, lavender, aromatic notes, pepper|
150432|Addict Vanilla Glow|Dior|2027|women|Francis Kurkdjian|vanilla, sweet, white floral, citrus, lactonic|candied lemon, orange|neroli, vanilla flower, jasmine|whipped cream, biscuit, shortcrust pastry, vanilla, tonka bean
149752|Dior Bohème|Dior|2026|unisex|Francis Kurkdjian|warm spicy, patchouli, woody, tropical, fruity||patchouli, passionfruit, saffron, mandarin orange|
143766|00:00|Byredo|2026|unisex|Fanny Bal|woody, musky, white floral, citrus, fresh spicy|bergamot, rosemary|gardenia, moss|white musk, akigalawood, georgywood
143757|Havana Tonka|Byredo|2026|unisex|Jérôme Epinette|amber, vanilla, sweet, musky, warm spicy|rum, pink pepper, bergamot|tobacco, white suede, cashmere wood, violet|tonka bean, benzoin, musk, skin, patchouli
145677|Yum Vanilla Cupcake 108|Kayali Fragrances|2026|unisex|Clement Gavarry, Gabriela Chelariu|sweet, vanilla, soft spicy, citrus, powdery|pink pepper, sugar, lemon, sprinkles|buttercream, sweet milk, caramel, coconut|vanilla, frosting, white amber
147248|Greenwood Getaway|Maison Martin Margiela|2026|unisex||woody, aromatic, fresh spicy, conifer, fresh||hinoki wood, balsam fir, georgywood, rosemary|
143094|Letter Never Sent|Maison Martin Margiela|2026|unisex||aromatic, woody, musky, powdery, animalic|ink|virginia cedar|white musk
144021|Primi Venti|Xerjoff|2026|unisex||white floral, fruity, sweet, vanilla, tuberose|black currant, blueberry, blackberry|white flowers, jasmine, cream, caramel, tuberose, iris|amber, white musk, patchouli, vanilla
144020|Nero70|Xerjoff|2026|unisex||citrus, fresh spicy, lavender, aromatic, vanilla|bergamot, orange, lemon|lavender, rose, neroli|vanilla, amber, musk
149008|Ubelia|Xerjoff|2026|unisex||floral, lactonic, powdery, vanilla, fresh|bergamot, ginger, pomarose, pink pepper|ube, milk, peony, mahonial, orris butter|madagascar vanilla, musk, virginia cedar
143093|Velvet Amber Sage|Dolce Gabbana|2026|unisex|Jordi Fernández|amber, aromatic, cinnamon, warm spicy, sweet|clary sage, praline, bergamot|cinnamon, tonka bean, green notes, juniper|amber, cedar, vanilla
148148|The One Elixir|Dolce Gabbana|2026|women|Quentin Bisch|white floral, sweet, fruity, amber, citrus|plum, mandarin orange, raspberry|jasmine sambac, orange blossom, patchouli|amber, vanilla
148149|The One For Men Elixir|Dolce Gabbana|2026|men|Alex Lee, Jean-Christophe Hérault|woody, warm spicy, aromatic, whiskey, smoky|cardamom, lemon|whiskey, oak, smoke, patchouli, davana, clary sage, guaiac wood|leather, amber, tonka bean
149313|Burberry Her Wisteria|Burberry|2026|women||fruity, musky, floral, sweet, fresh|blackberry, blueberry|wisteria, jasmine|musk
146409|Cashmere Embrace|Burberry|2026|unisex|Yann Vasnier, Nisrine Bouazzaoui Grillié|woody, powdery, fresh spicy, musky, warm spicy|cashmeran|ginger, vetiver|sandalwood
146408|Est. 1856|Burberry|2026|unisex|Florian Gallo|smoky, amber, woody, leather, balsamic|incense, longjing tea|cedar|leather
146410|Gabardine|Burberry|2026|unisex|Nisrine Bouazzaoui Grillié, Yann Vasnier|white floral, musky, woody, fresh, powdery|fabric|jasmine sambac|musk, cedar
146411|Garden Rain|Burberry|2026|unisex|Caroline Sabas|violet, powdery, woody, green, fresh|spearmint|violet|petrichor, driftwood
146412|Kensington Trench|Burberry|2026|unisex|Meabh McCurtin|vanilla, powdery, woody, musky, balsamic|cotton flower|cashmere wood|vanilla, rain notes
146413|Knight|Burberry|2026|unisex|Tanguy Guesnet|warm spicy, rose, oud, metallic, leather|berries|saffron, rose|white oud
146414|London|Burberry|2026|unisex|Mathieu Nardin|soft spicy, woody, sweet, patchouli, balsamic|licorice|orange marmalade, patchouli|white woods
146415|Open Skies|Burberry|2026|unisex|Violaine Collas|green, fresh, marine, salty, ozonic|sea notes, salt, mineral notes|ivy|vegetal notes, fir
147288|Effortless Patchouli|Hugo Boss|2026|unisex||patchouli, woody, marine, warm spicy, earthy||patchouli, sea notes|
147289|Uncompromising Lily|Hugo Boss|2026|unisex||white floral, soft spicy, animalic, green, aromatic||lily, sesame|
150269|Cheirosa 62 Vanillamaxxing|Sol De Janeiro|2026|women||sweet, vanilla, caramel, powdery, floral|vanilla sugar, musk|vanilla bean, white orchid|vanilla ice cream, caramel
148641|Black Opium Cream Rush|Yves Saint Laurent|2026|women||white floral, vanilla, sweet, citrus, lactonic|ginger, mandarin orange, pear|milk, orange blossom, jasmine|bourbon vanilla, caramel, coffee, benzoin, amberwood
150047|Libre Nude Couture|Yves Saint Laurent|2027|women||citrus, musky, white floral, fresh, amber|tangerine, aldehydes, pear|lavender, jasmine sambac, orange blossom, lily-of-the-valley, orris|ambroxan, ambrette (musk mallow), white musk, vanilla
146570|MYSLF MYLK|Yves Saint Laurent|2027|men||lactonic, woody, white floral, sweet, citrus|milk|orange blossom|aromatic notes, woodsy notes
150272|Y Silver|Yves Saint Laurent|2026|men||aromatic, fresh spicy, citrus, lavender, herbal|lemon, caviar, lime|geranium, lavender, clary sage|vanilla, madagascar vanilla
150271|Power of You Extremely|Giorgio Armani|2026|women||sweet, vanilla, tropical, caramel, fruity|passionfruit|vanilla absolute|caramel
149745|Good Girl Blush Delight|Carolina Herrera|2026|women||sweet, floral, vanilla, fruity, fresh|whipped cream, strawberry, bergamot|peony, rosyfolia, ylang-ylang|milkshake, vanilla, musk
150395|Bad Boy Green Addiction|Carolina Herrera|2026|men||lactonic, woody, lavender, aromatic, amber|lavender, clary sage, mandarin orange|milk, pistachio, coffee, cacao|amber, cashmere wood, vanilla
150101|L’Homme Idéal Vert d’Amande|Guerlain|2026|men|Delphine Jelk|cacao, almond, nutty, sweet, warm spicy|almond, pistachio, bergamot|cacao, rose, patchouli|chocolate, vanilla, woody notes, amber
147249|Myrrh & Oud|Jo Malone London|2026|unisex||amber, warm spicy, balsamic, sweet, oud||myrrh, tonka bean, incense, agarwood (oud), patchouli|
143501|Club de Nuit Intenso Fuego|Armaf|2026|unisex||citrus, fruity, aromatic, musky, woody|pineapple, grapefruit, black currant, mandarin orange, terebinth tree, bergamot, pink pepper, plum|solar flowers, lavender, geranium|cedar, white musk, ambrettolide, vanilla, patchouli, tonka bean, honey
144213|Club de Nuit Precieux II|Armaf|2026|unisex||warm spicy, woody, fresh spicy, aromatic, citrus|lavender, grapefruit, saffron, bergamot|cardamom, nutmeg, licorice, smoke|cedar, agarwood (oud), sandalwood, patchouli, amber, labdanum, caramel
146694|Club de Nuit Timeless|Armaf|2026|unisex|Jordi Fernández|fresh spicy, warm spicy, woody, amber, vanilla|nutmeg, black pepper, hazelnut, bergamot|olibanum, cinnamon, lavender, rose, rosyfolia|vanilla, leather, tobacco, sandalwood, akigalawood
151639|Club de Nuit Éternel Uomo|Armaf|2026|men||green, fruity, vanilla, powdery, sweet|lavender, apple, davana, green notes|damask rose, osmanthus, spicy notes, vanilla, cedar|vanilla absolute, tobacco, tonka bean, earthy notes, balsamic notes, powdery notes
151195|Holly Wood|Givenchy|2027|unisex||vanilla, amber, woody, powdery, sweet||vanilla, amber, patchouli, woody notes|
151785|Thé Lapsang|Giorgio Armani|2027|unisex||green, woody, smoky, musky, fresh|tea, lapsang souchong tea|cedar, smoke|musk
151621|Harry Potter and the Philosopher’s Stone|Roja Dove|2026|unisex||green, aromatic, woody, fresh spicy, citrus|bergamot, lemon, mandarin orange, basil, peppermint|jasmine, rose, violet, white flowers, immortelle, peach, tea|green leaves, galbanum, green pepper, black pepper, caraway, saffron, cedar, woody notes, vetiver, patchouli, papyrus, moss, amber, vanilla, tonka bean, leather
151615|Dope|Clive Christian|2026|unisex||amber, soft spicy, anis, warm spicy, aromatic|cannabis, star anise, bergamot, black currant, cinnamon|linen, cacao, coffee, rum|labdanum, myrrh, benzoin
151566|Rosae|Fragrance World|2026|unisex||citrus, powdery, musky, rose, white floral|bitter orange, raspberry, bergamot, sugar|rose, jasmine, violet|musk, vanilla, cedar
151399|Nomade Thé d’Égypte|Chloe|2027|women|Mathieu Nardin|citrus, musky, floral, aromatic, vanilla|green mandarin, hibiscus, bergamot, pink pepper|ambrette (musk mallow), neroli, iris|kyphi, tonka bean, musk
151198|Sì Smoky Flower|Giorgio Armani|2027|women||rose, fruity, floral, soft spicy, woody|black currant, nectar|rose|oud butter
151092|Mangue Carnal|Giorgio Armani|2026|unisex|Quentin Bisch|floral, tropical, rose, fruity, warm spicy||magnolia, rose water, mango, saffron, sandalwood, musk|
151091|Vaniglia Ambrosia|Acqua Di Parma|2026|unisex||vanilla, amber, woody, nutty, powdery|hazelnut, coconut, bergamot|sea salt, seaweed|tahitian vanilla, amber, virginia cedar
151090|Coach Floral Parfum|Coach|2026|women||floral, vanilla, fruity, sweet, fresh|strawberry, liquor, mandarin orange, lemon|blush, peony, flowers|madagascar vanilla, ambrofix™, patchouli
151075|Rose Yì|Guerlain|2027|unisex|Delphine Jelk|powdery, rose, musky, amber, iris|angelica, pear, pine|rose, iris, incense|patchouli, white musk, amber
150436|La Petite Robe Noire Cherry Parfum|Guerlain|2027|women|Delphine Jelk|cherry, sweet, fruity, nutty, rose|sour cherry, bergamot|cherry, raspberry, rose|vanilla, patchouli, white musk
150414|Anniversary 55|Sospiro Perfumes|2026|unisex||citrus, sweet, honey, tuberose, musky|bitter orange, caramel, orange|linden blossom, tuberose|amber, honey, musk
150291|212 Pistachio Baby|Carolina Herrera|2026|women||floral, musky, citrus, woody, vanilla|pistachio, bergamot|magnolia, ylang-ylang|musk, vanilla, tonka bean
150290|212 Miss Mallow|Carolina Herrera|2026|women||fruity, floral, sweet, rose, vanilla|black currant, mandarin orange, strawberry, gummy candies|peony, rose, whipped cream|musk, bourbon vanilla
150021|Scentasy ACAIII Bowl|Armaf|2026|unisex||fruity, sweet, vanilla, musky, powdery|black currant, ube, red apple, orange, strawberry|blueberry, raspberry, cupcake|vanilla, musk, amber, woody notes
150020|Waterfall|Armaf|2026|men||musky, powdery, citrus, warm spicy, floral|calabrian bergamot, aromatic notes, geranium, green notes|spicy notes, rose, powdery notes, floral notes|musk, guaiac wood, benzoin, peru balsam
150019|The Pride of Armaf Velmira|Armaf|2026|women||sweet, floral, fruity, amber, woody|bergamot, peach, orange, cherry, wild berries, plum, freesia, peony|rose, lily, jasmine, ylang-ylang, coriander|musk, coffee, amber, vanilla, incense, tonka bean, cedar
150018|Club de Nuit Untold Extrait de Parfum|Armaf|2026|unisex||white floral, animalic, floral, salty, balsamic|jasmine, saffron|ambergris, amberwood|cedar, fir resin
149749|L’Incendiaire 2026|Serge Lutens|2026|unisex||amber, woody, warm spicy, musky, metallic|saffron|labdanum|cedar
149734|Oro Toscano|Giardini Di Toscana|2026|unisex|Silvia Martinelli|powdery, vanilla, iris, earthy, musky|orris root|orris, vanilla absolute, heliotrope|ethyl vanillin, white musk, vetiver
149289|Joop! Berlin Parfum|Joop|1990|women|Michel Almairac|white floral, amber, woody, sweet, powdery|green notes, apple, tropical fruits, bergamot, plum, peach, caramel|karo-karounde, ylang-ylang, jasmine, rose, tuberose, heliotrope, carnation, lily-of-the-valley, iris, violet, orris root|thuja, amber, honey, musk, vanilla, benzoin, sandalwood, tonka bean, balsamic notes, white cedar extract
148933|Nox|Tiziana Terenzi|2026|unisex|Paolo Terenzi|amber, citrus, floral, warm spicy, sweet|orange, kumquat, mandarin orange, bergamot|amber, myrrh, magnolia, jasmine, rose, violet|benzoin, tonka bean, musk, oak, cedar, sandalwood
148297|Longing for Light|Imaginary Authors|2026|unisex|Josh Meyer|citrus, fresh||limoncello|
148040|Odyssey Pink Venom|Armaf|2026|women||vanilla, warm spicy, fruity, citrus, rose|lychee, grapefruit, rose|spicy notes, jasmine|vanilla, patchouli, sandalwood, earthy notes, vetiver
148037|Odyssey Diam|Armaf|2026|men||vanilla, woody, mineral, lavender, aromatic|mineral notes, grapefruit, salt, green notes|lavender, mint, cypress, coconut|vanilla caviar, cedar, patchouli, benzoin, moss
148036|Once Upon a Time in the Red Southwest|Ds Durga|2026|unisex|David Seth Moltz|aromatic, woody, tuberose, white floral, warm spicy|chili pepper|tuberose, cypress, pine|poplar, dirt
147758|Odéon Sunset|Memo Paris|2026|unisex|Alienor Massenet|sweet, woody, gourmand, caramel, warm spicy|candy apple, rose, hazelnut|caramel, patchouli|sandalwood, tonka bean, amberwood
147228|Coach Blossom|Coach|2012|unisex||white floral, musky, woody, floral, powdery|freesia, lychee, strawberry, mandarin orange|jasmine sambac, gardenia, lily-of-the-valley, tuberose, rose|musk, woody notes, praline, vanilla
147039|Armani Privé Jade|Giorgio Armani|2026|unisex|Marie Salamagne|floral, fresh, citrus, patchouli, rose|green mandarin|peony, spiranol|patchouli
147010|Odyssey Toro|Armaf|2026|unisex||fruity, citrus, fresh, sweet, musky|blood orange, apple, raspberry, pineapple, ice, grapefruit, sicilian lemon, mint|mint tea, lily, blue sage, jasmine|ambroxan, musk, vanilla, amber, peru balsam, patchouli
146729|Choco Late|Carner Barcelona|2026|unisex||sweet, nutty, cacao, woody, vanilla|hazelnut, milk, cream|cacao, chocolate, georgywood|bourbon vanilla, vetiver, musk
146528|Asad Polar|Lattafa Perfumes|2026|unisex|Paul Guerlain|fresh spicy, woody, fruity, aromatic, ozonic|violet leaf, nutmeg, artemisia, black currant, mandarin orange|pineapple, lavender, cashmeran|balsam fir, cedar, amber
146471|Falsafat|Lattafa Perfumes|2026|unisex|Jordi Fernández|warm spicy, aromatic, anis, soft spicy, lactonic|anise, cardamom, carrot seeds, cinnamon|saffron, milk, artemisia, lavender, davana|benzoin, vanilla, sandalwood, tobacco, vetiver, patchouli
146356|The Exclusive Parfum|Roja Dove|2026|unisex|Roja Dove|amber, warm spicy, citrus, powdery, floral|tangerine, mandarin orange, bergamot|rose, carnation, jasmine sambac, violet, champaca|amber, cacao, tonka bean, patchouli, iris, musk, black pepper, moss, labdanum, sandalwood, vanilla
145956|Fame Gummies Peachy Girl|Paco Rabanne|2026|women||woody, powdery, fruity, warm spicy, sweet|peach|chantilly cream|sandalwood
145954|Fame Gummies Marshmallow Baby|Paco Rabanne|2026|women||sweet, vanilla, fruity, powdery, rose|raspberry|marshmallow|vanilla
145952|Hacivat Arlecchino|Nishane|2026|unisex|Julien Rasquinet|woody, sweet, fruity, fresh, citrus|pineapple, limoncello|honey, cedar, patchouli, jasmine|vanilla, oakmoss, dry wood
145951|Hundred Silent Ways Amarena|Nishane|2026|unisex|Nathalie Lorson|white floral, almond, fruity, vanilla, cherry|tuberose, black cherry, mandarin orange, amaretto, peach|gardenia, jasmine, iris, almond|sandalwood, madagascar vanilla, vetiver, tonka bean
145873|Heavy Cream|Phlur|2026|unisex|Gil Clavien|vanilla, sweet, lactonic, white floral, coconut|milk mousse, vanilla, lemon|jasmine, orange blossom, white orchid, tiare|whipped cream, cream, coconut, musk, amberwood
145333|Imagine Guerlain by Kévin Germanier|Guerlain|2026|unisex|Thierry Wasser|citrus, amber, woody, warm spicy, white floral|orange blossom, orange|benzoin|sandalwood
145332|Les Récoltes Majeures La Rose|Dior|2026|women|Francis Kurkdjian|rose, floral, citrus||rose de grasse|
145331|Les Récoltes Majeures Le Jasmin|Dior|2026|women|Francis Kurkdjian|white floral, floral, fresh, animalic||jasmine|
145145|Pour Un Homme Renaissance|Caron|2026|men||aromatic, woody, lavender, fresh spicy, soft spicy|clary sage, lavender|oak, ambrofix™|barley, fir resin
147286|Eclettica Scultura|Bvlgari|2026|unisex|Yann Vasnier|vanilla, nutty, balsamic, citrus, warm spicy||chestnut, blood orange, vanilla absolute, cream|
144905|Addict Eau de Parfum 2026|Dior|2026|women||citrus, woody, white floral, vanilla, powdery|mandarin leaf, sicilian mandarin, orange blossom|jasmine sambac|bourbon vanilla, sandalwood
144086|Club De Nuit Bling Gold|Armaf|2026|women||white floral, vanilla, sweet, amber, coconut|coconut, peach, pink pepper, yuzu, neroli, bergamot, heliotrope|jasmine sambac, madagascar vanilla, caramel, orange blossom, milk|bourbon vanilla, peru balsam, tonka bean, amber, cashmeran, palo santo, white musk
143928|Khamrah Mira|Lattafa Perfumes|2026|women|Gaël Montero, Jordi Fernández|warm spicy, vanilla, fruity, sweet, white floral|red currant, mandarin orange, cinnamon|chestnut, orange blossom, rosyfolia, jasmine sambac|madagascar vanilla, cacao, musk, tonka bean, benzoin
143896|Fearless|Lattafa Perfumes|2026|men|Paul Guerlain|sweet, warm spicy, tropical, lavender, woody|passionfruit, grapefruit, juniper berries|lavender, cacao, cinnamon|cedar, tobacco, patchouli, benzoin
143848|Pacific Rock Swell|Goldfield Banks Australia|2026|unisex|Leonardo Lucheze, Takasago|aromatic, woody, fresh spicy, amber, warm spicy|clary sage, bergamot, cardamom|seaweed, balsam fir, geranium, labdanum, mimosa absolute|australian sandalwood, ambergris, ylang-ylang, patchouli
143756|Hazel Latte|Mancera|2026|unisex|Pierre Montale|nutty, woody, sweet, lactonic, amber|hazelnut, milk, pear|pecan|benzoin, sandalwood, cistus incanus
143755|Xplicit Poppy|Mancera|2026|unisex|Pierre Montale|balsamic, floral, woody, amber, citrus|grapefruit|poppy, patchouli, osmanthus|peru balsam, vetiver, agarwood (oud)
143163|Beyond Precious|Lattafa Perfumes|2026|women||white floral, vanilla, sweet, amber, musky|pear, bergamot, neroli|angelica, jasmine, orange blossom|vanilla, tonka bean, immortelle
143092|Tangerine & Honey|Jo Malone London|2026|unisex||sweet, citrus, tobacco, honey, fruity||tangerine, honey, tobacco leaf, cloves|
142971|So Amber|Montale|2016|unisex||rose, vanilla, fruity, sweet, woody|moroccan rose|sandalwood, saffron, ambergris|raspberry, vanilla, white musk
142893|Higher 2026|Dior|2026|men|Francis Kurkdjian|woody, fruity, sweet, musky, powdery||fruity notes, cedar, woody notes, musk|
142890|Dolce Vita 2026|Dior|2026|women|Francis Kurkdjian|vanilla, woody, fruity, powdery, sweet|peach|vanilla, rose|woody notes
142889|Dune 2026|Dior|2026|women|Francis Kurkdjian|woody, fruity, citrus, white floral, floral|black currant, mandarin orange|jasmine, rose|woody notes
142888|Jules 2026|Dior|2026|men|Francis Kurkdjian|woody, earthy, animalic, mossy, aromatic||moss, leather, lavender, cedar, woody notes, animal notes, vetiver, spicy notes, patchouli, sandalwood, tonka bean, amber|
149092|Acqua di Giò 2024|Giorgio Armani|2024|unisex||aromatic, amber, smoky, marine, balsamic|sea notes, bergamot|rosemary, clary sage|incense, patchouli`))
