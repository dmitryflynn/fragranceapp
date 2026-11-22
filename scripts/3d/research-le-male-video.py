"""Sample a locally retrieved physical-bottle video for variant/view review."""
import argparse
import hashlib
import json
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

parser = argparse.ArgumentParser()
parser.add_argument('--root', type=Path, required=True)
parser.add_argument('--ffmpeg', type=Path, required=True)
args = parser.parse_args()
research = args.root / 'RESEARCH'
video = research / 'le_male_physical_unboxing_2024.mp4'
out = research / 'physical_video_frames'
out.mkdir(exist_ok=True)
subprocess.run([str(args.ffmpeg), '-hide_banner', '-loglevel', 'error', '-i', str(video), '-vf', 'fps=1/10', '-q:v', '2', '-y', str(out / 'frame_%03d.jpg')], check=True)
frames = sorted(out.glob('frame_*.jpg'))
board = Image.new('RGB', (1600, ((len(frames) + 3) // 4) * 250), '#efefef')
draw = ImageDraw.Draw(board)
font = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 21)
for i, path in enumerate(frames):
    im = ImageOps.contain(Image.open(path), (392, 215))
    x, y = (i % 4) * 400, (i // 4) * 250
    board.paste(im, (x, y + 30))
    draw.text((x + 8, y), f'approx. {i * 10 + 5}s', font=font, fill='#111111')
board.save(out / 'timeline_contact_sheet.jpg', quality=91)
metadata = json.loads((research / 'le_male_unboxing_metadata.json').read_text(encoding='utf-8-sig'))
summary = {'source': metadata['webpage_url'], 'title': metadata['title'], 'uploader': metadata.get('uploader'), 'upload_date': metadata.get('upload_date'), 'video_sha256': hashlib.sha256(video.read_bytes()).hexdigest(), 'sampling_interval_s': 10, 'first_frame_approx_s': 5, 'identity_status': 'Must identify volume and packaging from actual frames; EDT title alone does not establish the selected 125 mL variant', 'frames': [p.name for p in frames]}
(out / 'source.json').write_text(json.dumps(summary, indent=2), encoding='utf-8')
print(out / 'timeline_contact_sheet.jpg')
