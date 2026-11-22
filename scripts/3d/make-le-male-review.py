"""Local reference/model board. Real Blender renders only; no synthetic photos.

The board labels sources and studies, and deliberately provides no likeness
score: a source-traced front outline cannot validate unobserved 3D surfaces.
"""
import argparse
import hashlib
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps


def font(size, bold=False):
    directory = Path('C:/Windows/Fonts')
    name = 'segoeuib.ttf' if bold else 'segoeui.ttf'
    return ImageFont.truetype(str(directory / name), size)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--root', type=Path, required=True)
    root = parser.parse_args().root
    out = root / 'REFINEMENT/LE_MALE_LIKENESS'
    catalog = json.loads((root / 'RESEARCH/analyzed.json').read_text())
    record = next(r for r in catalog if r['id'] == 'le_male_eau_de_toilette')
    native = out / 'LE_MALE_TORSO_REWORK.blend'
    files = [out / '03_material_reference_cutout.png']
    geometry_views = ('front', 'three_quarter', 'side', 'rear', 'top', 'bottom')
    files += [out / f'new_clay_{view}.png' for view in geometry_views]
    for path in files:
        if path.stat().st_mtime < native.stat().st_mtime:
            raise RuntimeError(f'Render is older than the native scene: {path}')
    validation = json.loads((root / 'study-validation.json').read_text())[0]
    native_hash = hashlib.sha256(native.read_bytes()).hexdigest()
    projection_fit=json.loads((Path(__file__).resolve().parents[2]/'docs/3d/jpg/le-male-projection-fit.json').read_text())
    if validation['blend_sha256'] != native_hash:
        raise RuntimeError('Rerun --study validation against the latest saved file')
    source = Image.open(root / record['images'][0]['local_path']).convert('RGBA')
    source = source.crop(record['reference_bbox_px'])
    white = Image.new('RGBA', source.size, 'white')
    white.alpha_composite(source)
    source = white.convert('RGB')
    board = Image.new('RGB', (1600, 2720), '#f6f5f2')
    draw = ImageDraw.Draw(board)
    draw.text((56, 35), 'LE MALE / 125 mL EDT', font=font(37, True), fill='#171a1c')
    draw.text((56, 87), 'Likeness rework - inspection study, not a completed collection', font=font(23), fill='#555a5d')

    def panel(im, rect, title, background):
        x, y, w, h = rect
        draw.text((x, y), title, font=font(24, True), fill='#262b2e')
        box = (x, y + 45, x + w, y + h)
        draw.rectangle(box, fill=background)
        fitted = ImageOps.contain(im.convert('RGB'), (w - 26, h - 66), Image.Resampling.LANCZOS)
        board.paste(fitted, (x + (w - fitted.width) // 2, y + 55 + (h - 66 - fitted.height) // 2))

    panel(source, (56, 145, 710, 945), '01 / Official product photograph', 'white')
    model = Image.open(files[0]).convert('RGBA')
    model = model.crop(model.getchannel('A').getbbox())
    white = Image.new('RGBA', model.size, 'white')
    white.alpha_composite(model)
    panel(white.convert('RGB'), (834, 145, 710, 945), '02 / Rebuilt model - same display height', 'white')
    draw.text((56, 1125), 'GEOMETRY / same neutral material and inspection lighting', font=font(25, True), fill='#262b2e')
    for i, view in enumerate(geometry_views):
        panel(Image.open(files[i + 1]), (56 + (i % 3) * 502, 1180 + (i // 3) * 700, 484, 660), view.replace('_', ' ').title(), '#666666')
    draw.text((56, 2580), 'Visible shape and hardware are reference-informed. Modern rear/depth details remain inferred.', font=font(21), fill='#454b4e')
    draw.text((56, 2615), 'Import / topology / movement checks do not establish likeness, exact measurements or real spray physics.', font=font(21), fill='#454b4e')
    draw.text((56, 2650), 'Source: Jean Paul Gaultier official selected SKU. Historical side study: US D381577.', font=font(21), fill='#454b4e')
    board.save(out / 'REVIEW_COMPARISON.jpg', quality=95)
    manifest = {
        'status': 'unapproved_likeness_study',
        'product': record['id'],
        'source_page': record['url'],
        'source_image_sha256': record['images'][0]['sha256'],
        'native_sha256': native_hash,
        'render_sha256': {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in files},
        'visible_pale_printed_bands': 8,
        'print_band_method': 'Observed curved front ink edges fitted to UV coverage; antialiased ink-only albedo, no photographed illumination. Back continuation inferred.',
        'technical_pass': validation['technical_pass'],
        'visual_acceptance': False,
        'physical_dimensions_validated': False,
        'physical_spray_validated': False,
        'batch_propagated': False,
        'projection_fit_scope': projection_fit['status'],
    }
    (out / 'review-manifest.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')
    spec = {
        'status': 'unapproved_likeness_rework',
        'identity': {key: record[key] for key in ('id', 'title', 'nominal_volume_ml', 'market', 'url', 'closure_kind')},
        'coordinate_system': {'native_unit': 'metre', 'front': '-Y', 'up': '+Z', 'origin': 'bottom centre', 'obj_unit': 'centimetre', 'obj_forward': '-Z', 'obj_up': '+Y'},
        'measured_specifications': record['measured_specifications'],
        'generated_model_bounds_m': validation['native_bounds_m'],
        'bounds_status': 'Generated artist reconstruction, NOT measured product dimensions. Nominal mL is fill volume only.',
        'projection_fit': projection_fit,
        'components': validation['components'],
        'geometry_evidence': {
            'front': 'Selected current official photo alpha silhouette; uncalibrated proportions.',
            'depth': 'Independent front/back local control curves; coordinates are artist settings informed by observed anatomical landmarks, not measured current dimensions or historical-to-current CAD.',
            'sculpture': 'Pectoral planes, pelvic teardrop and oval arm truncations reconstructed from observed appearances; rear remains inferred.',
            'heel': 'Front trace already contains the heel shape; no second large radius taper.',
            'hardware': 'Selected official visible front projection; hidden bores, underside and fit inferred.',
        },
        'artist_settings': {
            'overall_height_m': .15, 'body_height_m': .12,
            'glass_radial_inset_m': .0018, 'cavity_method': 'Radial inset of sculptural curves; not measured uniform-wall CAD', 'heavy_base_m': .005,
            'actuator_shell_wall_m': .00025, 'actuator_roof_m': .0015,
            'status': 'Unmeasured settings. Surface dimensions are reconstruction choices, not vendor specifications.',
        },
        'materials': {
            'body': {'shader': 'Blender 5.2 Principled BSDF with spatial ink coverage', 'base_color_linear_rgb': [.028, .17, .20], 'roughness': .60, 'transmission': .65, 'micro_bump_distance_m': .000004, 'status': 'Selected after six actual-render fitting trials; not laboratory measured'},
            'print': {'pale_band_count': 8, 'includes_broad_shoulder_band': True, 'base_color_linear_rgb': [.47, .67, .69], 'roughness': .52, 'transmission': 0, 'metallic': 0, 'artwork': 'Antialiased curved ink coverage; no source lighting baked in', 'status': 'Front appearance informed by selected image; back wrap unverified'},
            'hardware': {'finish': 'Silver-tone reflective hardware and pale nozzle insert', 'status': 'Visible appearance observed; alloy/coating chemistry unknown'},
        },
        'actuation': {
            'fps': validation['timeline_fps'], 'assembled_frame': 1,
            'clip_forward_withdrawal_m': .025, 'clip_withdrawn_frame': 20,
            'clip_review_lift_m': .06, 'clip_removed_frame': 55,
            'press_start_frame': 85, 'full_stroke_frame': 95, 'release_frame': 110, 'returned_frame': 122,
            'preview_stroke_m': .0014,
            'status': 'Artist preview timing/clearance. Actual stroke, retention and pump mechanics unmeasured.',
        },
        'spray': {
            'implementation': 'Animated representative scattering proxies driven by the same documented press event; nozzle follows button.',
            'proxy_count': 1500, 'physical_calibration': False,
            'installed_pump': None, 'dose': None, 'cone_angle': None, 'velocity': None, 'dv10': None, 'dv50': None, 'dv90': None,
            'status': 'Artistic preview, not validated product-specific atomization. OBJ has no spray or animation.',
        },
        'references': record['images'] + [
            {'url': 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/D381577', 'relevance': 'Historical Le Male design; modern tooling continuity unverified'},
            {'url': 'https://repositorio.utfpr.edu.br/jspui/bitstream/1/7750/2/CT_CODES_2012_2_13.pdf', 'relevance': 'Vertuan 2013 historical packaging photos/description, printed pp65-67; not modern calibrated geometry'},
            {'url': 'https://www.youtube.com/watch?v=q-yNp1-ESXE', 'relevance': 'Physical EDT handling/spray; exact size not established and footage not calibrated'},
            {'url': 'https://www.youtube.com/watch?v=GCeLd-uZHCk', 'relevance': 'Physical Le Parfum close-ups retained for that different edition; excluded as proof of EDT geometry'},
        ],
        'unknowns': ['Exact modern batch dimensions and side/rear/top/bottom geometry', 'Hidden retention, pump supplier, bore and stroke', 'Artwork or mold codes on unavailable faces', 'Product-specific measured spray and liquid properties'],
        'outputs': {'native': native.name, 'obj_assembled': 'LE_MALE_TORSO_REWORK.obj', 'obj_clip_removed': 'LE_MALE_TORSO_REWORK_clip_removed.obj', 'review': 'REVIEW_COMPARISON.jpg'},
        'validation': validation,
        'visual_acceptance': False,
        'commercial_image_rights': 'Not established by retrieval; source images stay in local research.',
    }
    (out / 'REWORK_SPECIFICATION.json').write_text(json.dumps(spec, indent=2), encoding='utf-8')
    board.crop((0, 0, 1600, 1115)).save(out / 'REVIEW_FRONT_COMPARE.jpg', quality=95)
    print(out / 'REVIEW_COMPARISON.jpg')


if __name__ == '__main__':
    main()
