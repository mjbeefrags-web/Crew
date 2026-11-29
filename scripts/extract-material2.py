"""Extract the three new CREW concepts and their hoodies from the client PDFs.

Source: docs/material 2/CREW_New_Options.pdf (pages are 1920x1080 screenshots).
Output: public/images/drops/crew-new-options/{art,hoodies}/{*,thumbs/} as WebP.
"""

from io import BytesIO
from pathlib import Path

import fitz
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs" / "material 2" / "CREW_New_Options.pdf"
OUT = ROOT / "public" / "images" / "drops" / "crew-new-options"
PREVIEW = Path(r"C:\Users\BEAST\AppData\Local\Temp\opencode\material2-extract.jpg")

# Crop boxes are in rendered 1920x1080 page coordinates.
ART = {
    "time-doesnt-exist-here": (2, (1170, 70, 1834, 1010)),
    "unfinished-evolution": (4, (1170, 68, 1834, 970)),
    "too-many-tabs": (6, (1170, 70, 1834, 974)),
}
HOODIES = {
    "time-doesnt-exist-here": (3, {
        "black": (110, 186, 940, 950),
        "white": (984, 188, 1382, 540),
        "deep-red": (1400, 188, 1810, 540),
        "chocolate-brown": (984, 610, 1382, 980),
        "petrol-blue": (1400, 610, 1810, 980),
    }),
    "unfinished-evolution": (5, {
        "black": (110, 186, 940, 950),
        "white": (984, 188, 1382, 540),
        "deep-red": (1400, 188, 1810, 540),
        "chocolate-brown": (984, 610, 1382, 980),
        "petrol-blue": (1400, 610, 1810, 980),
    }),
    "too-many-tabs": (7, {
        "black": (110, 186, 940, 950),
        "white": (984, 188, 1382, 540),
        "deep-red": (1400, 188, 1810, 540),
        "chocolate-brown": (984, 610, 1382, 980),
        "petrol-blue": (1400, 610, 1810, 980),
    }),
}

COLOURS = ["black", "white", "deep-red", "chocolate-brown", "petrol-blue"]


def page_image(document, number):
    pixmap = document[number - 1].get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
    return Image.open(BytesIO(pixmap.tobytes("png"))).convert("RGB")


def save(image, path, width=None, quality=80):
    path.parent.mkdir(parents=True, exist_ok=True)
    output = image
    if width and image.width > width:
        ratio = width / image.width
        output = image.resize((width, round(image.height * ratio)), Image.LANCZOS)
    output.save(path, "WEBP", quality=quality, method=6)


def main():
    document = fitz.open(SOURCE)
    previews = []
    for slug, (page_number, box) in ART.items():
        image = page_image(document, page_number).crop(box)
        save(image, OUT / "art" / f"{slug}.webp", width=900)
        save(image, OUT / "art" / "thumbs" / f"{slug}.webp", width=420)
        previews.append((f"art {slug}", image))
    for slug, (page_number, boxes) in HOODIES.items():
        page = page_image(document, page_number)
        for colour, box in boxes.items():
            image = page.crop(box)
            save(image, OUT / "hoodies" / f"{slug}-{colour}.webp", width=800)
            save(
                image,
                OUT / "hoodies" / "thumbs" / f"{slug}-{colour}.webp",
                width=360,
            )
            if colour == "black":
                previews.append((f"hoodie {slug}", image))

    # Contact sheet so the crops can be checked at a glance.
    cell_w, cell_h = 300, 420
    sheet = Image.new("RGB", (cell_w * 3, cell_h * 2), (20, 20, 20))
    draw = ImageDraw.Draw(sheet)
    for index, (label, image) in enumerate(previews):
        thumb = image.copy()
        thumb.thumbnail((cell_w - 10, cell_h - 30))
        x, y = (index % 3) * cell_w, (index // 3) * cell_h
        sheet.paste(thumb, (x + 5, y + 25))
        draw.text((x + 5, y + 5), label, fill=(200, 240, 80))
    sheet.save(PREVIEW, quality=85)
    print(f"Wrote {len(ART)} artworks and {len(HOODIES) * len(COLOURS)} hoodies")
    print(f"Preview: {PREVIEW}")


if __name__ == "__main__":
    main()
