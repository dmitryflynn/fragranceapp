"""Trace visible print edges in the selected official reference, not hidden RGB.

This estimates image contours only. It does not infer physical dimensions or
assume that a photographed stripe is a constant world-height plane.
"""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

parser = argparse.ArgumentParser()
parser.add_argument('--root', type=Path, required=True)
root = parser.parse_args().root
out = root / 'RESEARCH/contour_research'
out.mkdir(exist_ok=True)
record = next(r for r in json.loads((root / 'RESEARCH/analyzed.json').read_text()) if r['id'] == 'le_male_eau_de_toilette')
path = root / record['images'][0]['local_path']
im = Image.open(path).convert('RGBA')
rgb = np.asarray(im).astype(float)
ratio = rgb[:, :, 0] / np.maximum(1, rgb[:, :, 1])
seeds = [(496, 552), (581, 608), (637, 666), (697, 727), (756, 785), (816, 847), (876, 906), (935, 979)]
white = Image.new('RGBA', im.size, 'white')
white.alpha_composite(im)
draw = ImageDraw.Draw(white)
traces = []
for lo, hi in seeds:
    points = []
    for x in range(320, 811, 4):
        # Colour ratios cancel some lighting variation; their vertical changes
        # locate ink boundaries without treating pale glass highlights as ink.
        signal=np.median(ratio[:,x-2:x+3],axis=1)
        kernel=np.exp(-np.arange(-5,6)**2/(2*1.6**2));kernel/=kernel.sum()
        gradient=np.gradient(np.convolve(signal,kernel,mode='same'))
        top_range=np.arange(max(440,lo-18),lo+19)
        bottom_range=np.arange(hi-18,hi+19)
        a=int(top_range[np.argmax(gradient[top_range])]);b=int(bottom_range[np.argmin(gradient[bottom_range])])
        if b-a<6 or gradient[a]<.003 or gradient[b]>-.003 or min(rgb[a,x,3],rgb[b,x,3])<220:continue
        points.append([x, a, b])
    for index, colour in [(1, '#ff3e59'), (2, '#20a4ff')]:
        if len(points) > 1:
            draw.line([(p[0], p[index]) for p in points], fill=colour, width=2)
    traces.append({'seed_interval_px': [lo, hi], 'samples_px': points})
    print([lo, hi], {x: next((p[1:] for p in points if p[0] == x), None) for x in [400, 480, 560, 640, 720]})
report = {'product': record['id'], 'source_page': record['url'], 'source_sha256': hashlib.sha256(path.read_bytes()).hexdigest(), 'method': 'Smoothed R/G vertical edge changes within observed per-band windows; inspect highlights/edge occlusion manually', 'status': 'image observations only; not physical geometry', 'bands': traces}
(out / 'printed_band_contours.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
white.convert('RGB').save(out / 'print_edge_observations.jpg', quality=96)
