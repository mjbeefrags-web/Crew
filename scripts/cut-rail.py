"""Cut all 25 hoodies out of their studio photos, for the Shop's rail.

    python scripts/cut-rail.py [preview folder]

Many of the supplied photos stop short: the left cuff and part of the left hem
are missing, or the picture ends in the middle of the hem. The missing cloth is
rebuilt from the same photo (its own right cuff and hem, turned over, or the
last of its ribbing carried on down). The print is never touched.

Writes public/images/rail/<print>-<colour>-{512,1024}.webp (see-through, in a
square so phones can blur it cheaply), shapes.png (how thick each one is, five
prints across, five colours down) and src/crew/data/rail.json (where
each hangs from).
"""

import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
STUDIO = ROOT / "public/images/drops/studio"
OUT = ROOT / "public/images/rail"
PRINTS = ("mind-01", "mind-02", "mind-03", "mind-04", "mind-05")
COLOURS = ("black", "white", "deep-red", "chocolate-brown", "petrol-blue")
PAD = 60  # round the 1200 x 1500 photo, so rebuilt cloth has room
METRE = 1500  # photo pixels in a metre
SHAPE = (48, 58)
# White cloth on a white wall has almost no edge: each outline is traced by eye
# (photo pixels), then pulled onto the faint edge beside it. Second: the gap
# inside the hanger.
WHITE = {
    "mind-01": (
        """590,68 625,78 665,118 705,190 718,163 735,160 780,165 800,182 850,245 900,262 955,298 985,340 995,400 1020,500
1045,600 1070,700 1085,800 1100,900 1115,1000 1138,1100 1148,1200 1155,1300 1158,1400 1157,1455 1158,1499
1010,1499 1003,1475 978,1440 965,1380 945,1390 930,1450 925,1499 250,1499 243,1445 225,1395 210,1330 195,1400
180,1450 172,1499 15,1499 18,1450 5,1420 12,1300 20,1200 35,1100 50,1000 62,900 80,800 95,700 110,600 135,500
160,400 195,320 215,300 300,255 325,245 345,205 388,163 405,172 455,160 475,172 500,135 540,85""",
        "490,185 585,143 690,200 680,222 640,232 510,232",
    ),
    "mind-02": (
        """575,72 615,85 650,120 693,178 740,148 770,160 800,200 835,215 900,260 945,305 985,400 1003,500 1030,600
1050,700 1070,800 1085,900 1100,1000 1112,1100 1125,1200 1135,1300 1130,1370 1118,1395 1110,1490 1005,1497
995,1440 970,1395 950,1335 940,1310 930,1350 905,1400 860,1435 280,1430 255,1395 235,1330 215,1290 207,1260
200,1340 190,1385 175,1420 110,1420 90,1390 35,1380 30,1300 38,1200 48,1100 62,1000 78,900 92,800 105,700
120,600 150,490 180,400 215,310 300,240 330,228 365,190 400,155 420,165 445,152 475,172 500,125 540,80""",
        "498,180 575,138 655,185 620,200 510,205",
    ),
    "mind-03": (
        """592,70 640,88 690,130 740,188 760,180 800,170 825,180 845,215 885,255 950,290 985,320 1000,400 1030,500
1055,600 1080,700 1100,800 1120,900 1140,1000 1155,1100 1165,1200 1172,1300 1178,1400 1175,1460 1175,1499
1035,1499 1030,1455 1015,1400 1003,1345 990,1400 970,1440 955,1499 295,1499 285,1440 265,1400 250,1350
245,1310 238,1380 225,1440 205,1470 205,1499 70,1499 62,1445 55,1400 62,1300 70,1200 78,1100 85,1000 105,900
125,800 150,700 172,600 178,570 195,505 218,422 245,360 268,316 300,281 355,253 389,214 408,201 425,188
500,178 545,110""",
        "512,205 615,153 700,200 640,213 540,212",
    ),
    "mind-04": (
        """630,90 660,102 696,132 732,165 746,186 774,168 798,188 828,210 864,232 876,252 936,285 984,309 1008,345
1020,382 1038,450 1062,555 1080,645 1098,750 1116,855 1134,960 1146,1050 1158,1155 1164,1260 1160,1330
1161,1405 1156,1488 1120,1497 1068,1498 1046,1462 1026,1425 1004,1370 985,1312 966,1400 952,1462 940,1470
420,1469 308,1466 298,1400 284,1315 276,1340 262,1400 252,1416 102,1416 97,1350 103,1245 115,1125 132,975
150,870 174,735 198,615 216,510 240,405 264,338 300,300 360,270 390,250 396,225 432,189 480,174 516,168
530,192 564,142 600,102""",
        "547,216 631,162 715,213 703,237 559,237",
    ),
    "mind-05": (
        """585,68 630,85 670,125 715,180 755,160 800,193 843,239 907,271 936,293 957,321 971,350 982,386 1010,500
1035,600 1060,700 1080,800 1095,900 1110,1000 1130,1100 1143,1200 1148,1300 1150,1400 1150,1499 1000,1499
990,1460 970,1420 955,1370 945,1420 940,1499 235,1499 230,1440 218,1400 208,1350 200,1400 185,1445 170,1470
170,1499 40,1499 38,1450 28,1430 25,1300 28,1200 50,1100 62,1000 78,900 92,800 110,700 130,600 155,520 185,410
215,330 245,300 325,255 345,215 395,172 450,165 470,180 500,135 545,85""",
        "490,195 580,143 695,205 650,228 590,235 510,240",
    ),
}
# Where a traced one was cut off on the left (flat_left finds the others).
CUT_AT = {"mind-02-white": 1404, "mind-04-white": 1416}
WIDER = {"mind-02-white": 1.4}
oval = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))


