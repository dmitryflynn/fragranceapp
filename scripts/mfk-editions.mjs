/**
 * The 36 editions in the supplied MFK reconstruction library.
 *
 * Three names per edition:
 *   id       catalog id in src/catalog.ts (the app's stable key)
 *   key      bundled model key in assets/models/manifest.json
 *   slug     Drive folder / .blend / collection-scene slug, also the GLB
 *            filename the Blender export produces
 *
 * `ml`, `name` and `concentration` come from the library manifest that ships
 * with the export (RESEARCH/replacement-manifest.json). Nothing here invents
 * scent data: notes and families are only present for the editions that have an
 * editorial profile in the catalog.
 */
export const MFK_EDITIONS = [
  { id: 'br540-edp', key: 'mfk-br540-edp', slug: 'baccarat_rouge_540_edp', name: 'Baccarat Rouge 540', concentration: 'Eau de parfum', ml: 70 },
  { id: 'br540-extrait', key: 'mfk-br540-extrait', slug: 'baccarat_rouge_540_extrait', name: 'Baccarat Rouge 540', concentration: 'Extrait de parfum', ml: 70 },
  { id: 'grand-soir', key: 'mfk-grand-soir', slug: 'grand_soir_edp', name: 'Grand Soir', concentration: 'Eau de parfum', ml: 70 },
  { id: 'gentle-fluidity', key: 'mfk-gentle-fluidity-silver', slug: 'gentle_fluidity_silver_edp', name: 'Gentle Fluidity Silver', concentration: 'Eau de parfum', ml: 70 },
  { id: 'aqua-universalis', key: 'mfk-aqua-universalis-edt', slug: 'aqua_universalis_edt', name: 'Aqua Universalis', concentration: 'Eau de toilette', ml: 70 },
  { id: '724', key: 'mfk-724', slug: '724_edp', name: '724', concentration: 'Eau de parfum', ml: 70 },
  { id: 'a-la-rose', key: 'mfk-a-la-rose', slug: 'a_la_rose_edp', name: 'A la rose', concentration: 'Eau de parfum', ml: 70 },
  { id: 'absolue-matin', key: 'mfk-absolue-matin', slug: 'absolue_pour_le_matin_edp', name: 'Absolue Pour le Matin', concentration: 'Eau de parfum', ml: 70 },
  { id: 'absolue-soir', key: 'mfk-absolue-soir', slug: 'absolue_pour_le_soir_edp', name: 'Absolue Pour le Soir', concentration: 'Eau de parfum', ml: 70 },
  { id: 'amyris-femme-edp', key: 'mfk-amyris-femme-edp', slug: 'amyris_femme_edp', name: 'Amyris femme', concentration: 'Eau de parfum', ml: 70 },
  { id: 'amyris-femme-extrait', key: 'mfk-amyris-femme-extrait', slug: 'amyris_femme_extrait', name: 'Amyris femme', concentration: 'Extrait de parfum', ml: 70 },
  { id: 'amyris-homme-edt', key: 'mfk-amyris-homme-edt', slug: 'amyris_homme_edt', name: 'Amyris homme', concentration: 'Eau de toilette', ml: 70 },
  { id: 'amyris-homme-extrait', key: 'mfk-amyris-homme-extrait', slug: 'amyris_homme_extrait', name: 'Amyris homme', concentration: 'Extrait de parfum', ml: 70 },
  { id: 'apom', key: 'mfk-apom', slug: 'apom_edp', name: 'APOM', concentration: 'Eau de parfum', ml: 70 },
  { id: 'aqua-celestia', key: 'mfk-aqua-celestia', slug: 'aqua_celestia_cologne_forte_edp', name: 'Aqua Celestia Cologne forte', concentration: 'Eau de parfum', ml: 70 },
  { id: 'aqua-media', key: 'mfk-aqua-media', slug: 'aqua_media_cologne_forte_edp', name: 'Aqua Media Cologne forte', concentration: 'Eau de parfum', ml: 70 },
  { id: 'aqua-universalis-cologne-forte', key: 'mfk-aqua-universalis-cologne-forte', slug: 'aqua_universalis_cologne_forte_edp', name: 'Aqua Universalis Cologne forte', concentration: 'Eau de parfum', ml: 70 },
  { id: 'aqua-vitae', key: 'mfk-aqua-vitae', slug: 'aqua_vitae_cologne_forte_edp', name: 'Aqua Vitae Cologne forte', concentration: 'Eau de parfum', ml: 70 },
  { id: 'cologne-matin', key: 'mfk-cologne-matin', slug: 'cologne_pour_le_matin_edc', name: 'Cologne Pour le Matin', concentration: 'Eau de cologne', ml: 200 },
  { id: 'cologne-soir', key: 'mfk-cologne-soir', slug: 'cologne_pour_le_soir_edc', name: 'Cologne Pour le Soir', concentration: 'Eau de cologne', ml: 200 },
  { id: 'feminin-pluriel', key: 'mfk-feminin-pluriel', slug: 'feminin_pluriel_edp', name: 'feminin Pluriel', concentration: 'Eau de parfum', ml: 70 },
  { id: 'gentle-fluidity-gold', key: 'mfk-gentle-fluidity-gold', slug: 'gentle_fluidity_gold_edp', name: 'gentle Fluidity Gold', concentration: 'Eau de parfum', ml: 70 },
  { id: 'kurky', key: 'mfk-kurky', slug: 'kurky_edp', name: 'Kurky', concentration: 'Eau de parfum', ml: 70 },
  { id: 'l-eau-a-la-rose', key: 'mfk-l-eau-a-la-rose', slug: 'l_eau_a_la_rose_edt', name: "l'eau A la rose", concentration: 'Eau de toilette', ml: 70 },
  { id: 'l-homme-a-la-rose', key: 'mfk-l-homme-a-la-rose', slug: 'l_homme_a_la_rose_edp', name: 'l Homme A la rose', concentration: 'Eau de parfum', ml: 70 },
  { id: 'le-beau-parfum', key: 'mfk-le-beau-parfum', slug: 'le_beau_parfum_edp', name: 'Le Beau Parfum', concentration: 'Eau de parfum', ml: 70 },
  { id: 'masculin-pluriel', key: 'mfk-masculin-pluriel', slug: 'masculin_pluriel_edt', name: 'masculin Pluriel', concentration: 'Eau de toilette', ml: 70 },
  { id: 'oud', key: 'mfk-oud', slug: 'oud_edp', name: 'OUD', concentration: 'Eau de parfum', ml: 70 },
  { id: 'oud-extrait', key: 'mfk-oud-extrait', slug: 'oud_extrait', name: 'OUD', concentration: 'Extrait de parfum', ml: 70 },
  { id: 'oud-satin', key: 'mfk-oud-satin', slug: 'oud_satin_mood_edp', name: 'OUD satin mood', concentration: 'Eau de parfum', ml: 70 },
  { id: 'oud-satin-extrait', key: 'mfk-oud-satin-extrait', slug: 'oud_satin_mood_extrait', name: 'OUD satin mood', concentration: 'Extrait de parfum', ml: 70 },
  { id: 'oud-silk', key: 'mfk-oud-silk', slug: 'oud_silk_mood_edp', name: 'OUD silk mood', concentration: 'Eau de parfum', ml: 70 },
  { id: 'oud-silk-extrait', key: 'mfk-oud-silk-extrait', slug: 'oud_silk_mood_extrait', name: 'OUD silk mood', concentration: 'Extrait de parfum', ml: 70 },
  { id: 'oud-velvet', key: 'mfk-oud-velvet', slug: 'oud_velvet_mood_extrait', name: 'OUD velvet mood', concentration: 'Extrait de parfum', ml: 70 },
  { id: 'petit-matin', key: 'mfk-petit-matin', slug: 'petit_matin_edp', name: 'Petit Matin', concentration: 'Eau de parfum', ml: 70 },
  { id: 'reflets-d-ambre', key: 'mfk-reflets-d-ambre', slug: 'reflets_d_ambre_edp', name: "Reflets d'ambre", concentration: 'Eau de parfum', ml: 70 },
];

/** Catalog ids that already carry an editorial profile in src/catalog.ts. */
export const EDITED_IDS = new Set(['br540-edp', 'br540-extrait', 'grand-soir', 'gentle-fluidity', 'aqua-universalis']);

export const byKey = (key) => MFK_EDITIONS.find((edition) => edition.key === key);
export const bySlug = (slug) => MFK_EDITIONS.find((edition) => edition.slug === slug);
