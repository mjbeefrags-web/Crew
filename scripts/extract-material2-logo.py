"""Turn the two supplied CREW logo plates into transparent, colour-swappable marks."""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs" / "material 2"
OUT = ROOT / "public" / "images" / "brand"

# Background and mark colours sampled from the supplied plates.
PLATES = [
    ("logo lime green.png", (201, 239, 104), (24, 24, 24), "logo-mark-dark.png"),
    ("logo black back ground.png", (28, 28, 28), (201, 239, 104), "logo-mark-lime.png"),
]


def distance(a, b):
    return sum((x - y) ** 2 for x, y in zip(a[:3], b[:3])) ** 0.5


def main():
    for filename, background, mark, output in PLATES:
        image = Image.open(SOURCE / filename).convert("RGBA")
        pixels = image.load()
        span = max(1.0, distance(background, mark))
        for y in range(image.height):
            for x in range(image.width):
                pixel = pixels[x, y]
                alpha = min(255, round(255 * distance(pixel[:3], background) / span))
                pixels[x, y] = (*mark, alpha)
        image.save(OUT / output, "PNG", optimize=True)
        print(f"{filename} -> {output} ({image.width}x{image.height})")


if __name__ == "__main__":
    main()