def photo_of(key, colour):
    return np.array(Image.open(STUDIO / f"{key}-{colour}.webp").convert("RGB"))


def biggest(mask):
    _, labels, stats, _ = cv2.connectedComponentsWithStats(mask)
    return (labels == 1 + np.argmax(stats[1:, 4])).astype(np.uint8)


def coloured(rgb, colour):
    """Cloth and hanger told from the wall's shadow by colour (0 or 1)."""
    h, w = rgb.shape[:2]
    lab = cv2.cvtColor(cv2.bilateralFilter(rgb, 9, 30, 9), cv2.COLOR_RGB2LAB).astype(np.float32)
    yy, xx = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
    light, a, b = lab[..., 0], lab[..., 1] - 128, lab[..., 2] - 128
    wear = {
        "black": light < 92,
        "deep-red": (a > 24) | (light < 34),
        "petrol-blue": ((b < -8) & (light < 150)) | (light < 60),
        "chocolate-brown": (light < 104) | ((a > 8) & (light < 175)),
    }[colour]
    near = (yy < 0.17) & (abs(xx - 0.49) < 0.16)
    wood = near & (b > 13) & (a > 2)
    gap = cv2.morphologyEx((near & (abs(xx - 0.49) < 0.13) & ~wear & ~wood).astype(np.uint8), cv2.MORPH_OPEN, np.ones((9, 9), np.uint8))
    solid = (wear | wood).astype(np.uint8)
    core = np.int32([(w * x, h * y) for x, y in ((0.34, 0.2), (0.62, 0.2), (0.74, 0.4), (0.72, 0.9), (0.28, 0.9), (0.26, 0.4))])
    cv2.fillPoly(solid, [core], 1)
    solid = cv2.morphologyEx(cv2.morphologyEx(solid, cv2.MORPH_CLOSE, oval(13)), cv2.MORPH_OPEN, oval(17))
    edges, _ = cv2.findContours(biggest(solid), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    solid = cv2.fillPoly(np.zeros_like(solid), edges, 1)
    solid[gap > 0] = 0
    if colour == "black":
        solid = black(rgb, solid, wood)
    if colour == "deep-red":  # a strip of wall beside the left cuff
        solid[int(h * 0.8) :, : int(w * 0.016)] = 0
    return solid


def black(rgb, rough, wood):
    """The wall's shadow is as dark as black cloth: let the picture's own edge
    decide, in a band round the rough outline."""
    sure = cv2.erode(rough, np.ones((41, 41), np.uint8)) > 0
    g = np.where(sure, cv2.GC_FGD, cv2.GC_PR_BGD).astype(np.uint8)
    g[(rough > 0) & ~sure] = cv2.GC_PR_FGD
    g[cv2.dilate(rough, np.ones((71, 71), np.uint8)) == 0] = cv2.GC_BGD
    g[(cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB)[..., 0] > 150) & ~sure] = cv2.GC_BGD
    cv2.grabCut(rgb[..., ::-1].copy(), g, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    m = ((g == 1) | (g == 3)).astype(np.uint8)
    m = biggest(cv2.morphologyEx(cv2.morphologyEx(m, cv2.MORPH_CLOSE, oval(25)), cv2.MORPH_OPEN, oval(9)))
    wood = cv2.morphologyEx(cv2.morphologyEx(wood.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8)), cv2.MORPH_OPEN, oval(15))
    m |= wood
    # The left throws no shadow on the right: there the cloth's own tone will do.
    lab = cv2.cvtColor(cv2.bilateralFilter(rgb, 9, 30, 9), cv2.COLOR_RGB2LAB)
    tone = (lab[..., 0] < 120) & (lab[..., 2] < 131)
    m[600:, 860:] = biggest((m | tone).astype(np.uint8))[600:, 860:]
    wall = (cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB)[..., 0] > 150) & ~sure & (wood == 0)
    m[wall] = 0
    return m


