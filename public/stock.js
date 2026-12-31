// Which scents someone can realistically find in a shop. This is KOLONE's own
// editorial list. It contains no votes, ratings or sales data, so it survives a
// change of catalog. When a store feed arrives, replace shopEase() with stock data.
//
// Loaded by the page, the offline search worker and the server.

// Setup shows these first. The order alternates families and audiences, so even
// the first few answers say something useful. [catalog id, name, house, audience]
const familiarScents=[
 ["31861","Sauvage","Dior","men"],
 ["611","Coco Mademoiselle","Chanel","women"],
 ["33519","Baccarat Rouge 540","Maison Francis Kurkdjian","unisex"],
 ["9099","Bleu De Chanel","Chanel","men"],
 ["25324","Black Opium","Yves Saint Laurent","women"],
 ["9828","Aventus","Creed","men"],
 ["10131","Another 13","Le Labo","unisex"],
 ["410","Acqua Di Gio","Giorgio Armani","men"],
 ["14982","La Vie Est Belle","Lancome","women"],
 ["1825","Tobacco Vanille","Tom Ford","unisex"],
 ["485","Light Blue","Dolce Gabbana","women"],
 ["430","Le Male","Jean Paul Gaultier","men"],
 ["223","Miss Dior","Dior","women"],
 ["75805","Khamrah","Lattafa Perfumes","unisex"],
 ["17","Terre d’Hermès","Hermes","men"],
 ["50384","Cloud","Ariana Grande","women"],
 ["1849","Tuscan Leather","Tom Ford","unisex"],
 ["43871","Delina","Parfums De Marly","women"],
 ["3747","1 Million","Paco Rabanne","men"],
 ["1361","Daisy","Marc Jacobs","women"],
 ["16657","Eros","Versace","men"],
 ["39681","Good Girl","Carolina Herrera","women"],
 ["1018","Black Orchid","Tom Ford","women"],
 ["507","Cool Water","Davidoff","men"],
 ["210","J’Adore","Dior","women"],
 ["13857","Spicebomb","Viktor Rolf","men"],
 ["1460","Flowerbomb","Viktor Rolf","women"],
 ["1834","Encre Noire","Lalique","men"],
 ["56077","Libre","Yves Saint Laurent","women"],
 ["50757","Y Eau De Parfum","Yves Saint Laurent","men"],
 ["704","Angel","Mugler","women"],
 ["3575","Gypsy Water","Byredo","unisex"],
 ["632","Bright Crystal","Versace","women"],
 ["34696","Club De Nuit Intense Man","Armaf","men"],
 ["6501","Do Son Eau De Toilette","Diptyque","women"],
 ["74041","Wood Sage Sea Salt Cologne","Jo Malone London","unisex"],
]
// Other scents most department stores, chains or big online shops carry.
const stapleScents=[
 ["610","Chance Eau De Toilette","Chanel"],
 ["8069","Chance Eau Tendre","Chanel"],
 ["40069","Chanel No 5 Eau De Parfum","Chanel"],
 ["607","Allure Homme Sport","Chanel"],
 ["43718","Gabrielle","Chanel"],
 ["613","Egoiste","Chanel"],
 ["616","Antaeus","Chanel"],
 ["68415","Sauvage Elixir","Dior"],
 ["13016","Dior Homme Intense 2011","Dior"],
 ["13015","Dior Homme","Dior"],
 ["228","Fahrenheit","Dior"],
 ["219","Hypnotic Poison","Dior"],
 ["218","Poison","Dior"],
 ["51285","Joy By Dior","Dior"],
 ["53","Shalimar Eau De Parfum","Guerlain"],
 ["43297","Mon Guerlain","Guerlain"],
 ["69","Vetiver","Guerlain"],
 ["25780","L’Homme Ideal","Guerlain"],
 ["14681","La Petite Robe Noire","Guerlain"],
 ["2060","Aqua Allegoria Mandarine Basilic","Guerlain"],
 ["38914","Mon Paris","Yves Saint Laurent"],
 ["5521","La Nuit De L’Homme","Yves Saint Laurent"],
 ["734","L’Homme","Yves Saint Laurent"],
 ["93","Opium 1977","Yves Saint Laurent"],
 ["735","Kouros","Yves Saint Laurent"],
 ["84094","Myslf Eau De Parfum","Yves Saint Laurent"],
 ["29727","Acqua Di Gio Profumo","Giorgio Armani"],
 ["18453","Si","Giorgio Armani"],
 ["62036","My Way","Giorgio Armani"],
 ["412","Armani Code","Giorgio Armani"],
 ["45258","Emporio Armani Stronger With You","Giorgio Armani"],
 ["51411","Lost Cherry","Tom Ford"],
 ["12192","Neroli Portofino","Tom Ford"],
 ["50239","Ombre Leather 2018","Tom Ford"],
 ["6697","Grey Vetiver","Tom Ford"],
 ["29675","Noir Extreme","Tom Ford"],
 ["34893","Soleil Blanc","Tom Ford"],
 ["46513","Fucking Fabulous","Tom Ford"],
 ["62707","Bitter Peach","Tom Ford"],
 ["474","Green Irish Tweed","Creed"],
 ["472","Silver Mountain Water","Creed"],
 ["899","Virgin Island Water","Creed"],
 ["466","Millesime Imperial","Creed"],
 ["41698","Viking","Creed"],
 ["4262","Love In White","Creed"],
 ["40031","Versace Pour Homme Dylan Blue","Versace"],
 ["2318","Versace Pour Homme","Versace"],
 ["631","Crystal Noir","Versace"],
 ["62966","Versace Pour Femme Dylan Turquoise","Versace"],
 ["698","The One","Dolce Gabbana"],
 ["2056","The One For Men","Dolce Gabbana"],
 ["56358","K By Dolce & Gabbana","Dolce Gabbana"],
 ["1068","Light Blue Pour Homme","Dolce Gabbana"],
 ["44894","Gucci Bloom","Gucci"],
 ["11037","Guilty Pour Homme","Gucci"],
 ["68578","Flora Gorgeous Gardenia","Gucci"],
 ["686","Gucci Rush","Gucci"],
 ["9677","Gucci Guilty","Gucci"],
 ["43402","Luna Rossa Carbon","Prada"],
 ["12426","Prada Candy","Prada"],
 ["75668","Prada Paradoxe","Prada"],
 ["39029","Prada L’Homme","Prada"],
 ["1795","Infusion d’Iris","Prada"],
 ["51694","Burberry Her","Burberry"],
 ["819","Burberry Brit","Burberry"],
 ["68627","Hero","Burberry"],
 ["276","CK One","Calvin Klein"],
 ["257","Eternity","Calvin Klein"],
 ["253","Euphoria","Calvin Klein"],
 ["248","Obsession","Calvin Klein"],
 ["48476","Gentleman Eau De Parfum","Givenchy"],
 ["51488","L’Interdit Eau De Parfum","Givenchy"],
 ["172","Tresor","Lancome"],
 ["55795","Idole","Lancome"],
 ["184","Miracle","Lancome"],
 ["170","Hypnose","Lancome"],
 ["536","Pleasures","Estee Lauder"],
 ["528","Beautiful","Estee Lauder"],
 ["371","Aromatics Elixir","Clinique"],
 ["372","Clinique Happy","Clinique"],
 ["18","Un Jardin Sur Le Nil","Hermes"],
 ["46145","Twilly d’Hermès","Hermes"],
 ["152","Omnia Crystalline","Bvlgari"],
 ["26358","Bvlgari Man In Black","Bvlgari"],
 ["153","Aqva Pour Homme","Bvlgari"],
 ["45651","Scandal","Jean Paul Gaultier"],
 ["30947","Ultra Male","Jean Paul Gaultier"],
 ["61856","Le Male Le Parfum","Jean Paul Gaultier"],
 ["55785","Le Beau","Jean Paul Gaultier"],
 ["55786","La Belle","Jean Paul Gaultier"],
 ["9045","Lady Million","Paco Rabanne"],
 ["18471","Invictus","Paco Rabanne"],
 ["68226","Phantom","Paco Rabanne"],
 ["74962","Fame","Paco Rabanne"],
 ["31666","Olympea","Paco Rabanne"],
 ["10126","212 VIP","Carolina Herrera"],
 ["55449","Bad Boy","Carolina Herrera"],
 ["23317","Bonbon","Viktor Rolf"],
 ["55805","Valentino Donna Born In Roma","Valentino"],
 ["55963","Valentino Uomo Born In Roma","Valentino"],
 ["19558","Valentino Uomo","Valentino"],
 ["209","Narciso Rodriguez For Her","Narciso Rodriguez"],
 ["62021","Perfect","Marc Jacobs"],
 ["43304","Jimmy Choo Man Ice","Jimmy Choo"],
 ["45343","Coach For Men","Coach"],
 ["383","Boss Bottled","Hugo Boss"],
 ["52002","Explorer","Montblanc"],
 ["11784","Legend","Montblanc"],
 ["720","L’Eau d’Issey","Issey Miyake"],
 ["721","L’Eau d’Issey Pour Homme","Issey Miyake"],
 ["72","Flower By Kenzo","Kenzo"],
 ["707","Alien","Mugler"],
 ["705","A Men","Mugler"],
 ["1733","Chloe Eau De Parfum","Chloe"],
 ["48434","Nomade","Chloe"],
 ["66826","The Most Wanted","Azzaro"],
 ["38686","Wanted","Azzaro"],
 ["307","Declaration","Cartier"],
 ["913","Nautica Voyage","Nautica"],
 ["4410","Viva La Juicy","Juicy Couture"],
 ["83","Green Tea","Elizabeth Arden"],
 ["70052","Eilish","Billie Eilish"],
 ["5585","Lime Basil Mandarin","Jo Malone London"],
 ["10314","English Pear Freesia","Jo Malone London"],
 ["18767","Peony Blush Suede","Jo Malone London"],
 ["42027","Myrrh Tonka","Jo Malone London"],
 ["6458","Bal d’Afrique","Byredo"],
 ["27040","Mojave Ghost","Byredo"],
 ["6686","Blanche","Byredo"],
 ["43324","Bibliotheque","Byredo"],
 ["3678","Rose 31","Le Labo"],
 ["31872","The Noir 29","Le Labo"],
 ["3865","Philosykos","Diptyque"],
 ["3956","Tam Dao Eau De Toilette","Diptyque"],
 ["65738","Orpheon Eau De Parfum","Diptyque"],
 ["14214","Eau Rose","Diptyque"],
 ["40816","Grand Soir","Maison Francis Kurkdjian"],
 ["53400","Gentle Fluidity Silver","Maison Francis Kurkdjian"],
 ["12710","Aqua Universalis Forte","Maison Francis Kurkdjian"],
 ["30352","Oud Satin Mood","Maison Francis Kurkdjian"],
 ["31623","By The Fireplace","Maison Martin Margiela"],
 ["20541","Jazz Club","Maison Martin Margiela"],
 ["20542","Lazy Sunday Morning","Maison Martin Margiela"],
 ["15261","Beach Walk","Maison Martin Margiela"],
 ["39314","Layton","Parfums De Marly"],
 ["16939","Herod","Parfums De Marly"],
 ["16938","Pegasus","Parfums De Marly"],
 ["51037","Percival","Parfums De Marly"],
 ["53641","Oud For Greatness","Initio Parfums Prives"],
 ["50351","Rehab","Initio Parfums Prives"],
 ["62615","Angels’ Share","By Kilian"],
 ["4322","Love Don’t Be Shy","By Kilian"],
 ["15924","Good Girl Gone Bad","By Kilian"],
 ["54885","Instant Crush","Mancera"],
 ["15211","Cedrat Boise","Mancera"],
 ["46663","Red Tobacco","Mancera"],
 ["18021","Intense Cafe","Montale"],
 ["57384","Arabians Tonka","Montale"],
 ["30529","XJ 1861 Naxos","Xerjoff"],
 ["55157","Erba Pura","Xerjoff"],
 ["15294","Interlude Man","Amouage"],
 ["920","Reflection Man","Amouage"],
 ["44174","Hacivat","Nishane"],
 ["54785","Ani","Nishane"],
 ["1684","Colonia Intensa","Acqua Di Parma"],
 ["1687","Acqua Di Parma Blu Mediterraneo Fico Di Amalfi","Acqua Di Parma"],
 ["31396","Halfeti","Penhaligon S"],
 ["72665","Missing Person","Phlur"],
 ["72821","Asad","Lattafa Perfumes"],
 ["76880","Yara","Lattafa Perfumes"],
 ["64948","Bade E Al Oud Oud For Glory","Lattafa Perfumes"],
 ["70465","Fakhar Black","Lattafa Perfumes"],
 ["93628","Eclaire","Lattafa Perfumes"],
 ["67996","Qaed Al Fursan","Lattafa Perfumes"],
 ["63062","Ana Abiyedh Rouge","Lattafa Perfumes"],
 ["64104","Club De Nuit Milestone","Armaf"],
 ["64105","Club De Nuit Sillage","Armaf"],
 ["65414","9PM","Afnan"],
 ["68271","Supremacy Not Only Intense","Afnan"],
 ["46890","Hawas For Him","Rasasi"],
 ["51816","Amber Oud Gold Edition","Al Haramain Perfumes"],
 ["40405","L’Aventure","Al Haramain Perfumes"],
 ["51589","Toy 2","Moschino"],
 ["55858","Toy Boy","Moschino"],
 ["12258","Le Parfum","Elie Saab"],
 ["13639","Signorina","Salvatore Ferragamo"],
 ["5534","Artisan","John Varvatos"],
 ["6314","Tommy","Tommy Hilfiger"],
 ["4849","Amazing Grace","Philosophy"],
 ["31468","Miu Miu","Miu Miu"],
 ["1251","Joop Homme","Joop"],
 ["60095","Sol Cheirosa 62 Eau De Parfum","Sol De Janeiro"],
 ["10464","Portrait Of A Lady","Frederic Malle"],
 ["1801","Musc Ravageur","Frederic Malle"],
 ["1024","Carnal Flower","Frederic Malle"],
 ["4774","Vetiver Extraordinaire","Frederic Malle"],
 ["46895","Hwyl","Aesop"],
 ["90273","Delilah","Maison Alhambra"],
 ["3508","Fierce","Abercrombie Fitch"],
 ["975","Pink Sugar","Aquolina"],
 ["2299","Fracas","Robert Piguet"],
 ["78740","Valentino Uomo Born In Roma Intense","Valentino"],
 ["10190","Bombshell","Victoria S Secret"],
 ["570","Hugo","Hugo Boss"],
 ["6472","Black Afgano","Nasomatto"],
 ["31383","African Leather","Memo Paris"],
 ["12201","Santal 33","Le Labo"],
 ["1826","Oud Wood","Tom Ford"],
 ["49755","Ombre Nomade","Louis Vuitton"],
 ["53947","Afternoon Swim","Louis Vuitton"],
 ["30499","Spicebomb Extreme","Viktor Rolf"],
 ["65147","H24","Hermes"],
 ["2762","Chergui","Serge Lutens"],
 ["1197","Polo Black","Ralph Lauren"],
 ["60035","1 Million Parfum","Paco Rabanne"],
 ["10296","Not A Perfume","Juliette Has A Gun"],
 ["63079","Cheirosa ’71","Sol De Janeiro"],
 ["42260","Side Effect","Initio Parfums Prives"],
]
// Houses with steady, wide distribution. Only their recent releases count as easy
// to find, because older flankers are often discontinued. Houses that release
// dozens of scents a year are left out, so only their hits above count.
const wideHouses=new Set(["Abercrombie Fitch","Acqua Di Parma","Aesop","Alfred Dunhill","Amouage","Ariana Grande","Atelier Cologne","Azzaro","Balenciaga","Bath Body Works","Bentley","Billie Eilish","Bond No 9","Bottega Veneta","Boy Smells","Burberry","Bvlgari","By Kilian","Byredo","Cacharel","Calvin Klein","Carolina Herrera","Cartier","Cerruti","Chanel","Chloe","Clean","Clinique","Coach","Commodity","Creed","Davidoff","Diesel","Dior","Diptyque","Dolce Gabbana","Dossier","Ds Durga","Dsquared2","Elie Saab","Elizabeth Arden","Escentric Molecules","Estee Lauder","Etro","Ex Nihilo","Floris","Frederic Malle","Giorgio Armani","Givenchy","Glossier","Gucci","Guerlain","Hermes","Houbigant","Hugo Boss","Initio Parfums Prives","Issey Miyake","Jean Patou","Jean Paul Gaultier","Jimmy Choo","Jo Malone London","John Varvatos","Joop","Juicy Couture","Juliette Has A Gun","Kate Spade","Kenzo","L Occitane En Provence","Lacoste Fragrances","Lalique","Lancome","Le Labo","Loewe","Maison Crivelli","Maison Francis Kurkdjian","Maison Martin Margiela","Mancera","Marc Jacobs","Memo Paris","Michael Kors","Missoni","Miu Miu","Molton Brown","Montale","Montblanc","Moschino","Mugler","Narciso Rodriguez","Nautica","Nest","Nishane","Oscar De La Renta","Paco Rabanne","Parfums De Marly","Penhaligon S","Philosophy","Phlur","Prada","Ralph Lauren","Roja Dove","Salvatore Ferragamo","Serge Lutens","Shiseido","Skylar","Sol De Janeiro","Tiffany","Tiziana Terenzi","Tom Ford","Tommy Hilfiger","Tory Burch","Trish McEvoy","Trussardi","Valentino","Van Cleef Arpels","Versace","Victoria S Secret","Viktor Rolf","Vilhelm Parfumerie","Vince Camuto","Xerjoff","Yves Saint Laurent"])
const stapleIds=new Set([...familiarScents,...stapleScents].map(x=>x[0]))
// Supermarket, drugstore and catalog brands. Nothing is wrong with them, and they still
// come up in search. They only step back in suggestions, unless someone owns one.
const everydayHouses=new Set(["Adidas","Amway","Avon","Axe","Body Fantasies","Faberlic","Farmasi","H M","Impulse","Jafra","Lidl","Marks Spencer","Mary Kay","Mercadona","Next","Nivea","Old Spice","Oriflame","Playboy","Pull Bear"])
// Roughly what a full bottle from a brand costs new in the US. KOLONE's own estimate from
// general knowledge, not a store's price, and one brand can sell cheaper and dearer lines.
// 1 is under $60, 2 is $60 to $130, 3 is $130 to $230, 4 is more. Unknown brands say nothing.
const priceLevels=new Map(Object.entries({1:"Adidas|Afnan|Ajmal|Al Haramain Perfumes|Al Wataniah|Antonio Banderas|Arabiyat|Ard Al Zaafaran|Armaf|Avon|Axe|Bath Body Works|Benetton|Body Fantasies|Dossier|Elizabeth Arden|Eudora|Faberlic|Fragrance World|Guess|Gulf Orchid|H M|Jeanne Arthes|Joop|Khadlaj Perfumes|La Rive|Lattafa Perfumes|Lidl|Maison Alhambra|Mary Kay|Massimo Dutti|Mexx|Milton Lloyd|Natura|Nautica|Nivea|O Boticario|Oakcha|Old Spice|Oriflame|Paris Corner|Paris Elysees|Perry Ellis|Playboy|Police|Pull Bear|Rasasi|Riiffs Perfumes|Swiss Arabian|The Body Shop|Ulric De Varens|Yves Rocher|Zara|Zimaya",
 2:"Abercrombie Fitch|Ariana Grande|Azzaro|Bentley|Billie Eilish|Burberry|Cacharel|Calvin Klein|Carolina Herrera|Clean|Clinique|Coach|Davidoff|Diesel|Dolce Gabbana|Donna Karan|Dsquared2|Elie Saab|Escada|Estee Lauder|Hugo Boss|Issey Miyake|Jean Paul Gaultier|Jil Sander|Jimmy Choo|John Varvatos|Juicy Couture|Kate Spade|Kenzo|Lacoste Fragrances|Lalique|Lanvin|Lolita Lempicka|Marc Jacobs|Mercedes Benz|Michael Kors|Montblanc|Moschino|Mugler|Narciso Rodriguez|Nina Ricci|Oscar De La Renta|Paco Rabanne|Philosophy|Phlur|Ralph Lauren|Roberto Cavalli|Rochas|Salvatore Ferragamo|Skylar|Sol De Janeiro|Tommy Hilfiger|Tory Burch|Trussardi|Versace|Victoria S Secret|We Pink",
 3:"Acqua Di Parma|Balenciaga|Bottega Veneta|Bvlgari|Cartier|Chanel|Chloe|Comme Des Garcons|Dior|Diptyque|Escentric Molecules|Giorgio Armani|Givenchy|Gucci|Guerlain|Hermes|Jo Malone London|Juliette Has A Gun|L Artisan Parfumeur|Lancome|Loewe|Maison Martin Margiela|Mancera|Miller Harris|Miu Miu|Molton Brown|Montale|Prada|Serge Lutens|Tiffany|Valentino|Van Cleef Arpels|Viktor Rolf|Yves Saint Laurent|Zoologist Perfumes",
 4:"Amouage|Areej Le Dore|Boadicea The Victorious|Bond No 9|Bortnikoff|By Kilian|Byredo|Clive Christian|Creed|Ex Nihilo|Frederic Malle|Fueguia 1833|House Of Sillage|Initio Parfums Prives|Le Labo|Maison Crivelli|Maison Francis Kurkdjian|Memo Paris|Nishane|Ormonde Jayne|Parfums De Marly|Penhaligon S|Roja Dove|Sospiro Perfumes|Tiziana Terenzi|Tom Ford|Xerjoff"}).flatMap(([level,names])=>names.split('|').map(name=>[name,Number(level)])))
