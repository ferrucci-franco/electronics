"""The end of a capture: its last frames are blended into the first one (the loop has no jump), and one frame
is written as the still image. Called by record.mjs: finish.py <folder> <frames> <blend> <still> <out.webp> <w> <h>"""
import sys
from PIL import Image

d, n, blend, still, out, w, h = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), sys.argv[5], int(sys.argv[6]), int(sys.argv[7])
name = lambda i: f'{d}/f{i:04d}.png'
first = Image.open(name(0)).convert('RGB')
for k in range(blend):
    i = n - blend + k
    im = Image.open(name(i)).convert('RGB')
    Image.blend(im, first, (k + 1) / (blend + 1)).save(name(i))
Image.open(name(still)).convert('RGB').resize((w, h), Image.LANCZOS).save(out, 'WEBP', quality=80, method=6)
