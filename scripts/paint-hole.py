"""Paint what Home's black hole is made of, out of the five prints.

    python scripts/paint-hole.py [preview folder]

Writes
  public/images/hole/gas.webp     the glowing disk, unrolled: round it across
                                  (it wraps), inner edge at the top. Strands
                                  side by side, each in one print's own colour.
  public/images/hole/things.webp  eight objects cut from the prints, in a row.
  src/crew/data/hole.json         the colours used, for the shader and the
                                  lighter version of the hole.
Every colour is the commonest strong one of its hue in that print.
"""

import colorsys
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

ROOT = Path(__file__).resolve().parent.parent
WORLDS = ROOT / "public/images/worlds"
THINGS = ROOT / "public/images/things"
OUT = ROOT / "public/images/hole"
W, H = 1024, 256
CELL = 128

# The hues each print brings (degrees), two or three of its own.
HUES = {
    "mind-01": (42, 20),  # the glass's gold, the sun's orange
    "mind-02": (155, 312),  # the whirlpool's green, the swirl's magenta
    "mind-03": (322, 283),  # the ring's pink and violet
    "mind-04": (183, 352),  # the headphones' teal, the dripping red
    "mind-05": (48, 195),  # the shutters' yellow, the fridge's blue
}
# Round the disk from the inner edge out. Neighbours are never of one print
# and never next to each other in the rainbow.
ORDER = [
    ("mind-01", 0), ("mind-03", 0), ("mind-04", 0), ("mind-01", 1),
    ("mind-03", 1), ("mind-05", 0), ("mind-02", 1), ("mind-02", 0),
    ("mind-04", 1), ("mind-05", 1),
]  # fmt: skip
# (object, whose print it is on, which of that print's colours it leaves)
MEALS = [
    ("clock", "mind-01", 1), ("eye", "mind-02", 1), ("tv-bars", "mind-03", 0),
    ("vinyl", "mind-04", 1), ("round-door", "mind-05", 0),
    ("hourglass", "mind-01", 0), ("disco", "mind-04", 0), ("keyhole", "mind-05", 1),
]  # fmt: skip


def colour_of(piece, hue):
    """The print's commonest strong colour near this hue."""
    rgb = []
    for name in ("print", "cutouts"):
        im = np.asarray(Image.open(WORLDS / f"{piece}-{name}.webp").convert("RGBA").resize((512, 768)))
        rgb.append(im[im[..., 3] > 220][:, :3])
    rgb = np.concatenate(rgb)
    hsv = np.array([colorsys.rgb_to_hsv(*(p / 255)) for p in np.unique(rgb // 6 * 6 + 3, axis=0)])
    keys, counts = np.unique(rgb // 6 * 6 + 3, axis=0, return_counts=True)
    off = np.abs((hsv[:, 0] * 360 - hue + 180) % 360 - 180)
    fit = (off < 14) & (hsv[:, 1] > 0.55) & (hsv[:, 2] > 0.6)
    if not fit.any():
        raise SystemExit(f"{piece} has no strong colour near {hue}")
    weight = counts * hsv[:, 1] ** 2 * hsv[:, 2] * fit
    near = np.argsort(weight)[-24:]
    return np.average(keys[near], axis=0, weights=weight[near])


def noise(rng, along, across):
    """Smooth noise, longer round the disk than across it, that wraps."""
    n = gaussian_filter(rng.standard_normal((H, W)), (across, along), mode=("nearest", "wrap"))
    return (n - n.mean()) / n.std()


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def gas(colours):
    rng = np.random.default_rng(5)
    v, u = np.mgrid[0:H, 0:W] / np.array([H, W])[:, None, None]
    # One turn of the strands from the inner edge to the outer: whichever way
    # you cross the disk you cross every print.
    s = v * 8 + u * len(ORDER) + 0.75 * noise(rng, 60, 20) + 0.3 * noise(rng, 24, 8)
    # Strands are not all one width.
    s = s + 0.33 * np.sin(s * 2 * np.pi / 5) + 0.2 * np.sin(s * 2 * np.pi / 2 + 1)
    index = np.floor(s).astype(int) % len(ORDER)
    part = s - np.floor(s)
    linear = (np.array(colours) / 255) ** 2.2
    own, following = linear[index], linear[(index + 1) % len(ORDER)]
    # A narrow dark gap parts a strand from the next, so they never blend.
    blend = smooth(0.94, 1.0, part)[..., None]
    rgb = own * (1 - blend) + following * blend
    gap = 1 - 0.75 * np.exp(-(((part + 0.03) % 1 - 0.03) / 0.07) ** 2)
    body = np.sin(np.clip(part, 0, 1) * np.pi) ** 0.35

    clumps = np.clip(0.62 + 0.3 * noise(rng, 48, 12) + 0.16 * noise(rng, 18, 5), 0.08, 1.6)
    threads = np.zeros((H, W))
    for along, across, weight in ((90, 1.9, 0.5), (60, 1.0, 0.36), (34, 0.6, 0.2)):
        threads += weight * (1 - np.abs(np.tanh(noise(rng, along, across) * 0.9)))
    density = clumps * (0.3 + 1.15 * threads**1.7) * gap * (0.45 + 0.55 * body)
    density = np.clip(density / np.percentile(density, 99.3), 0, 1)
    # Brightness carries how much gas there is, the hue whose it is.
    rgb = rgb / rgb.max(axis=2, keepdims=True)
    return Image.fromarray((255 * (rgb * density[..., None]) ** (1 / 2.2)).astype(np.uint8))


def things():
    sheet = Image.new("RGBA", (CELL * len(MEALS), CELL))
    for i, (name, _, _) in enumerate(MEALS):
        im = Image.open(THINGS / f"{name}.webp").convert("RGBA")
        im = im.crop(im.getchannel("A").point(lambda a: 255 * (a > 20)).getbbox())
        im.thumbnail((CELL - 16, CELL - 16), Image.LANCZOS)
        sheet.paste(im, (i * CELL + (CELL - im.width) // 2, (CELL - im.height) // 2))
    return sheet


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    own = {piece: [colour_of(piece, hue) for hue in hues] for piece, hues in HUES.items()}
    painted = gas([own[piece][n] for piece, n in ORDER])
    painted.save(OUT / "gas.webp", quality=88, method=6)
    sheet = things()
    sheet.save(OUT / "things.webp", quality=86, method=6)
    as_hex = lambda c: "#%02x%02x%02x" % tuple(int(round(x)) for x in c)
    book = {
        "prints": {piece: [as_hex(c) for c in cs] for piece, cs in own.items()},
        "meals": [{"thing": t, "print": p, "colour": as_hex(own[p][n])} for t, p, n in MEALS],
    }
    path = ROOT / "src/crew/data/hole.json"
    path.write_text(json.dumps(book, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps(book["prints"]))
    for f in ("gas.webp", "things.webp"):
        print(f, (OUT / f).stat().st_size // 1024, "KB")
    if len(sys.argv) > 1:
        view = Image.new("RGB", (W, H + CELL), (40, 30, 60))
        view.paste(painted, (0, 0))
        view.paste(sheet, (0, H), sheet)
        view.save(Path(sys.argv[1]) / "hole-paint.png")


main()
