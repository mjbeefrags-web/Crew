"""Fix the chest mark on the studio front photo.

The supplied front photo reads "CREV": the last letter is missing its middle
stroke. Erase it and set the CREW chest mark in the same bold white capitals,
the mark the model photos carry.

    python scripts/fix-front-logo.py [output path]
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "public/images/drops/studio/front-black.webp"
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else SRC

img = cv2.imread(str(SRC))
h, w = img.shape[:2]
# The mark sits upper right of the chest.
x0, y0, x1, y1 = int(w * 0.39), int(h * 0.33), int(w * 0.62), int(h * 0.41)
region = img[y0:y1, x0:x1]
grey = cv2.cvtColor(region, cv2.COLOR_BGR2GRAY)
mask = (grey > 150).astype(np.uint8) * 255
mask = cv2.dilate(mask, np.ones((9, 9), np.uint8))
ys, xs = np.where(mask > 0)
lx0, lx1 = x0 + xs.min(), x0 + xs.max()
ly0, ly1 = y0 + ys.min(), y0 + ys.max()
print("old mark", (lx0, ly0, lx1, ly1))
full = np.zeros((h, w), np.uint8)
full[y0:y1, x0:x1] = mask
clean = cv2.inpaint(img, full, 9, cv2.INPAINT_TELEA)

# Set CREW in bold white capitals, centred where the old mark sat.
cap_h = ly1 - ly0
font_path = "C:/Windows/Fonts/arialbd.ttf"
target_w = lx1 - lx0
size = 10
while size < 300:
    font = ImageFont.truetype(font_path, size)
    box = font.getbbox("CREW")
    tw, th = box[2] - box[0], box[3] - box[1]
    if th >= cap_h:
        break
    size += 1
font = ImageFont.truetype(font_path, size)
box = font.getbbox("CREW")
tw, th = box[2] - box[0], box[3] - box[1]
# Letter spacing: spread to the old mark's width.
spacing = (target_w - tw) / 3 if target_w > tw else 0
scale = 4  # draw large, then shrink for clean edges
layer = Image.new("L", (w * scale, h * scale), 0)
draw = ImageDraw.Draw(layer)
font_big = ImageFont.truetype(font_path, size * scale)
xpos = (lx0 + (target_w - (tw + spacing * 3)) / 2) * scale
yc = ((ly0 + ly1) / 2 - th / 2 - box[1]) * scale
for index, ch in enumerate("CREW"):
    draw.text((xpos, yc), ch, font=font_big, fill=255)
    adv = font_big.getlength(ch) + spacing * scale
    xpos += adv
alpha = np.array(layer.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255
# Slight softness and a hint of fabric shading under the ink.
alpha = cv2.GaussianBlur(alpha, (0, 0), 0.6)
ink = np.array([247, 246, 242], np.float32)
out = clean.astype(np.float32) * (1 - alpha[..., None]) + ink * alpha[..., None]
out = np.clip(out, 0, 255).astype(np.uint8)
print("new mark size", size, "width", round(tw + spacing * 3, 1), "cap", th)
if OUT.suffix == ".webp":
    Image.fromarray(out[..., ::-1]).save(OUT, "WEBP", quality=90, method=6)
else:
    cv2.imwrite(str(OUT), out)
