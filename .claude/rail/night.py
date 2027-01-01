"""Grades a night render of the room and saves it for the site.
   python night.py <render.png> <out.webp> [quality]"""
import sys
import numpy as np
from PIL import Image, ImageFilter
im = np.asarray(Image.open(sys.argv[1]).convert("RGBA")).astype(np.float32) / 255
c, a = im[..., :3], im[..., 3:]
l = c @ np.array([.2126, .7152, .0722], np.float32)
sat = c.max(-1) - c.min(-1)
# Plain wall and floor sink towards the page's own black; lamps, steel edges
# and the hole's colours on the floor keep their light.
keep = np.clip((l - .30) / .35, 0, 1) + np.clip((sat - .12) / .22, 0, 1)
keep = np.clip(keep, 0, 1)[..., None]
h = np.linspace(0, 1, c.shape[0])[:, None, None]
fall = 1 - .30 * np.clip((h - .16) / .5, 0, 1)
dark = c ** 1.42 * .92 * fall
c = dark * (1 - keep) + c * keep
# The lamp's glow, spread on the air round it, and a pool of it on the wall
# behind the hoodie in front.
H, W = c.shape[:2]
lamp = np.clip((l - .80) / .2, 0, 1) * np.clip(1 - sat * 4, 0, 1) * (h[..., 0] < .42) * a[..., 0]
halo = 0
for size, much in ((.004, .55), (.016, .75), (.05, .9)):
    soft = Image.fromarray((lamp * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(W * size))
    halo = halo + np.asarray(soft).astype(np.float32)[..., None] / 255 * much
c = 1 - (1 - c) * (1 - np.clip(halo * np.array([.80, .68, .95], np.float32) * .55, 0, 1))
if len(sys.argv) > 4:
    px, py, floor = (float(v) for v in sys.argv[4].split(","))
    x = np.linspace(0, 1, W)[None, :, None]
    far = ((x - px) * W / H) ** 2 + ((h - py) * 1.05) ** 2
    c = c + np.array([.115, .085, .150], np.float32) * np.exp(-far / .075) * np.where(h < floor, 1, .35) * (1 - keep)
c = np.clip(c + np.random.default_rng(1).normal(0, .0025, c.shape), 0, 1)
out = Image.fromarray((np.concatenate([c, a], -1) * 255 + .5).astype(np.uint8), "RGBA")
if sys.argv[2].endswith(".png"): out.save(sys.argv[2]); sys.exit()
out.save(sys.argv[2], quality=int(sys.argv[3]) if len(sys.argv) > 3 else 88, method=6)
