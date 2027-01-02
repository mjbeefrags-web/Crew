"""Pictures for About (src/crew/pages/About.tsx).

The page opens inside Life in Scroll's spiral and pulls back to the whole
hoodie, so the print has to stay sharp at many times its printed size. The
supplied files are small, so each part is rebuilt from what is in them:

  spiral.webp    the whirlpool, redrawn from its own stripes. Unwound about its
                 middle they are straight, which lets every ring agree on where
                 each stripe is and what colour it has. Whole, so it can turn.
  print.webp     the rest of the print, enlarged with its ink lines kept hard,
                 bent to lie on the hoodie, shaded like it, and tucked under the
                 hood. Open where the spiral shows through.
  hoodie.webp    the photographed hoodie with plain cloth where its own small
                 blurred print was.
  world-0N.webp  the five whole prints, cut out, as they float past.

Run from the project folder: python scripts/about-art.py [preview-dir]
It prints the places src/crew/styles/about.css needs.
"""
import json
import pathlib
import sys

import cv2
import numpy as np
from PIL import Image

IMAGES = pathlib.Path("public/images")
OUT = IMAGES / "about"
OUT.mkdir(parents=True, exist_ok=True)
W, H = 674, 902  # the supplied print, in its own pixels
K = 4  # how much larger it is worked on
TURN = 4096  # steps round the spiral


def rgb(path):
    return np.array(Image.open(path).convert("RGB"))


def save(name, picture, quality):
    Image.fromarray(np.clip(picture, 0, 255).astype(np.uint8)).save(
        OUT / name, quality=quality, method=6, alpha_quality=90
    )
    print(name, picture.shape[1::-1], round((OUT / name).stat().st_size / 1024), "KB")


def wrapped(row, at):
    return np.interp(at % TURN, np.arange(TURN + 1), np.append(row, row[0]))


plate = rgb(IMAGES / "drops/psychedelic-minds/print-plates/02-life-in-scroll-dtg-back-print.webp")
whole = np.array(Image.open(IMAGES / "worlds/mind-02-whole.webp").convert("RGBA"))
sheet = np.array(Image.open(IMAGES / "worlds/mind-02-cutouts.webp").convert("RGBA"))
cuts = json.load(open("src/crew/world/scenes.json", encoding="utf8"))["mind-02"]["cutouts"]


def things(scale):
    """Everything drawn in front of the spiral, from the walk-in world's cuts."""
    mask = np.zeros((H * scale, W * scale), np.uint8)
    for name, cut in cuts.items():
        if name == "title":
            continue
        u0, v0, u1, v1 = (round(v * sheet.shape[0]) for v in cut["uv"])
        w, h = (max(1, round(v * H * scale)) for v in cut["size"])
        x = round((cut["at"][0] * H + W / 2) * scale - w / 2)
        y = round((0.5 - cut["at"][1]) * H * scale - h / 2)
        shape = cv2.resize(sheet[v0:v1, u0:u1, 3], (w, h), interpolation=cv2.INTER_LINEAR)
        x0, y0 = max(0, x), max(0, y)
        view = mask[y0 : y + h, x0 : x + w]
        np.maximum(view, shape[y0 - y :, x0 - x :][: view.shape[0], : view.shape[1]], out=view)
    # Two loose bubbles the world never needed.
    for x, y, r in ((389.2, 533.0, 4.9), (421.1, 524.6, 10.6)):
        cv2.circle(mask, (round(x * scale), round(y * scale)), round(r * scale), 255, -1, cv2.LINE_AA)
    return mask


