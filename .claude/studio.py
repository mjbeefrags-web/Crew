"""CREW studio images: cut each supplied hoodie photo off its wall and set it
on one consistent paper seamless, so every piece and colourway is framed,
lit and coloured the same way. Local only; no outside service."""
import sys, os
import numpy as np, cv2
from PIL import Image, ImageFilter

PAPER_TOP = np.array([0xF3, 0xEE, 0xE5], np.float32)   # lighter sweep at the top
PAPER_BOTTOM = np.array([0xE2, 0xDA, 0xCC], np.float32) # floor
OUT_W, OUT_H = 1200, 1500                               # 4:5

def wall_model(rgb, m):
    """Fit the wall's shading (a smooth 2nd-order surface per channel) from the border band."""
    h, w = rgb.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    band = np.zeros((h, w), bool)
    band[:m, :] = band[-m:, :] = band[:, :m] = band[:, -m:] = True
    X = lambda y, x: np.stack([np.ones_like(x), x / w, y / h, (x / w) ** 2, (y / h) ** 2, x * y / (w * h)], -1)
    A = X(yy[band], xx[band])
    full = X(yy.ravel(), xx.ravel())
    out = np.zeros_like(rgb, np.float32)
    for c in range(3):
        coef, *_ = np.linalg.lstsq(A, rgb[..., c][band].astype(np.float32), rcond=None)
        out[..., c] = (full @ coef).reshape(h, w)
    return out

def label_box(rgb):
    """The dark neutral pill label baked into supplied frames (bottom-left):
    find its rounded left end, then follow its middle row to the right end."""
    h, w = rgb.shape[:2]
    img = rgb.astype(np.int16)
    neutral_dark = (img.mean(-1) < 85) & ((img.max(-1) - img.min(-1)) < 22)
    white = img.min(-1) > 225
    x0, x1 = int(w * .02), int(w * .09)
    rows = [y for y in range(int(h * .78), h) if neutral_dark[y, x0:x1].mean() > .5]
    if len(rows) < max(4, h * .015):
        return None
    top, bot = min(rows), max(rows)
    if bot - top > h * .12:
        return None
    mid = (top + bot) // 2
    pillish = neutral_dark[mid] | white[mid]
    x, run, end = x0, 0, x0
    while x < int(w * .7):
        if pillish[x]:
            run, end = 0, x
        else:
            run += 1
            if run > max(14, w * .045):
                break
        x += 1
    start = int(np.argmax(neutral_dark[mid])) if neutral_dark[mid].any() else x0
    return (max(0, start - 2), top, end - start + 4, bot - top + 1)