const priceLevel=r=>priceLevels.get(r[1])||0
// Short runs are hard to find even from a big house.
const shortRun=/\b(limited|edition|collector|exclusive|exclusif|holiday|anniversary|vintage|reserve|discontinued)\b/i
// The same scent as a mist, soap or lotion. Search finds these. Nobody is told to buy one.
const sideProduct=/\b(hair (mist|perfume)|body (mist|spray|lotion|cream|milk|oil)|deodorant|after ?shave|shower gel|soap|solid perfume|candle)\b/i
// The most someone usually spends, from what is on their shelf. It takes three bottles with a
// known price, and one splurge doesn't count, so the second dearest decides. 0 is unknown.
function usualPrice(list){
 const levels=list.map(priceLevel).filter(Boolean).sort((a,b)=>b-a)
 return levels.length<3?0:levels[1]
}
// Points off for costing more than that. Less is never a problem.
const pricePenalty=(r,usual)=>usual?6*Math.max(0,priceLevel(r)-usual):0
// 2 = well known, 1 = recent and widely stocked, 0 = takes some hunting.
function shopEase(r){
 if(stapleIds.has(r[8]))return 2
 return wideHouses.has(r[1])&&Number(r[2])>=2018&&!shortRun.test(r[0])?1:0
}

// Scents people often compare with each other. Note lists alone rarely show this,
// so Similar puts these first. Each line is one group, by catalog id. This says
// they smell alike to many people, not that the houses are connected.
const comparedGroups=[
 ["9828","34696","52002","15211","40405"], // Aventus, Club De Nuit Intense Man, Explorer, Cedrat Boise, L Aventure
 ["33519","50384","63062","54885"], // Baccarat Rouge 540, Cloud, Ana Abiyedh Rouge, Instant Crush
 ["472","64105"], // Silver Mountain Water, Club De Nuit Sillage
 ["466","64104"], // Millesime Imperial, Club De Nuit Milestone
 ["474","507"], // Green Irish Tweed, Cool Water
 ["62615","75805"], // Angels Share, Khamrah
 ["43871","90273"], // Delina, Delilah
 ["68415","72821"], // Sauvage Elixir, Asad
 ["51411","79944"], // Lost Cherry, Lovely Cherie
 ["53641","64948"], // Oud For Greatness, Bade E Al Oud Oud For Glory
 ["30947","65414"], // Ultra Male, 9Pm
 ["55157","51816"], // Erba Pura, Amber Oud Gold Edition
 ["50757","70465"], // Y Eau De Parfum, Fakhar Black
 ["64757","93628"], // Bianco Latte, Eclaire
 ["9099","78475"], // Bleu De Chanel, Club De Nuit Blue Iconic
 ["44174","68271"], // Hacivat, Supremacy Not Only Intense
 ["39314","70748"], // Layton, Detour Noir
]
const comparedWith=id=>comparedGroups.filter(g=>g.includes(id)).flat().filter(x=>x!==id)
