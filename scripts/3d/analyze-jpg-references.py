"""Reference silhouette sampling. Pixel proportions are NOT calibrated physical measurements."""
import argparse, json
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw,ImageOps,ImageFilter

parser=argparse.ArgumentParser();parser.add_argument('--root',type=Path,default=Path.home()/'Downloads/JPG_Bottle_Models_2026-11-21');ROOT=parser.parse_args().root
catalog=json.loads((ROOT/'RESEARCH/catalog.json').read_text())
settings={'male':(.150,.800,.58),'beau':(.160,.815,.57),'belle':(.145,.810,.66),'scandal_homme':(.135,.572,.58),'scandal':(.145,.520,.72),'divine':(.150,.815,.64),'classique':(.145,.825,.65)}
for item in catalog:
    group='classique' if item['id'].startswith('classique') else item['group'];item['family']=group
    H,body_fraction,depth_ratio=settings[group]
    im=Image.open(ROOT/item['images'][0]['local_path']).convert('RGBA'); a=np.asarray(im)
    mask=a[:,:,3]>180;ys,xs=np.where(mask);top,bottom=int(ys.min()),int(ys.max());height=bottom-top
    # Use body rows for axis; sculpture at the top of Scandal is deliberately asymmetric.
    columns=np.where(mask[int(bottom-.20*height):int(bottom-.05*height)].sum(axis=0)>5)[0]
    axis=(columns.min()+columns.max())/2
    rows=[]
    for z in np.linspace(0,body_fraction,221):
        row=int(round(bottom-z*height));idx=np.where(mask[row])[0]
        width=((axis-idx.min())+(idx.max()-axis))/2 if idx.size else 0
        rows.append(width/height)
    widths=np.array(rows);widths[0]=widths[2]
    for _ in range(3):widths=np.convolve(np.pad(widths,(2,2),mode='edge'),np.array([1,2,3,2,1])/9,mode='valid')
    item['reference_bbox_px']=[int(xs.min()),top,int(xs.max()+1),bottom+1]
    item['reference_axis_px']=float(axis)
    item['profile']=[[float(z*H),float(w*H)] for z,w in zip(np.linspace(0,body_fraction,221),widths)]
    item['artist_settings']={'overall_height_m':H,'body_height_m':H*body_fraction,'depth_to_width_ratio':depth_ratio,'wall_m':.0018,'heavy_base_m':.005,'actuator_stroke_m':.0014,'closure_lift_m':.060,'scale_status':'assumed; silhouette ratios sampled from uncalibrated official front image'}
    if group.startswith('scandal'):item['artist_settings']['heavy_base_m']=.012
    item['measured_specifications']={k:None for k in ['overall_height_mm','width_mm','depth_mm','wall_thickness_mm','cap_interior_mm','retention_force_n','pump_supplier','pump_model','stroke_mm','dose_mg','plume_full_angle_deg','initial_velocity_m_s','dv10_um','dv50_um','dv90_um']}
    if item['id']=='le_male_eau_de_toilette':
        alpha=a[:,:,3];rows=[]
        for row in range(435,328,-1):
            cols=np.where(alpha[row]>180)[0];rows.append([row,float((cols.max()-cols.min())/2)])
        radii=np.asarray(rows);radii[:,1]=np.convolve(np.pad(radii[:,1],(2,2),mode='edge'),[1/9,2/9,3/9,2/9,1/9],mode='valid')
        hardware={'source':item['images'][0]['local_path'],'source_page':item['url'],'status':'pixel-derived visible front proportions; artist reference scale, not physical measurements','full_height_px':1190,'bottom_px':1374,'ferrule_radius_px':radii.tolist()}
        (ROOT/'RESEARCH/le_male_hardware_front_trace.json').write_text(json.dumps(hardware,indent=2))
    item['closure_kind']='removable_sculptural_cap' if group.startswith('scandal') else 'removable_locking_clip_exposed_actuator'
    item['evidence_status']={'identity':'official SKU and image alt','silhouette':'inferred from front image','depth_and_back':'artist reconstruction; no calibrated full turntable','absolute_scale':'assumed','hidden_mechanism':'unknown','spray_physics':'unknown','commercial_image_rights':'not granted by download'}
    if item['id']=='gaultier_divine_eau_de_parfum':
        item['pump_evidence']={'supplier':'Aptar Beauty','family':'VP4 SNI15','status':'manufacturer confirmed for 2023 launch in 30/50/100 mL; current batch continuity unverified','source':'https://aptar.com/en-us/news-events/aptar-beauty-pumps-and-sampling-for-jean-paul-gaultier','publication_date':'2023-11-30','candidate_family_dosage_options_ul':[70,100,140],'installed_dosage_ul':None,'insert_option_names':['NS30°','NS60°'],'installed_insert':None,'family_source':'https://www.aptar.com/en-us/products/vp4-high-performing-fragrance-pump/'}
    if item['id']=='le_male_elixir_parfum':
        item['development_credits']={'scope':'2023 Elixir packaging discussed at PCD Awards 2024; selected size/batch continuity unverified','source':'https://fr.linkedin.com/posts/thibault-vandercruyssen_ppw24-pcdawards-activity-7154066135208906756-mSve','status':'Named development-participant credit, not installed-pump measurement','pump_supplier_named':'Silgan Dispensing','pump_model':None,'installed_dosage_ul':None,'installed_insert':None,'safety_clip_supplier_named':'Kondai International Limited','collar_supplier_named':'Thomas Cosmetica de Espana','glass_suppliers_named':['Groupe Pochet','Bormioli Luigi'],'inference_exclusion':'Do not transfer to EDT, other flankers or all current batches.'}
        item['sculptural_surface_evidence']={'source':'https://www.parispackagingweek.com/fr/awards/pcd-laureats-2024/','claim':'Product submitted by Puig France uses a new entirely striated bottle registered in 3D to the earlier sailor pattern.','status':'Organiser-published product description; no relief amplitude or CAD dimensions provided.'}
    if group=='classique' and item['id'].endswith('eau_de_parfum'):
        bx0,by0,bx1,by1=item['reference_bbox_px'];bodytop=int(bottom-body_fraction*height)
        patch=im.crop((bx0,bodytop,bx1,bottom+1));pixels=np.asarray(patch);red=(pixels[:,:,0]>pixels[:,:,1]*1.75)&(pixels[:,:,0]>pixels[:,:,2]*1.25)&(pixels[:,:,1]<135)&(pixels[:,:,3]>180)
        mask=Image.fromarray((red*255).astype('uint8')).filter(ImageFilter.MaxFilter(17)).filter(ImageFilter.MinFilter(17)).filter(ImageFilter.GaussianBlur(.7))
        path=ROOT/'RESEARCH/references'/item['id']/'corset_coverage_mask.png';mask.save(path);item['garment_mask']=str(path.relative_to(ROOT))
    if item['id']=='fleur_du_male_eau_de_toilette':
        patch=np.asarray(im.crop((525,550,620,645)).convert('RGBA')).copy();yy,xx=np.mgrid[:95,:95];ink=np.clip((205-patch[:,:,:3].mean(axis=2))*3.5,0,255);ink[((xx-47.5)**2+(yy-47.5)**2)>40**2]=0;patch[:,:,:3]=0;patch[:,:,3]=ink.astype('uint8')
        path=ROOT/'RESEARCH/references'/item['id']/'medallion_ink.png';Image.fromarray(patch).save(path);item['medallion_ink']=str(path.relative_to(ROOT))
    if group.startswith('scandal'):
        bx0,by0,bx1,by1=item['reference_bbox_px'];w=bx1-bx0;h=by1-by0
        region=(.19,.552,.81,.663) if group=='scandal_homme' else (.205,.60,.795,.69)
        if group=='scandal' and item['id']=='scandal_intense_eau_de_parfum_intense':region=(.205,.575,.795,.65)
        if item['id']=='scandal_pour_homme_le_parfum_eau_de_parfum_intense':region=(.19,.525,.81,.636)
        rect=(int(bx0+region[0]*w),int(by0+region[1]*h),int(bx0+region[2]*w),int(by0+region[3]*h))
        path=ROOT/'RESEARCH/references'/item['id']/'front_plaque_crop.png';im.crop(rect).save(path)
        item['plaque_crop']=str(path.relative_to(ROOT));item['plaque_region']=region
    item['market']=('Worldwide' if '/ww/' in item['url'] else 'US')+' official catalog, current listing 2026-11-21'
