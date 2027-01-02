"""Reprint the real artwork on every hanging studio photo.

The supplied hoodie photos were made with the print set too high, so the hood
covers the middle of the title ("TIME DO[hood]T HERE"). This script erases the
old print on each studio photo and lays the real print file in its place,
below the hood and above the hem, shaded by the fabric's own folds.

    python scripts/reprint-studio.py [preview folder] [mind-01-black ...]

Writes public/images/drops/studio/<print>-<colour>.webp (1200 x 1500).
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
STUDIO = ROOT / "public/images/drops/studio"
ART = ROOT / "public/images/drops"
PRINTS = ("mind-01", "mind-02", "mind-03", "mind-04", "mind-05")
COLOURS = ("black", "white", "deep-red", "chocolate-brown", "petrol-blue")

# The real print for each piece, and where the old print sits in the 1200 x 1500
# studio frame (x0, y0, x1, y1), and the top of the new print: just under the
# hood's lowest point.
JOBS = {
    "mind-01": ("crew-new-options/art/time-doesnt-exist-here.webp", (290, 430, 920, 1360), 545),
    "mind-02": ("psychedelic-minds/print-plates/02-life-in-scroll-dtg-back-print.webp", (275, 390, 930, 1230), 540),
    "mind-03": ("crew-new-options/art/unfinished-evolution.webp", (280, 400, 920, 1300), 545),
    "mind-04": ("psychedelic-minds/print-plates/04-lost-in-the-frequency-dtg-back-print.webp", (280, 410, 930, 1300), 545),
    "mind-05": ("crew-new-options/art/too-many-tabs.webp", (280, 420, 930, 1340), 545),
}
PRINT_CENTRE_X = 600
PRINT_BOTTOM = 1345  # just above the hem ribbing


def cutout(art):
    """Alpha from the white background, trimming black edge strips."""
    g = art.mean(axis=2)
    while g.shape[0] > 10 and g[-1].mean() < 70:
        art, g = art[:-1], g[:-1]
    while g.shape[0] > 10 and g[0].mean() < 70:
        art, g = art[1:], g[1:]
    while g.shape[1] > 10 and g[:, -1].mean() < 70:
        art, g = art[:, :-1], g[:, :-1]
    while g.shape[1] > 10 and g[:, 0].mean() < 70:
        art, g = art[:, 1:], g[:, 1:]
    h, w = art.shape[:2]
    hsv = cv2.cvtColor(art, cv2.COLOR_BGR2HSV)
    near = ((art.min(axis=2) > 222) & (hsv[..., 1] < 40)).astype(np.uint8)
    near[:12, :] = 1
    near[-12:, :] = 1
    near[:, :12] = 1
    near[:, -12:] = 1
    _, lbl = cv2.connectedComponents(near, connectivity=4)
    bg = np.zeros((h, w), bool)
    for edge in (lbl[0, :], lbl[-1, :], lbl[:, 0], lbl[:, -1]):
        for v in np.unique(edge):
            if v:
                bg |= lbl == v
    alpha = cv2.GaussianBlur((~bg).astype(np.float32), (3, 3), 0)
    ys, xs = np.where(alpha > 0.5)
    return (
        art[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1],
        alpha[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1],
    )


def reprint(img, artfile, box, top):
    x0, y0, x1, y1 = box
    h, w = img.shape[:2]
    # Fabric colour from the sleeves, mid height, clear of the print.
    patch = np.concatenate(
        [
            img[600:1100, 105:175].reshape(-1, 3),
            img[600:1100, 1010:1080].reshape(-1, 3),
        ]
    )
    fab = np.median(patch, axis=0)
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
    fab_lab = cv2.cvtColor(fab.reshape(1, 1, 3).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(
        np.float32
    )[0, 0]
    dc = np.linalg.norm(lab[..., 1:] - fab_lab[1:], axis=2)
    dl = np.abs(lab[..., 0] - cv2.GaussianBlur(lab[..., 0], (0, 0), 25))
    mask = ((dc > 14) | (dl > 30)).astype(np.uint8)
    window = np.zeros_like(mask)
    window[y0:y1, x0:x1] = 1
    mask = cv2.dilate(mask & window, np.ones((11, 11), np.uint8))
    fabric = cv2.inpaint(img, mask * 255, 13, cv2.INPAINT_TELEA).astype(np.float32)
    ys, xs = np.where(mask > 0)
    ox0, ox1, oy0 = xs.min(), xs.max(), ys.min()

    art = cv2.imread(str(ART / artfile))
    art, alpha = cutout(art)
    max_w = (ox1 - ox0) + 30
    max_h = PRINT_BOTTOM - top
    s = min(max_w / art.shape[1], max_h / art.shape[0])
    aw, ah = int(art.shape[1] * s), int(art.shape[0] * s)
    art = cv2.resize(art, (aw, ah), interpolation=cv2.INTER_AREA).astype(np.float32)
    alpha = cv2.resize(alpha, (aw, ah), interpolation=cv2.INTER_AREA)
    ax = int(round((ox0 + ox1) / 2 - aw / 2))
    ay = max(top, int(oy0) + 10)

    # Drape: displace by the fabric folds' gradient so lines follow the cloth.
    lf = cv2.cvtColor(np.clip(fabric, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB)[..., 0].astype(
        np.float32
    )
    region = cv2.GaussianBlur(lf[ay : ay + ah, ax : ax + aw], (0, 0), 6)
    gx = cv2.Sobel(region, cv2.CV_32F, 1, 0, ksize=5)
    gy = cv2.Sobel(region, cv2.CV_32F, 0, 1, ksize=5)
    k = 3.0 / (np.abs(gx).max() + np.abs(gy).max() + 1e-6) * 2
    mx, my = np.meshgrid(np.arange(aw, dtype=np.float32), np.arange(ah, dtype=np.float32))
    art = cv2.remap(art, mx + gx * k, my + gy * k, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    alpha = cv2.remap(alpha, mx + gx * k, my + gy * k, cv2.INTER_LINEAR, borderValue=0)

    shade = region / max(1.0, region.mean())
    shade = np.clip(0.55 + 0.45 * shade, 0.45, 1.25)[..., None]
    ink = art * shade
    under = fabric[ay : ay + ah, ax : ax + aw]
    ink += (under - cv2.GaussianBlur(under, (0, 0), 2)) * 0.6
    ink = ink * 0.94 + 6
    a = alpha[..., None] * 0.97
    out = fabric.copy()
    out[ay : ay + ah, ax : ax + aw] = under * (1 - a) + ink * a
    return np.clip(out, 0, 255).astype(np.uint8), (ax, ay, aw, ah, ox0, ox1, oy0)


def main():
    preview = Path(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1] != "-" else None
    only = set(sys.argv[2:]) or None
    if preview:
        preview.mkdir(parents=True, exist_ok=True)
    for key in PRINTS:
        artfile, box, top = JOBS[key]
        for colour in COLOURS:
            name = f"{key}-{colour}"
            if only and name not in only:
                continue
            path = STUDIO / f"{name}.webp"
            img = cv2.imread(str(path))
            out, info = reprint(img, artfile, box, top)
            target = (preview / f"{name}.png") if preview else path
            if preview:
                cv2.imwrite(str(target), out)
            else:
                Image.fromarray(out[..., ::-1]).save(target, "WEBP", quality=88, method=6)
            print(name, "print at", info)


if __name__ == "__main__":
    main()
