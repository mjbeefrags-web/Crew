"""A small copy of every studio photo, <id>-<colour>-120.webp, for the colour
and print buttons in the Shop and on the product page.

    python scripts/colour-thumbs.py
"""

from pathlib import Path

from PIL import Image

STUDIO = Path(__file__).resolve().parent.parent / "public/images/drops/studio"

for photo in STUDIO.glob("mind-??-*.webp"):
    if photo.stem.rsplit("-", 1)[1].isdigit():
        continue
    small = Image.open(photo).convert("RGB").resize((120, 150), Image.LANCZOS)
    small.save(photo.with_name(f"{photo.stem}-120.webp"), quality=80, method=6)