# --- the spiral, unwound -----------------------------------------------------
MID = np.array([336.95, 377.51])
CORE = 20.1
RINGS = np.linspace(CORE, 185, 700)
steps = np.arange(TURN)
angle = steps / TURN * 2 * np.pi
round_ = lambda turn: cv2.remap(
    plate,
    (MID[0] + RINGS[:, None] * np.cos(turn)).astype(np.float32),
    (MID[1] + RINGS[:, None] * np.sin(turn)).astype(np.float32),
    cv2.INTER_CUBIC,
)
grey = cv2.cvtColor(round_(np.tile(angle, (700, 1))), cv2.COLOR_RGB2GRAY).astype(float)
waves = np.fft.rfft(grey - grey.mean(1, keepdims=True), axis=1)
band = (np.arange(waves.shape[1]) > 8) & (np.arange(waves.shape[1]) < 400)
twist = [0.0]
for i in range(1, 700):
    match = np.roll(np.fft.irfft(waves[i] * np.conj(waves[i - 1]) * band, TURN), 200)[:401]
    j = int(match.argmax())
    if 0 < j < 400:
        a, b, c = match[j - 1 : j + 2]
        j += 0.5 * (a - c) / (a - 2 * b + c)
    twist.append(twist[-1] + j - 200)
twist = np.array(twist)
turned = (steps[None] + twist[:, None]) / TURN * 2 * np.pi
strips = round_(turned).astype(np.float32)
clear = (
    cv2.remap(
        cv2.dilate(things(1), np.ones((9, 9), np.uint8)),
        (MID[0] + RINGS[:, None] * np.cos(turned)).astype(np.float32),
        (MID[1] + RINGS[:, None] * np.sin(turned)).astype(np.float32),
        cv2.INTER_LINEAR,
    )
    < 40
).astype(np.float32)

# The stripes were drawn by hand: ease each ring onto the one before it.
NB, WIN = 32, np.hanning(384)
light = strips.mean(-1)