def white(key, rgb):
    """The traced outline, each point slid along its normal to the strongest
    edge nearby, neighbours never far apart (the best such path of all)."""
    outline, gap = (np.float32([p.split(",") for p in t.split()]) for t in WHITE[key])
    ring = np.vstack([outline, outline[:1]])
    along = np.r_[0, np.cumsum(np.hypot(*np.diff(ring, axis=0).T))]
    at = np.arange(0, along[-1], 4)
    x, y = (np.interp(at, along, ring[:, i]) for i in (0, 1))
    smooth = lambda v: cv2.GaussianBlur(np.r_[v[-20:], v, v[:20]][None].astype(np.float32), (0, 0), 3)[0][20:-20]
    dx, dy = np.gradient(smooth(x)), np.gradient(smooth(y))
    n = np.hypot(dx, dy) + 1e-6
    nx, ny = dy / n, -dx / n
    reach = np.arange(-9, 10)
    light = cv2.GaussianBlur(cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB), (0, 0), 1.6).astype(np.float32)
    look = lambda d: cv2.remap(light, (x[:, None] + nx[:, None] * (reach + d)).astype(np.float32), (y[:, None] + ny[:, None] * (reach + d)).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    edge = np.abs(look(2) - look(-2)).sum(2)
    cost = -np.minimum(edge, 40) + 0.5 * np.abs(reach)
    total, came = cost[0], []
    for row in cost[1:]:
        steps = np.stack([np.r_[np.inf, total[:-1]] + 1, total, np.r_[total[1:], np.inf] + 1])
        came.append(steps.argmin(0) - 1)
        total = steps.min(0) + row
    path = [int(total.argmin())]
    for back in reversed(came):
        path.append(path[-1] + int(back[path[-1]]))
    off = reach[path[::-1]]
    solid = np.zeros(rgb.shape[:2], np.uint8)
    cv2.fillPoly(solid, [np.int32(np.stack([x + nx * off, y + ny * off], 1))], 1)
    cv2.fillPoly(solid, [np.int32(gap)], 0)
    return solid


def flat_left(a):
    """The row the left side was cut off at, or None."""
    bottoms = np.array([np.nonzero(c > 0)[0].max() if (c > 0).any() else 0 for c in a[:, :560].T])
    rows, n = np.unique(bottoms[bottoms > 1300], return_counts=True)
    row = int(rows[np.argmax(n)])
    return row if n.max() > 60 and row < 1450 else None


def runs(row):
    edge = np.flatnonzero(np.diff(np.r_[0, (row > 0.5).astype(int), 0]))
    return [(int(s), int(e) - 1) for s, e in zip(edge[::2], edge[1::2]) if e - s > 40]


def blend(rgb, a, map_x, map_y, zone, ramp_from, ramp=12):
    """Lay cloth from elsewhere in the picture into a zone, lit like its joint."""
    h, w = a.shape
    c = cv2.remap(rgb, map_x.astype(np.float32), map_y.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    m = np.clip(cv2.remap(a, map_x.astype(np.float32), map_y.astype(np.float32), cv2.INTER_LINEAR), 0, 1)
    joint = zone & (a > 0.95) & (m > 0.95)
    if joint.sum() > 200:
        c = c * np.clip(np.median(rgb[joint], 0) / np.maximum(np.median(c[joint], 0), 1), 0.6, 1.6)
    k = zone * np.clip((np.mgrid[0:h, 0:w][0] - ramp_from) / ramp, 0, 1)
    return rgb * (1 - k[..., None]) + c * k[..., None], a * (1 - k) + m * k


def rebuild_left(rgb, a, line, wider=1.0):
    h, w = a.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    left = next(p for row in range(line - 16, line - 120, -4) if len(p := [r for r in runs(a[row]) if r[0] < w / 2]) > 1)
    ends = next(p for row in range(line - 16, line + 60, 4) if len(p := [r for r in runs(a[row]) if r[1] > w / 2]) > 1)
    sleeve, body, right = left[0], (left[1][0], ends[-2][1]), ends[-1]
    a = a.copy()
    a[line - 3 :, : body[0] - 4] = 0
    low = np.flatnonzero(a[line + 8, body[0] : body[1]] > 0.5)
    seam = body[0] + int(low.min()) if len(low) else body[0]
    a[line - 3 :, : seam + 3] = 0
    if seam - body[0] > 14:
        zone = (yy > line - 14) & (xx > body[0] - 50) & (xx < seam + 26)
        turned = body[1] - (xx - body[0])
        # Where less than half the hem is there, turn it over once more.
        turned = np.where(turned < seam + 10, 2 * (seam + 10) - turned, turned)
        rgb2, a2 = blend(rgb, a, turned, yy, zone, line - 14, 10)
        side = np.clip((seam + 24 - xx) / 20, 0, 1)
        rgb, a = rgb * (1 - side[..., None]) + rgb2 * side[..., None], np.maximum(a2, a * (xx > seam + 3))
    stretch = (right[1] - right[0]) / (sleeve[1] - sleeve[0]) / wider
    middle = (sleeve[0] + sleeve[1]) / 2
    zone = (yy > line - 18) & (xx > sleeve[0] - 40) & (xx < min(sleeve[1] + 40, body[0] - 2))
    return blend(rgb, a, (right[0] + right[1]) / 2 - (xx - middle) * stretch, yy + 14, zone, line - 18)


def carry_on(rgb, a, bottom, by=40):
    """The photo ends inside the hem: carry its ribbing on, round its corners."""
    h, w = a.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    for x0, x1 in runs(a[bottom - 6]):
        if x1 - x0 < 60:
            continue
        zone = (yy >= bottom - 5) & (xx >= x0 - 3) & (xx <= x1 + 3)
        inset = np.minimum(xx - x0, x1 - xx)
        depth = by * (1 if x1 - x0 > 400 else 0.9) - 26 * np.exp(-np.maximum(inset, 0) / 14)
        back = np.where(yy > bottom - 6, 2 * (bottom - 6) - yy, yy)
        c = cv2.remap(rgb, xx, back.astype(np.float32), cv2.INTER_CUBIC)
        c = c * (1 - 0.22 * np.clip((yy - bottom + 14) / by, 0, 1) ** 2)[..., None]
        rgb = np.where(zone[..., None], c, rgb)
        a = np.where(zone, np.clip(depth - (yy - bottom), 0, 1) * np.clip(inset + 1, 0, 1), a)
    return rgb, a


def cut(key, colour):
    rgb = photo_of(key, colour)
    solid = white(key, rgb) if colour == "white" else coloured(rgb, colour)
    line = CUT_AT.get(f"{key}-{colour}") or flat_left(solid)
    # Smooth the outline, then step inside it, so no wall shows round it.
    solid = ((cv2.GaussianBlur(solid * 255, (0, 0), 5) > 128) * 255).astype(np.uint8)
    a = cv2.GaussianBlur(cv2.erode(solid, oval(7)), (0, 0), 1.2).astype(np.float32) / 255
    runs_off = not line and (solid[-2] > 0).sum() > 300
    if runs_off:
        a[-26:] = a[-27]
    rgb = cv2.copyMakeBorder(rgb, PAD, PAD, PAD, PAD, cv2.BORDER_REPLICATE).astype(np.float32)
    a = cv2.copyMakeBorder(a, PAD, PAD, PAD, PAD, cv2.BORDER_CONSTANT)
    if line:
        rgb, a = rebuild_left(rgb, a, line + PAD, WIDER.get(f"{key}-{colour}", 1.0))
    if runs_off:
        rgb, a = carry_on(rgb, a, 1500 + PAD)
    a = np.clip(cv2.GaussianBlur(a.astype(np.float32), (0, 0), 1.2), 0, 1)
    if line:  # and no slivers where rebuilt cloth meets old
        low = np.s_[line + PAD - 40 :]
        a[low] *= cv2.dilate(cv2.morphologyEx((a[low] > 0.3).astype(np.uint8), cv2.MORPH_OPEN, oval(21)), oval(5))
    a *= cv2.dilate(biggest((a > 0.3).astype(np.uint8)), oval(7))  # no loose specks
    # Cloth colour carried out past the edge, so no wall colour fringes it.
    solid = cv2.erode((a > 0.98).astype(np.uint8), np.ones((5, 5), np.uint8))
    near = cv2.distanceTransformWithLabels(1 - solid, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)[1]
    table = np.zeros((near.max() + 1, 3), np.float32)
    table[near[solid > 0]] = rgb[solid > 0]
    rgb = np.where(solid[..., None] > 0, rgb, cv2.GaussianBlur(table[near], (0, 0), 1.5))
    return np.dstack([np.clip(rgb, 0, 255), a * 255]).astype(np.uint8), line, runs_off


def thickness(im):
    """Metres from the middle of the cloth to its face."""
    a = (im[..., 3] > 128).astype(np.uint8)
    r = 0.052
    d = np.minimum(cv2.distanceTransform(a, cv2.DIST_L2, 5) / METRE, r)
    t = np.sqrt(np.maximum(r * r - (r - d) ** 2, 0))
    y, x = np.mgrid[0 : a.shape[0], 0 : a.shape[1]]
    mid = np.average(x[a > 0])
    t += 0.030 * np.exp(-(((x - mid) / 190) ** 2 + ((y - 300) / 150) ** 2)) * (d / r)
    grey = cv2.cvtColor(im[..., :3], cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
    fold = cv2.GaussianBlur(grey, (0, 0), 13) - cv2.GaussianBlur(grey, (0, 0), 45)
    off_print = cv2.GaussianBlur(1 - ((abs(x - mid) < 330) & (y > 420) & (y < 1380)).astype(np.float32), (0, 0), 25)
    return t + np.clip(fold, -0.12, 0.12) * 0.05 * off_print * (d / r)


def main():
    preview = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    OUT.mkdir(parents=True, exist_ok=True)
    only = sys.argv[2].split(",") if len(sys.argv) > 2 else None
    shapes = np.zeros((SHAPE[1] * 5, SHAPE[0] * 5), np.uint8)
    hangs = {}
    for r, colour in enumerate(COLOURS):
        if only and colour not in only:
            continue
        for c, key in enumerate(PRINTS):
            im, line, runs_off = cut(key, colour)
            name = f"{key}-{colour}"
            top = int(np.flatnonzero((im[..., 3] > 200).any(1))[0])
            hangs[name] = [round(float(np.flatnonzero(im[top + 3, :, 3] > 200).mean()) / im.shape[1], 4), round(top / im.shape[0], 4)]
            print(name, "cut at", line, "runs off" if runs_off else "", hangs[name])
            if preview:
                Image.fromarray(im).save(preview / f"cut-{name}.png")
            if not only:
                t = cv2.resize(cv2.GaussianBlur(thickness(im).astype(np.float32), (0, 0), 6), SHAPE, interpolation=cv2.INTER_AREA)
                shapes[r * SHAPE[1] : (r + 1) * SHAPE[1], c * SHAPE[0] : (c + 1) * SHAPE[0]] = np.clip(t / 0.09 * 255, 0, 255)
                for size, q in ((512, 74), (1024, 80)):
                    Image.fromarray(im).resize((size, size), Image.LANCZOS).save(OUT / f"{name}-{size}.webp", quality=q, method=6, alpha_quality=80)
    if not only:
        Image.fromarray(shapes).save(OUT / "shapes.png", optimize=True)
        (ROOT / "src/crew/data/rail.json").write_text(json.dumps(hangs, indent=1) + "\n")


if __name__ == "__main__":
    main()
