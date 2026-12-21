"""The objects that pop out from behind each piece as the shop scrolls.

Six cutouts per print, taken from the world sheets (scripts/cut-worlds.py) and
laid side by side in one small file: public/images/pops/<id>.webp, six square
cells in a row. Nothing is drawn here: every pixel is the print's.

  python scripts/cut-pops.py
"""
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
WORLDS = ROOT / "public/images/worlds"
OUT = ROOT / "public/images/pops"
CELL = 224
PICK = {
    "mind-01": ["clock-mint", "controller", "dreamer", "clock-red", "skateboard", "clock-melt"],
    "mind-02": ["eye-h", "tv", "clock-melt", "eye-l", "drone", "paris"],
    "mind-03": ["tv-skate", "tv-guitar", "tv-headphones", "tv-chef", "bubble", "tv-game"],
    "mind-04": ["disco", "note-d", "cassette", "cd", "eye", "vinyl-b"],
    "mind-05": ["hourglass", "planet-pink", "keyhole", "round-door", "cloud-a", "fridge"],
}

scenes = json.loads((ROOT / "src/crew/world/scenes.json").read_text("utf8"))
OUT.mkdir(parents=True, exist_ok=True)
for world, names in PICK.items():
    sheet = Image.open(WORLDS / f"{world}-cutouts.webp").convert("RGBA")
    strip = Image.new("RGBA", (CELL * len(names), CELL))
    for i, name in enumerate(names):
        u0, v0, u1, v1 = scenes[world]["cutouts"][name]["uv"]
        w, h = sheet.size
        cut = sheet.crop((round(u0 * w), round(v0 * h), round(u1 * w), round(v1 * h)))
        cut.thumbnail((CELL - 4, CELL - 4), Image.LANCZOS)
        strip.alpha_composite(cut, (i * CELL + (CELL - cut.width) // 2, (CELL - cut.height) // 2))
    strip.save(OUT / f"{world}.webp", quality=80, method=6)