# Raised shoulder ornaments occlude the glass silhouette. Do not turn their
# outline into an accidental glass bulge; use the same-family undecorated study
# for the occluded upper portion and record that inference explicitly.
for item in catalog:
    template_id=None
    if item['family']=='beau' and any(s in item['id'] for s in ['narcisse','flower']):template_id='le_beau_eau_de_toilette'
    if item['family']=='belle' and any(s in item['id'] for s in ['paradise','rosea','flower']):template_id='la_belle_eau_de_parfum'
    if template_id:
        source=next(r for r in catalog if r['id']==template_id);profile=item['profile'];src=source['profile'];ratio=profile[110][1]/src[110][1]
        for i in range(len(profile)):
            u=i/(len(profile)-1);t=min(1,max(0,(u-.65)/.08));t=t*t*(3-2*t);profile[i][1]=(1-t)*profile[i][1]+t*src[i][1]*ratio
        item['occluded_shoulder_profile']={'method':'same-family upper glass silhouette substituted beneath the separate raised ornament; inferred, not measured','reference_product':source['url'],'waist_scale_ratio':ratio}
(ROOT/'RESEARCH/analyzed.json').write_text(json.dumps(catalog,indent=2),encoding='utf-8')
print('ANALYZED',len(catalog),'official SKUs; absolute and spray measurements remain null')
