"""Replace the misspelled AI print on each model back with the real print file.

1. Erase the old print inside a hand-set box (pixels unlike the fabric),
   filled by inpainting from the surrounding fabric.
2. Cut the real print out of its white background (white is not printed).
3. Fit it where the old print sat; shade it with the fabric's own folds and
   light (high-pass of the inpainted fabric), nudge it along the folds, and
   let a little of the fabric texture through, as DTG ink does.
"""
import sys, cv2, numpy as np

OUT = sys.argv[1]
M = "C:/Users/BEAST/Desktop/models/"
P = "D:/Projects/LocalBrand/public/images/drops/"
JOBS = {
    # id: (model file, print file, old-print box x0, y0, x1, y1 in the 880x1184 photo)
    "mind-01": ("editorial-fashion-photograph-of-a-model.jpg", "crew-new-options/art/time-doesnt-exist-here.webp", 262, 430, 690, 938),
    "mind-02": ("editorial-fashion-photograph-of-a-modela.jpg", "psychedelic-minds/print-plates/02-life-in-scroll-dtg-back-print.webp", 285, 392, 600, 862),
    "mind-03": ("aa.jpg", "crew-new-options/art/unfinished-evolution.webp", 262, 395, 615, 955),
    "mind-04": ("aaaaaaaaaaaaaaaa.jpg", "psychedelic-minds/print-plates/04-lost-in-the-frequency-dtg-back-print.webp", 280, 392, 625, 885),
    "mind-05": ("aaaaaaaaaaaaaaa.jpg", "crew-new-options/art/too-many-tabs.webp", 300, 352, 565, 845),
}
only = sys.argv[2:] or list(JOBS)

def cutout(art):
    """Alpha from the white background: near-white areas touching a frame
    12 px inside the edge (plates can carry a faint border line)."""
    # Trim solid dark strips along the edges (one plate has one at its foot).
    g = art.mean(axis=2)
    while g.shape[0] > 10 and g[-1].mean() < 70: art, g = art[:-1], g[:-1]
    while g.shape[0] > 10 and g[0].mean() < 70: art, g = art[1:], g[1:]
    while g.shape[1] > 10 and g[:, -1].mean() < 70: art, g = art[:, :-1], g[:, :-1]
    while g.shape[1] > 10 and g[:, 0].mean() < 70: art, g = art[:, 1:], g[:, 1:]
    h, w = art.shape[:2]
    hsv = cv2.cvtColor(art, cv2.COLOR_BGR2HSV)
    near = ((art.min(axis=2) > 222) & (hsv[..., 1] < 40)).astype(np.uint8)
    # Bridge the border line: anything outside the frame counts as background.
    near[:12, :] = 1; near[-12:, :] = 1; near[:, :12] = 1; near[:, -12:] = 1
    n, lbl = cv2.connectedComponents(near, connectivity=4)
    bg = np.zeros((h, w), bool)
    for edge in (lbl[0, :], lbl[-1, :], lbl[:, 0], lbl[:, -1]):
        for v in np.unique(edge):
            if v: bg |= lbl == v
    alpha = cv2.GaussianBlur((~bg).astype(np.float32), (3, 3), 0)
    ys, xs = np.where(alpha > 0.5)
    return art[ys.min():ys.max() + 1, xs.min():xs.max() + 1], alpha[ys.min():ys.max() + 1, xs.min():xs.max() + 1]

for pid in only:
    name, artfile, x0, y0, x1, y1 = JOBS[pid]
    img = cv2.imread(M + name)
    h, w = img.shape[:2]
    # Fabric colour: just outside the box, left and right, mid-height.
    ym = slice(y0 + (y1 - y0) // 3, y0 + 2 * (y1 - y0) // 3)
    patch = np.concatenate([img[ym, x0 - 28:x0 - 8].reshape(-1, 3), img[ym, x1 + 8:x1 + 28].reshape(-1, 3)])
    fab = np.median(patch, axis=0)
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
    fab_lab = cv2.cvtColor(fab.reshape(1, 1, 3).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)[0, 0]
    # Unlike the fabric in colour (a, b) or much brighter/darker than its folds.
    dc = np.linalg.norm(lab[..., 1:] - fab_lab[1:], axis=2)
    dl = np.abs(lab[..., 0] - cv2.GaussianBlur(lab[..., 0], (0, 0), 25))
    mask = ((dc > 14) | (dl > 30)).astype(np.uint8)
    box = np.zeros_like(mask); box[y0:y1, x0:x1] = 1
    mask = cv2.dilate(mask & box, np.ones((9, 9), np.uint8))
    fabric = cv2.inpaint(img, mask * 255, 13, cv2.INPAINT_TELEA).astype(np.float32)
    ys, xs = np.where(mask > 0)
    ox0, ox1, oy0 = xs.min(), xs.max(), ys.min()

    # The real print, fitted where the old one sat (same width, top-aligned).
    art = cv2.imread(P + artfile)
    art, alpha = cutout(art)
    bw, bh = x1 - x0, y1 - y0
    s = min((ox1 - ox0) / art.shape[1], bh / art.shape[0])
    aw, ah = int(art.shape[1] * s), int(art.shape[0] * s)
    art = cv2.resize(art, (aw, ah), interpolation=cv2.INTER_AREA).astype(np.float32)
    alpha = cv2.resize(alpha, (aw, ah), interpolation=cv2.INTER_AREA)
    ax, ay = (ox0 + ox1 - aw) // 2, oy0
    # Drape: displace by the folds' gradient (a few px), so lines follow the cloth.
    Lf = cv2.cvtColor(np.clip(fabric, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)[..., 0]
    region = cv2.GaussianBlur(Lf[ay:ay + ah, ax:ax + aw], (0, 0), 6)
    gx = cv2.Sobel(region, cv2.CV_32F, 1, 0, ksize=5); gyy = cv2.Sobel(region, cv2.CV_32F, 0, 1, ksize=5)
    k = 3.0 / (np.abs(gx).max() + np.abs(gyy).max() + 1e-6) * 2
    mx, my = np.meshgrid(np.arange(aw, dtype=np.float32), np.arange(ah, dtype=np.float32))
    art = cv2.remap(art, mx + gx * k, my + gyy * k, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    alpha = cv2.remap(alpha, mx + gx * k, my + gyy * k, cv2.INTER_LINEAR, borderValue=0)
    # Shading: the folds' light relative to the fabric's average, onto the ink.
    shade = region / max(1.0, region.mean())
    shade = np.clip(0.55 + 0.45 * shade, 0.45, 1.25)[..., None]
    ink = art * shade
    # Ink takes a little of the fabric: a touch of its grain, slightly matte.
    under = fabric[ay:ay + ah, ax:ax + aw]
    ink += (under - cv2.GaussianBlur(under, (0, 0), 2)) * 0.6
    ink = ink * 0.94 + 6
    a = alpha[..., None] * 0.97
    out = fabric.copy()
    out[ay:ay + ah, ax:ax + aw] = under * (1 - a) + ink * a
    out = np.clip(out, 0, 255).astype(np.uint8)
    cv2.imwrite(f"{OUT}/{pid}-back.png", out)
    print(pid, "done", (ax, ay, aw, ah))