def ease(row, seen, like, bend):
    row, seen = wrapped(row, steps + bend), wrapped(seen, steps + bend)
    slip, sure = np.zeros(NB), np.zeros(NB)
    for b in range(NB):
        near = (np.arange(-192, 192) + b * TURN // NB) % TURN
        w = WIN * seen[near]
        if w.sum() < 90:
            continue
        want = like[near] - np.average(like[near], weights=w + 1e-6)
        fits = []
        for d in range(-9, 10):
            have = np.roll(row, -d)[near]
            have = have - np.average(have, weights=w + 1e-6)
            fits.append((w * want * have).sum() / np.sqrt((w * want**2).sum() * (w * have**2).sum() + 1e-6))
        j = int(np.argmax(fits))
        sure[b], slip[b] = max(0, fits[j]) ** 2, j - 9
    k = np.exp(-0.5 * (np.arange(-8, 9) / 2.0) ** 2)
    soft = lambda v: np.convolve(np.pad(v, 8, "wrap"), k, "valid")
    slip = soft(slip * sure) / (soft(sure) + 0.15)
    return bend + np.interp(steps, np.arange(NB + 1) * TURN / NB, np.append(slip, slip[0])) * 0.8


total, weight, drift = np.zeros((TURN, 3)), np.zeros(TURN) + 1e-6, {}
for way in (range(260, 170, -2), range(260, 600, 2)):
    bend, like = np.zeros(TURN), light[260].copy()
    for i in way:
        bend = ease(light[i], clear[i], like, bend)
        drift[i] = bend.mean()
        seen = wrapped(clear[i], steps + bend) > 0.95
        like = np.where(seen, like * 0.85 + wrapped(light[i], steps + bend) * 0.15, like)
        if i <= 560:
            w = RINGS[i] ** 2 * seen
            total += w[:, None] * np.stack([wrapped(strips[i, :, c], steps + bend) for c in range(3)], -1)
            weight += w
pattern = total / weight[:, None]

# Ink lines are the dark dips; between two of them lies one flat colour.
INK = np.array([10.0, 38, 44])
FLAT = np.array([[33, 196, 184], [158, 238, 92], [240, 240, 205], [122, 236, 214]], float)
tone = np.convolve(np.pad(pattern.mean(1), 4, "wrap"), np.hanning(9) / np.hanning(9).sum(), "valid")
dips = [
    i
    for i in range(TURN)
    if tone[i] == tone[(np.arange(i - 7, i + 8)) % TURN].min()
    and tone[(np.arange(i - 22, i + 23)) % TURN].max() - tone[i] > 26
]
lines = np.array(sorted(dips), float)
stripes = []
for i, start in enumerate(lines):
    end = lines[(i + 1) % len(lines)] + (TURN if i + 1 == len(lines) else 0)
    inside = pattern[np.arange(int(start + (end - start) * 0.3), int(start + (end - start) * 0.7) + 1) % TURN]
    colour = inside.mean(0)
    # Averaging greys a colour: judge it by its hue against the four inks.
    unit = lambda v: (v - v.mean(-1, keepdims=True)) / 90
    gap = np.abs(unit(FLAT) - unit(colour) * 1.25).sum(1) + np.abs(FLAT.mean(1) - colour.mean() * 1.12) / 120
    kind = int(gap.argmin())
    # The palest blues are teal stripes with a light streak drawn down them.
    streak = kind == 3 and colour.mean() < 178
    stripes.append((start, end, 0 if streak else kind, streak))
print("stripes", len(stripes), np.bincount([s[2] for s in stripes]).tolist(), sum(s[3] for s in stripes), "streaked")

# How far a ring is turned, smooth all the way in and out.
known = np.array(sorted(drift))
bends = twist[known] + np.array([drift[i] for i in known])
inner = np.arange(0, known[0], 4)
radius = np.concatenate([RINGS[inner], RINGS[known]])
turn = np.concatenate([twist[inner] + drift[known[0]], bends])
curve = np.polyfit(1 / radius, turn, 6)

REACH = 200  # past its farthest edge, so no corner shows as it turns
SIDE = 1600
half = SIDE * 2 / 2
yy, xx = np.mgrid[0 : SIDE * 2, 0 : SIDE * 2].astype(np.float32)
dx, dy = (xx + 0.5 - half) / half * REACH, (yy + 0.5 - half) / half * REACH
far = np.sqrt(dx * dx + dy * dy)
at = (np.arctan2(dy, dx) / (2 * np.pi) * TURN - np.polyval(curve, 1 / np.maximum(far, CORE * 0.98))) % TURN
edges = np.array([s[0] for s in stripes])
which = (np.searchsorted(edges, at, side="right") - 1) % len(stripes)
ends = np.array([s[1] for s in stripes])
place = np.where(at < edges[0], at + TURN, at)
unit_len = far * 2 * np.pi / TURN  # one step, in print pixels
into = np.minimum(place - edges[which], ends[which] - place) * unit_len
width = (ends - edges)[which] * unit_len
paint = FLAT[np.array([s[2] for s in stripes])][which]
# A pen line that thins as the stripes crowd together, seen square on.
pen = np.minimum(0.95, width * 0.2)
soft = REACH / half
ink = np.clip((pen - into) / soft + 0.5, 0, 1)
streaked = np.array([s[3] for s in stripes])[which]
middle = np.abs(place - (edges[which] + (ends - edges)[which] * 0.42)) * unit_len
glint = np.clip((width * 0.13 - middle) / soft + 0.5, 0, 1) * streaked * np.clip((far - 60) / 40, 0, 1)
paint = paint * (1 - glint[..., None]) + FLAT[3] * glint[..., None]
deep = np.clip((far - CORE) / 46, 0, 1)
shade = 0.42 + 0.58 * deep**0.6
spiral = (paint * (1 - ink[..., None]) + INK * ink[..., None]) * shade[..., None] + INK * (1 - shade[..., None]) * 0.4
core = np.clip((CORE - far) / soft + 0.5, 0, 1)[..., None]
rim = np.clip((CORE + 1.6 - far) / 1.6, 0, 1)[..., None]
spiral = spiral * (1 - rim) + np.array([14, 14, 26]) * rim
spiral = spiral * (1 - core) + np.array([36, 14, 56]) * core
spiral = cv2.resize(spiral.astype(np.float32), (SIDE, SIDE), interpolation=cv2.INTER_AREA)
round_edge = np.clip((REACH - 1 - far) / soft, 0, 1).astype(np.float32) * 255
spiral = np.dstack([spiral, cv2.resize(round_edge, (SIDE, SIDE), interpolation=cv2.INTER_AREA)])
save("spiral.webp", spiral, 82)

# --- the rest of the print, enlarged -----------------------------------------
big = np.array(Image.fromarray(whole).resize((W * K, H * K), Image.LANCZOS)).astype(np.float32)
ghost = big[..., 3:] / 255


def crisp(picture):
    """Flat colours made flat, then edges made hard: right for inked artwork."""
    out = np.clip(picture, 0, 255).astype(np.uint8)
    for _ in range(3):
        out = cv2.bilateralFilter(out, 11, 26, 5)
    out = out.astype(np.float32)
    for _ in range(14):
        blur = cv2.GaussianBlur(out, (0, 0), 2.2)
        side = np.tanh(cv2.Laplacian(cv2.cvtColor(blur, cv2.COLOR_RGB2GRAY), cv2.CV_32F, ksize=3) / 2.5)[..., None]
        near = np.ones((3, 3), np.uint8)
        lift, drop = cv2.dilate(out, near) - out, out - cv2.erode(out, near)
        out = out - 0.35 * np.where(side > 0, side * drop, side * lift)
    return cv2.GaussianBlur(out, (0, 0), 0.8)


ink_print = crisp(big[..., :3])
# Paper left along the torn edge: pull the cut in and take colour from inside.
solid = (ghost[..., 0] > 0.97).astype(np.uint8)
solid[: round(0.41 * H * K), : 10 * K // 2] = solid[: round(0.41 * H * K), -10 * K // 2 :] = 0
solid = cv2.morphologyEx(solid, cv2.MORPH_OPEN, np.ones((9, 9), np.uint8))
# Pale stripes at the top of the spiral were taken for paper: smooth that edge.
top = np.s_[168 * K : 222 * K, 215 * K : 470 * K]
blunt = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (45, 45))
for step in (cv2.MORPH_CLOSE, cv2.MORPH_OPEN):
    solid[top] = cv2.morphologyEx(np.pad(solid[top], 60, "edge"), step, blunt)[60:-60, 60:-60]
kept = cv2.erode(solid, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
shape = np.clip((cv2.GaussianBlur(kept.astype(np.float32), (0, 0), 3.2) - 0.5) * 3 + 0.5, 0, 1)

# The spiral's own edge, looked for along every direction from its middle.
probe = np.arange(120, 215, 0.25)
rays = np.linspace(0, 2 * np.pi, 720, endpoint=False)
px = ((MID[0] + probe[None] * np.cos(rays)[:, None]) * K).astype(np.float32)
py = ((MID[1] + probe[None] * np.sin(rays)[:, None]) * K).astype(np.float32)
seen = cv2.remap(ink_print, px, py, cv2.INTER_LINEAR)
hidden = cv2.remap(cv2.dilate(things(K), np.ones((25, 25), np.uint8)), px, py, cv2.INTER_LINEAR) > 40
paper = cv2.remap(shape, px, py, cv2.INTER_LINEAR) < 0.5
r_, g_, b_ = seen[..., 0], seen[..., 1], seen[..., 2]
outside = (np.maximum(r_, b_) > g_ + 45) & (np.maximum(r_, b_) > 120)
edge = np.full(720, np.nan)
for i in range(720):
    run = np.convolve(outside[i], np.ones(12), "valid") >= 11
    if run.any():
        j = int(run.argmax())
        if not hidden[i, max(0, j - 24) : j + 4].any() and not paper[i, max(0, j - 24) : j + 4].any():
            edge[i] = probe[j]
good = ~np.isnan(edge)
edge = np.interp(np.arange(720), np.flatnonzero(good), edge[good], period=720)
for _ in range(3):
    mid = np.array([np.median(edge[(np.arange(i - 14, i + 15)) % 720]) for i in range(720)])
    edge = np.where(np.abs(edge - mid) > 2.5, mid, edge)
edge = np.convolve(np.pad(edge, 6, "wrap"), np.hanning(15)[1:-1] / np.hanning(15).sum(), "valid")
print("edge found on", int(good.sum()), "of 720 rays; from", round(edge.min(), 1), "to", round(edge.max(), 1))
rim_at = lambda inset: np.round(
    np.stack([MID[0] + (edge - inset) * np.cos(rays), MID[1] + (edge - inset) * np.sin(rays)], -1) * K * 16
).astype(np.int32)
hole = np.zeros((H * K, W * K), np.uint8)
cv2.fillPoly(hole, [rim_at(2.6)], 255, cv2.LINE_AA, 4)
line = np.zeros_like(hole)
cv2.fillPoly(line, [rim_at(0.2)], 255, cv2.LINE_AA, 4)
front = cv2.GaussianBlur(things(K), (0, 0), 1.6).astype(np.float32) / 255
front = np.clip((front - 0.5) * 3 + 0.5, 0, 1)
line = line.astype(np.float32) / 255 * (1 - front)
ink_print = ink_print * (1 - line[..., None]) + np.array([16, 12, 34], np.float32) * line[..., None]
opened = shape * (1 - hole.astype(np.float32) / 255 * (1 - front))
# Where paper bites into the spiral, the spiral stops there too.
torn = np.clip(1 - shape, 0, 1) * (hole > 0)

# --- on the hoodie -----------------------------------------------------------
photo = np.array(Image.open(IMAGES / "rail/mind-02-petrol-blue-1024.webp").convert("RGBA")).astype(np.float32)
sift = cv2.SIFT_create(9000)
ground = big[..., :3] * ghost + 90 * (1 - ghost)
as_grey = lambda a: cv2.cvtColor(np.clip(a, 0, 255).astype(np.uint8), cv2.COLOR_RGB2GRAY)
k1, d1 = sift.detectAndCompute(as_grey(cv2.resize(ground, (W, H), interpolation=cv2.INTER_AREA)), None)
k2, d2 = sift.detectAndCompute(cv2.resize(as_grey(photo[..., :3]), None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC), None)
pairs = [a for a, b in cv2.BFMatcher().knnMatch(d1, d2, k=2) if a.distance < 0.78 * b.distance]
fit, _ = cv2.findHomography(
    np.float32([k1[m.queryIdx].pt for m in pairs]), np.float32([k2[m.trainIdx].pt for m in pairs]) / 2, cv2.RANSAC, 3.0
)
corners = cv2.perspectiveTransform(np.float32([[[0, 0], [W, 0], [W, H], [0, H]]]), fit)[0]
x0, y0 = np.floor(corners.min(0)) - 2
x1, y1 = np.ceil(corners.max(0)) + 2
SHARP = 4
box = (int((x1 - x0) * SHARP), int((y1 - y0) * SHARP))
place_ = np.array([[SHARP, 0, -x0 * SHARP], [0, SHARP, -y0 * SHARP], [0, 0, 1]]) @ fit @ np.diag([1 / K, 1 / K, 1])
lay = lambda a: cv2.warpPerspective(a, place_, box, flags=cv2.INTER_AREA)
on_colour, on_shape, on_all = lay(ink_print), lay(opened), lay(shape)

# The shop's old watermark still shows in one pupil: back to its flat colours.
spot = np.s_[1772:1868, 205:362]
flats = np.array([[36, 14, 64], [58, 74, 205]], np.float32)
eye_ = on_colour[spot]
whites = cv2.dilate((eye_.min(-1) > 105).astype(np.uint8), np.ones((9, 9), np.uint8))
for i in range(2):
    alike = np.abs(eye_ - flats[i]).sum(-1) < 60
    if alike.any():
        flats[i] = np.median(eye_[alike], 0)
nearest = np.abs(eye_[:, :, None] - flats).sum(-1).argmin(-1).astype(np.uint8)
nearest = cv2.medianBlur(cv2.medianBlur(nearest, 9), 9)
even = cv2.GaussianBlur(flats[nearest], (0, 0), 0.9)
keep = cv2.GaussianBlur(whites.astype(np.float32), (0, 0), 1.5)[..., None]
on_colour[spot] = even * (1 - keep) + eye_ * keep

# The hood hangs over the lettering.
HOOD = [(300, 150), (335, 205), (365, 252), (400, 292), (438, 318), (466, 338), (487, 351), (520, 362), (545, 369),
        (560, 369), (577, 362), (597, 352), (612, 344), (626, 331), (646, 318), (664, 306), (692, 282), (742, 204), (760, 150)]
hood = np.zeros((1024 * 4, 1024 * 4), np.uint8)
cv2.fillPoly(hood, [np.int32(HOOD) * 4], 255, cv2.LINE_AA)
hood = cv2.GaussianBlur(hood, (0, 0), 3)
bx, by = int(x0 * 4), int(y0 * 4)
over = hood[by : by + box[1], bx : bx + box[0]].astype(np.float32) / 255

# Light and folds, as the photographed print shows them next to the flat one.
small = (int(x1 - x0), int(y1 - y0))
flat_s = cv2.resize(on_colour, small, interpolation=cv2.INTER_AREA).mean(-1)
mask_s = cv2.resize(on_all * (1 - over), small, interpolation=cv2.INTER_AREA)
mask_s = (cv2.erode(mask_s, np.ones((5, 5))) > 0.9).astype(np.float32)
real_s = photo[int(y0) : int(y0) + small[1], int(x0) : int(x0) + small[0], :3].mean(-1)
blur = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)
fall = blur(real_s * mask_s, 20) / (blur(flat_s * mask_s, 20) + 1)
fall = np.where(blur(mask_s, 20) > 0.03, fall, np.median(fall[mask_s > 0]))
fall = np.clip(fall / np.percentile(fall[mask_s > 0], 60), 0.84, 1.04)
drop = blur(cv2.resize(over, small, interpolation=cv2.INTER_AREA), 9)  # the hood's shadow
fall = blur(fall, 6) * (1 - 0.24 * drop)
folds = cv2.resize(fall.astype(np.float32), box, interpolation=cv2.INTER_CUBIC)[..., None]

# Plain cloth where the small print was: colour from round it, with its grain.
gone = np.zeros((1024, 1024), np.uint8)
gone[int(y0) - 6 : int(y1) + 6, int(x0) - 8 : int(x1) + 10] = 1
hood_s = cv2.resize(hood, (1024, 1024), interpolation=cv2.INTER_AREA)
gone[cv2.erode(hood_s, np.ones((7, 7))) > 200] = 0
cloth = photo[..., :3].copy()
inside = photo[..., 3] > 250
cloth_ok = inside & (gone == 0)
level, have = np.zeros_like(cloth), np.zeros((1024, 1024, 1), np.float32)
for sigma in (6, 14, 32, 70, 140):
    w = blur(cloth_ok.astype(np.float32), sigma)[..., None]
    c = blur(cloth * cloth_ok[..., None], sigma) / (w + 1e-4)
    use = np.clip(w * 6, 0, 1) * (1 - have)
    level, have = level + c * use, have + use
level = blur(level / np.maximum(have, 1e-3), 5)
rand = np.random.default_rng(2)
grain = blur(rand.normal(0, 1, (1024, 1024)).astype(np.float32), 1.1)
grain /= grain.std()
join = blur(gone.astype(np.float32), 2.5)[..., None]
cloth = cloth * (1 - join) + level * join
SIZE = 1600
large = lambda a: cv2.resize(a, (SIZE, SIZE), interpolation=cv2.INTER_LANCZOS4)
cloth = large(np.where(inside[..., None], cloth, cv2.dilate(cloth * inside[..., None].astype(np.float32), np.ones((9, 9)))))
# The photo is soft: a knit's fine grain is what the eye misses up close.
fine = rand.normal(0, 1, (SIZE, SIZE)).astype(np.float32)
knit = blur(fine, 0.8) - blur(fine, 2.4)
knit = cv2.GaussianBlur(knit, (0, 0), sigmaX=0.4, sigmaY=1.1)
knit /= knit.std()
sharp = cloth + 0.7 * (cloth - blur(cloth, 2.2))
lit = np.clip(sharp.mean(-1, keepdims=True) / 90, 0.25, 1)
sharp = sharp + knit[..., None] * 3.2 * lit
cloth_there = cv2.warpAffine(
    sharp.astype(np.float32),
    np.float32([[SHARP * 1024 / SIZE, 0, -x0 * SHARP], [0, SHARP * 1024 / SIZE, -y0 * SHARP]]),
    box,
    flags=cv2.INTER_CUBIC,
)
# Beyond the torn edge the turning spiral must not show: cloth goes over it.
disc = np.zeros((H * K, W * K), np.uint8)
cv2.circle(disc, tuple(int(v * K) for v in MID), int((REACH + 12) * K), 255, -1, cv2.LINE_AA)
beyond = lay(disc.astype(np.float32) / 255) * (1 - on_all)
colour = on_colour * folds * on_all[..., None] + cloth_there * (1 - on_all[..., None])
under_hood = over[..., None]
colour = colour * (1 - under_hood) + cloth_there * under_hood
alpha = np.where(beyond > 0.02, np.maximum(on_shape, beyond), on_shape)
alpha = np.maximum(alpha * (1 - over), beyond * over)
save("print.webp", np.dstack([colour, alpha * 255]), 78)

cut = np.clip((blur(large(photo[..., 3]), 2.4) / 255 - 0.62) * 3.2 + 0.5, 0, 1)
save("hoodie.webp", np.dstack([sharp, cut * 255]), 76)

# --- where they go, as shares of the hoodie's box ------------------------------
part = lambda v: round(float(v) / 1024 * 100, 3)
ring = np.float32([[MID, MID + [REACH, 0], MID + [0, REACH]]])
eye, right, down = cv2.perspectiveTransform(ring, fit)[0]
print("print ", dict(left=part(x0), top=part(y0), width=part(x1 - x0), height=part(y1 - y0)))
across, tall = right[0] - eye[0], down[1] - eye[1]
print("spiral", dict(left=part(eye[0] - across), top=part(eye[1] - across), width=part(2 * across)),
      "squash", round(float(tall / across), 4), "eye", part(eye[0]), part(eye[1]))
lit_mid = fall[int(eye[1] - y0), int(eye[0] - x0)]
print("light on the spiral", round(float(lit_mid), 2), "torn", int(torn.sum()))

# --- the five prints -----------------------------------------------------------
for n in range(1, 6):
    raw = np.array(Image.open(IMAGES / f"worlds/mind-0{n}-whole.webp").convert("RGBA"))
    # Stray lines beside the title, and along the top.
    raw[:560, :14, 3] = raw[:560, -14:, 3] = 0
    raw[:8, :, 3] = 0
    # And the thin upright edges of the sheet it was cut from.
    _, parts, boxes, _ = cv2.connectedComponentsWithStats((raw[..., 3] > 12).astype(np.uint8), connectivity=8)
    for i in range(1, len(boxes)):
        if boxes[i, 2] <= 14 and boxes[i, 3] > 130:
            print("  world", n, "stray edge", boxes[i, :4].tolist())
            raw[cv2.dilate((parts == i).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0, 3] = 0
    art = Image.fromarray(raw).resize((1024, 1390), Image.LANCZOS)
    art = art.crop(art.getchannel("A").point(lambda a: 255 if a > 40 else 0).getbbox())
    art.thumbnail((620, 860), Image.LANCZOS)
    art.save(OUT / f"world-0{n}.webp", quality=80, method=6)

if len(sys.argv) > 1:
    show = pathlib.Path(sys.argv[1])
    Image.open(OUT / "spiral.webp").save(show / "p-spiral.png")
    Image.open(OUT / "print.webp").save(show / "p-print.png")
    Image.open(OUT / "hoodie.webp").save(show / "p-hoodie.png")