def cutout(rgb, label=True):
    """Wall = every smooth region connected to the frame edge (walls, shadows and
    collage strips are all smooth; the garment is bounded by its silhouette edge).
    GrabCut then refines the boundary from those seeds."""
    h, w = rgb.shape[:2]
    m = max(3, int(min(h, w) * 0.012))
    smooth = cv2.bilateralFilter(rgb, 9, 40, 9)
    gray = cv2.cvtColor(smooth, cv2.COLOR_RGB2GRAY)
    lab = cv2.cvtColor(smooth, cv2.COLOR_RGB2LAB)
    edges = cv2.Canny(gray, 14, 38)
    for c in (1, 2):  # chroma edges: cream fabric against grey wall
        edges |= cv2.Canny(lab[..., c], 6, 16)
    edges = cv2.dilate(edges, np.ones((3, 3), np.uint8), iterations=2)
    free = (edges == 0).astype(np.uint8)
    n, labels = cv2.connectedComponents(free, connectivity=4)
    border = np.unique(np.concatenate([labels[:m].ravel(), labels[-m:].ravel(), labels[:, :m].ravel(), labels[:, -m:].ravel()]))
    # A smooth region touching the frame is wall only if it is wall-coloured:
    # smooth black fabric that runs off the frame is not.
    top_band = lab[:m].reshape(-1, 3).astype(np.float32)
    wall_ref = np.median(top_band, axis=0)
    wall = np.zeros((h, w), bool)
    labf = lab.astype(np.float32)
    for c in border[border > 0]:
        comp = labels == c
        mean = labf[comp].mean(0)
        dist = np.sqrt(((mean[0] - wall_ref[0]) * 0.5) ** 2 + ((mean[1:] - wall_ref[1:]) * 1.5) ** 2 @ np.ones(2))
        touches_top = comp[:m].any()  # garments hang below the hanger; anything reaching the top is wall
        if dist < 26 or touches_top or comp.sum() > 0.25 * h * w:
            wall |= comp
    box = label_box(rgb) if label else None
    if box:  # supplied frames carry a colour label in the bottom-left corner
        x, y, bw, bh = box; pad = 6
        wall[max(0, y - pad):y + bh + pad, max(0, x - pad):x + bw + pad] = True
    garment = (~wall).astype(np.uint8) * 255
    garment = cv2.morphologyEx(garment, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    k, lab2, stats, _ = cv2.connectedComponentsWithStats(garment, 8)
    if k > 1:
        big = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        garment = np.where(lab2 == big, 255, 0).astype(np.uint8)
    contours, _ = cv2.findContours(garment, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    garment = np.zeros_like(garment); cv2.drawContours(garment, contours, -1, 255, cv2.FILLED)
    # GrabCut refinement around the edge band only.
    mask = np.where(garment > 0, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype(np.uint8)
    mask[cv2.erode(garment, np.ones((15, 15), np.uint8)) > 0] = cv2.GC_FGD
    mask[cv2.dilate(garment, np.ones((15, 15), np.uint8)) == 0] = cv2.GC_BGD
    if box:
        mask[max(0, y - pad):y + bh + pad, max(0, x - pad):x + bw + pad] = cv2.GC_BGD
    bgd, fgd = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
    cv2.grabCut(cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR), mask, None, bgd, fgd, 5, cv2.GC_INIT_WITH_MASK)
    fg = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    k, lab2, stats, _ = cv2.connectedComponentsWithStats(fg, 8)
    if k > 1:
        big = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        fg = np.where(lab2 == big, 255, 0).astype(np.uint8)
    contours, _ = cv2.findContours(fg, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    filled = np.zeros_like(fg); cv2.drawContours(filled, contours, -1, 255, cv2.FILLED)
    filled = cv2.erode(filled, np.ones((3, 3), np.uint8), iterations=1)  # no wall halo
    return cv2.GaussianBlur(filled, (0, 0), max(0.8, w / 900))

def backdrop():
    t = np.linspace(0, 1, OUT_H, dtype=np.float32)[:, None, None]
    sweep = np.clip((t - 0.55) / 0.35, 0, 1)            # wall to floor
    img = PAPER_TOP * (1 - sweep) + PAPER_BOTTOM * sweep
    img = np.repeat(img, OUT_W, axis=1)
    # Soft key light from upper left.
    yy, xx = np.mgrid[0:OUT_H, 0:OUT_W].astype(np.float32)
    light = np.exp(-(((xx - OUT_W * .38) / (OUT_W * .7)) ** 2 + ((yy - OUT_H * .32) / (OUT_H * .6)) ** 2))
    img = img * (0.94 + 0.08 * light[..., None])
    return np.clip(img, 0, 255)

def grade(rgb, alpha):
    """Neutralise the wall's cast and even the exposure, from garment pixels."""
    a = alpha > 200
    img = rgb.astype(np.float32)
    lum = img[a].mean()
    target = 118 if lum < 150 else 172                  # dark vs light garments
    img *= np.clip(target / max(lum, 1), 0.85, 1.25)
    return np.clip(img, 0, 255)

def drop_shadow(a_full, dy=18, dx=10, blur=28, strength=0.22):
    return cv2.GaussianBlur(np.roll(np.roll(a_full, dy, 0), dx, 1), (0, 0), blur) * strength

def compose(src, out):
    rgb = np.array(Image.open(src).convert("RGB"))
    # Trim solid black letterbox bars the supplied collages carry.
    g = rgb.mean(-1)
    rows = np.where(g.mean(1) > 25)[0]; cols = np.where(g.mean(0) > 25)[0]
    rgb = np.ascontiguousarray(rgb[rows.min():rows.max() + 1, cols.min():cols.max() + 1])
    h, w = rgb.shape[:2]
    box = label_box(rgb)
    if box:  # fill the baked colour label with the wall around it
        x, y, bw, bh = box
        y0b, y1b, x0b, x1b = max(0, y - 5), min(h, y + bh + 5), max(0, x - 5), min(w, x + bw + 7)
        ring = rgb[max(0, y0b - 14):y0b, x0b:x1b].reshape(-1, 3).astype(np.float32)
        light = ring[ring.mean(1) > 140]
        if len(light) > 20:
            fill = np.median(light, 0)
            noise = np.random.default_rng(1).normal(0, 1.2, (y1b - y0b, x1b - x0b, 1))
            rgb[y0b:y1b, x0b:x1b] = np.clip(fill + noise, 0, 255).astype(np.uint8)
        else:
            hole = np.zeros((h, w), np.uint8); hole[y0b:y1b, x0b:x1b] = 255
            rgb = cv2.inpaint(rgb, hole, 9, cv2.INPAINT_TELEA)
    alpha = cutout(rgb, label=False)
    graded = grade(rgb, alpha)
    solid = alpha > 128
    ys, xs = np.where(solid)
    y0, y1 = ys.min(), ys.max()
    cut_bottom = y1 >= h - 4
    # One framing for every piece and colourway: hanger to hem fills the frame,
    # 5% headroom, hem on the bottom edge, centred on the garment.
    hc = (y1 - y0 + 1) / 0.95
    wc = hc * OUT_W / OUT_H
    top = y0 - 0.05 * hc
    left = xs.mean() - wc / 2
    scale = OUT_H / hc
    M = np.float32([[scale, 0, -left * scale], [0, scale, -top * scale]])
    g = cv2.warpAffine(graded.astype(np.float32), M, (OUT_W, OUT_H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
    a = cv2.warpAffine(alpha.astype(np.float32) / 255, M, (OUT_W, OUT_H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    if cut_bottom:  # keep the garment solid down to the frame edge
        a[-3:, :] = a[-4:-3, :]
    if scale > 1.2:  # upscaled sources: recover a little edge
        blur = cv2.GaussianBlur(g, (0, 0), 1.2)
        g = np.clip(g * 1.3 - blur * 0.3, 0, 255)
    canvas = backdrop()
    canvas *= (1 - np.clip(drop_shadow(a), 0, .5))[..., None]
    canvas = canvas * (1 - a[..., None]) + g * a[..., None]
    Image.fromarray(np.clip(canvas, 0, 255).astype(np.uint8)).save(out, "WEBP", quality=86, method=6)
    return "cut-hem" if cut_bottom else "full"

if __name__ == "__main__":
    for src, out in zip(sys.argv[1::2], sys.argv[2::2]):
        os.makedirs(os.path.dirname(out), exist_ok=True)
        print(compose(src, out), out)
