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
