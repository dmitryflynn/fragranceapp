import { Fragrance, Lineup } from './domain';
const tf = 'https://www.tomfordbeauty.com';
const mfk = 'https://www.franciskurkdjian.com';
const by = 'https://www.byredo.com';
const dip = 'https://www.diptyqueparis.com';
type Seed = [string,string,string,string,string[],string,string,string?];
// Original editorial summaries and illustrations. No third-party review database or imagery is copied.
// Key notes only: the seed does not claim a verified pyramid, perfumer or performance figure.
const seeds: Seed[] = [
 ['fabulous','Fucking Fabulous','Tom Ford','Leather',['Leather','Bitter almond','Clary sage','Tonka bean'],'A dark leather scent with an almond-soft edge.','#353943',tf+'/products/fucking-fabulous-eau-de-parfum'],
 ['oud-wood','Oud Wood','Tom Ford','Woody',['Oud','Sandalwood','Cardamom'],'Smooth woods with a dry, gently spiced character.','#786b61',tf+'/products/oud-wood-eau-de-parfum'],
 ['lost-cherry','Lost Cherry','Tom Ford','Fruity',['Cherry','Bitter almond','Tonka bean'],'Rich cherry and almond against a warm base.','#7c333e',tf+'/products/lost-cherry-eau-de-parfum'],
 ['tobacco-vanille','Tobacco Vanille','Tom Ford','Amber',['Tobacco','Vanilla','Cacao'],'Tobacco warmth balanced by a rounded vanilla sweetness.','#785b40',tf+'/products/tobacco-vanille-eau-de-parfum'],
 ['br540-edp','Baccarat Rouge 540','Maison Francis Kurkdjian','Amber',['Saffron','Jasmine','Cedar','Amber accord'],'An airy amber-and-wood impression with a luminous floral edge.','#a3504c',mfk],
 ['br540-extrait','Baccarat Rouge 540','Maison Francis Kurkdjian','Amber',['Bitter almond','Jasmine','Woody accord'],'A richer interpretation of the Baccarat Rouge signature.','#84373d',mfk],
 ['grand-soir','Grand Soir','Maison Francis Kurkdjian','Amber',['Labdanum','Benzoin','Vanilla'],'Resinous amber warmth with a soft vanilla finish.','#b08a49',mfk],
 ['gentle-fluidity','Gentle Fluidity Silver','Maison Francis Kurkdjian','Aromatic',['Juniper','Nutmeg','Musk'],'A cool aromatic character with a clean woody backbone.','#9ba6ac',mfk],
 ['aqua-universalis','Aqua Universalis','Maison Francis Kurkdjian','Citrus',['Bergamot','Lemon','White flowers','Musk'],'Bright citrus and a clean white-floral impression.','#bcc8a5',mfk],
 ['bal-afrique','Bal d’Afrique','Byredo','Woody',['Bergamot','Violet','Vetiver','Cedar'],'Bright florals and woods with a soft vetiver foundation.','#c8b981',by],
 ['mojave-ghost','Mojave Ghost','Byredo','Woody',['Ambrette','Magnolia','Sandalwood','Violet'],'Airy florals and soft woods with a musky texture.','#b8a893',by],
 ['blanche','Blanche','Byredo','Floral',['Aldehydes','Rose','Musk','Sandalwood'],'A clean fabric-like impression of florals and musk.','#bcc4ce',by],
 ['gypsy-water','Gypsy Water','Byredo','Woody',['Juniper','Incense','Pine','Vanilla'],'Aromatic woods with a light incense-and-vanilla finish.','#a4ad8c',by],
 ['philosykos','Philosykos','Diptyque','Green',['Fig leaf','Fig wood','Cedar'],'An exploration of the fig tree, from leafy green to dry wood.','#779177',dip],
 ['do-son','Do Son','Diptyque','Floral',['Tuberose','Orange blossom','Jasmine'],'White flowers centered on a lush tuberose impression.','#9eaaba',dip],
 ['tam-dao','Tam Dao','Diptyque','Woody',['Sandalwood','Cedar','Cypress'],'A quiet woody composition centered on sandalwood.','#ac906e',dip],
];
// MFK geometry comes from the 2026-11-20 reference-informed reconstruction set,
// one GLB per edition. The 58 mm width is the export's artist preview scale, not
// a measurement, and the reference-derived label artwork is deliberately not
// bundled, so these are reconstructions rather than packaging replicas.
const mfkModels: Record<string,string> = {
 'br540-edp':'mfk-br540-edp','br540-extrait':'mfk-br540-extrait','grand-soir':'mfk-grand-soir',
 'gentle-fluidity':'mfk-gentle-fluidity-silver','aqua-universalis':'mfk-aqua-universalis-edt',
};
// The reconstruction set holds 36 editions but only five have an editorial
// profile. The other 31 ship as model studies: the geometry, the size from the
// export manifest and the artist's juice tint are the only facts available, so
// notes, family, seasons and occasions are left empty rather than invented.
// `sourceStatus: 'study'` is what the UI keys off to say so.
type Study = [id: string, name: string, concentration: string, ml: number, color: string, model: string];
const mfkStudies: Study[] = [
 ['724','724','Eau de parfum',70,'#fff0b2','mfk-724'],
 ['a-la-rose','A la rose','Eau de parfum',70,'#fac2c4','mfk-a-la-rose'],
 ['absolue-matin','Absolue Pour le Matin','Eau de parfum',70,'#fff0b2','mfk-absolue-matin'],
 ['absolue-soir','Absolue Pour le Soir','Eau de parfum',70,'#ff9e06','mfk-absolue-soir'],
 ['amyris-femme-edp','Amyris femme','Eau de parfum',70,'#fff0b2','mfk-amyris-femme-edp'],
 ['amyris-femme-extrait','Amyris femme','Extrait de parfum',70,'#fff0b2','mfk-amyris-femme-extrait'],
 ['amyris-homme-edt','Amyris homme','Eau de toilette',70,'#fff0b2','mfk-amyris-homme-edt'],
 ['amyris-homme-extrait','Amyris homme','Extrait de parfum',70,'#fff0b2','mfk-amyris-homme-extrait'],
 ['apom','APOM','Eau de parfum',70,'#fff0b2','mfk-apom'],
 ['aqua-celestia','Aqua Celestia Cologne forte','Eau de parfum',70,'#fff0b2','mfk-aqua-celestia'],
 ['aqua-media','Aqua Media Cologne forte','Eau de parfum',70,'#fff0b2','mfk-aqua-media'],
 ['aqua-universalis-cologne-forte','Aqua Universalis Cologne forte','Eau de parfum',70,'#fff0b2','mfk-aqua-universalis-cologne-forte'],
 ['aqua-vitae','Aqua Vitae Cologne forte','Eau de parfum',70,'#fff0b2','mfk-aqua-vitae'],
 ['cologne-matin','Cologne Pour le Matin','Eau de cologne',200,'#fff0b2','mfk-cologne-matin'],
 ['cologne-soir','Cologne Pour le Soir','Eau de cologne',200,'#ff9e06','mfk-cologne-soir'],
 ['feminin-pluriel','feminin Pluriel','Eau de parfum',70,'#fff0b2','mfk-feminin-pluriel'],
 ['gentle-fluidity-gold','gentle Fluidity Gold','Eau de parfum',70,'#fff0b2','mfk-gentle-fluidity-gold'],
 ['kurky','Kurky','Eau de parfum',70,'#fff0b2','mfk-kurky'],
 ['l-eau-a-la-rose',"l'eau A la rose",'Eau de toilette',70,'#fac2c4','mfk-l-eau-a-la-rose'],
 ['l-homme-a-la-rose','l Homme A la rose','Eau de parfum',70,'#fff0b2','mfk-l-homme-a-la-rose'],
 ['le-beau-parfum','Le Beau Parfum','Eau de parfum',70,'#fff0b2','mfk-le-beau-parfum'],
 ['masculin-pluriel','masculin Pluriel','Eau de toilette',70,'#fff0b2','mfk-masculin-pluriel'],
 ['oud','OUD','Eau de parfum',70,'#fff0b2','mfk-oud'],
 ['oud-extrait','OUD','Extrait de parfum',70,'#fff0b2','mfk-oud-extrait'],
 ['oud-satin','OUD satin mood','Eau de parfum',70,'#fff0b2','mfk-oud-satin'],
 ['oud-satin-extrait','OUD satin mood','Extrait de parfum',70,'#fff0b2','mfk-oud-satin-extrait'],
 ['oud-silk','OUD silk mood','Eau de parfum',70,'#fff0b2','mfk-oud-silk'],
 ['oud-silk-extrait','OUD silk mood','Extrait de parfum',70,'#fff0b2','mfk-oud-silk-extrait'],
 ['oud-velvet','OUD velvet mood','Extrait de parfum',70,'#fff0b2','mfk-oud-velvet'],
 ['petit-matin','Petit Matin','Eau de parfum',70,'#fff0b2','mfk-petit-matin'],
 ['reflets-d-ambre',"Reflets d'ambre",'Eau de parfum',70,'#ffbf0a','mfk-reflets-d-ambre'],
];
const studySummary = 'Model study. This edition ships as a 3D reconstruction; notes, scent family and performance are not recorded here.';
const studyCatalog: Fragrance[] = mfkStudies.map(([id,name,concentration,ml,color,model]): Fragrance => ({
 id,name,brand:'Maison Francis Kurkdjian',concentration,summary:studySummary,family:'',notes:[],noteStructure:'key',
 sizes:[ml],color,source:mfk,sourceStatus:'study',model,
 packaging:'Reference-informed 3D reconstruction • preview scale, real dimensions unmeasured',
 seasons:[],occasions:[],
}));
export const catalog: Fragrance[] = [...studyCatalog,...seeds.map(([id,name,brand,family,notes,summary,color,source]):Fragrance => {
 const model = id === 'fabulous' ? 'fabulous' : mfkModels[id];
 const isMfk = !!mfkModels[id];
 return {
 id,name,brand,family,notes,summary,color,source: source!, concentration: id === 'br540-extrait' ? 'Extrait de parfum' : id === 'aqua-universalis' ? 'Eau de toilette' : 'Eau de parfum',
 noteStructure:'key', sizes: brand==='Maison Francis Kurkdjian' ? [35,70,200] : brand==='Diptyque' ? [75] : [50,100],
   sourceStatus: 'editorial', packaging: isMfk ? 'Reference-informed 3D reconstruction • preview scale, real dimensions unmeasured' : 'Generated illustration • real packaging not depicted',
 seasons: family==='Citrus'||family==='Green' ? ['Spring','Summer'] : family==='Amber'||family==='Leather' ? ['Autumn','Winter'] : ['Year-round'],
 occasions: family==='Amber'||family==='Leather' ? ['Evenings','Personal time'] : ['Everyday','Personal time'],
 ...(model ? {model} : {}),
 };
})];
export const lineups: Lineup[] = [
 {id:'mfk-study-2026-11',brand:'Maison Francis Kurkdjian',title:'MFK discovery edit',date:'2026-11-01',ids:['br540-edp','br540-extrait','grand-soir','gentle-fluidity','aqua-universalis']},
 {id:'tf-study-2026-11',brand:'Tom Ford',title:'Tom Ford discovery edit',date:'2026-11-01',ids:['fabulous','oud-wood','lost-cherry','tobacco-vanille']},
 {id:'by-study-2026-11',brand:'Byredo',title:'Byredo discovery edit',date:'2026-11-01',ids:['bal-afrique','mojave-ghost','blanche','gypsy-water']},
 {id:'dip-study-2026-11',brand:'Diptyque',title:'Diptyque discovery edit',date:'2026-11-01',ids:['philosykos','do-son','tam-dao']},
];
export const noteGuide: Record<string,string> = {
 'Oud':'A deep woody impression, often described as resinous, smoky or earthy.',
 'Vetiver':'An earthy, dry grass-root character that can feel woody or smoky.',
 'Amber accord':'A constructed impression of warm, resinous sweetness; not a single ingredient.',
 'Benzoin':'A balsamic resin impression with soft vanilla-like warmth.',
 'Labdanum':'A resinous, ambery character that can feel leathery.',
 'Musk':'A family of soft, skin-like or clean impressions, rather than one smell.',
 'Aldehydes':'A varied family of materials; in perfume they can suggest sparkling, clean or soapy effects.',
 'Tonka bean':'A warm, almond-and-hay-like impression, often associated with sweetness.',
 'Ambrette':'A soft botanical musk character with subtly fruity facets.',
 'Sandalwood':'Smooth, creamy woods; its expression varies across compositions.',
 'Clary sage':'An aromatic herbal impression, sometimes tea-like or softly musky.',
};
