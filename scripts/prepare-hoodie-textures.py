"""Prepare seamless PBR textures and print decals for the 3D hoodie models.

Run from the repo root:

    python scripts/prepare-hoodie-textures.py

Inputs:
  docs/material/psychedelic-minds/print-plates/*.webp   (PDF slide crops)
  public/images/brand/logo.png                          (CREW chest mark)

Outputs:
  docs/material/generated/hoodie-fabric-albedo.png      (source artwork)
  public/models/hoodies/textures/*.png                  (runtime assets)
"""

from __future__ import annotations

import math
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE_PLATES = ROOT / "docs/material/psychedelic-minds/print-plates"
SOURCE_LOGO = ROOT / "public/images/brand/logo.png"
GENERATED = ROOT / "docs/material/generated"
OUT = ROOT / "public/models/hoodies/textures"
PLATE_OUT = OUT / "prints"
SIZE = 512


def save_png(image: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, optimize=True)


def _jpeg_bytes(image: Image.Image) -> bytes:
    import io

    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=88, optimize=True, progressive=True)
    return buffer.getvalue()


def normal_from_height(height: np.ndarray, strength: float) -> Image.Image:
    """Tangent-space normal map from a periodic height field."""
    dy, dx = np.gradient(height)
    nx = -dx * strength
    ny = -dy * strength
    nz = np.ones_like(height)
    length = np.sqrt(nx * nx + ny * ny + nz * nz)
    rgb = np.stack(
        [
            (nx / length * 0.5 + 0.5) * 255,
            (ny / length * 0.5 + 0.5) * 255,
            (nz / length * 0.5 + 0.5) * 255,
        ],
        axis=-1,
    ).astype(np.uint8)
    return Image.fromarray(rgb, "RGB")


def make_fabric() -> tuple[Image.Image, Image.Image, Image.Image]:
    """Plain-weave loopback fleece: seamless height, albedo and roughness."""
    y, x = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32)
    cell = 8.0
    col = np.floor(x / cell).astype(np.int32)
    row = np.floor(y / cell).astype(np.int32)
    horizontal_over = ((col + row) & 1) == 0

    # Yarns are arched cylinders; alternating over/under creates the weave.
    h_horizontal = np.sin(np.pi * (y % cell) / cell)
    h_vertical = np.sin(np.pi * (x % cell) / cell)
    weave = np.where(horizontal_over, h_horizontal, h_vertical)

    # Deterministic fibre noise (periodic because it is generated on the grid).
    rng = np.random.default_rng(20261129)
    noise = rng.normal(0.0, 1.0, (SIZE, SIZE)).astype(np.float32)
    # Cheap separable blur keeps the noise fibrous rather than pixel speckle.
    kernel = np.array([1, 2, 3, 2, 1], dtype=np.float32) / 9.0
    fibre = np.apply_along_axis(lambda v: np.convolve(v, kernel, "same"), 0, noise)
    fibre = np.apply_along_axis(lambda v: np.convolve(v, kernel, "same"), 1, fibre)

    height = 0.55 * weave + 0.18 * fibre + 0.27

    # Neutral albedo: tinting in the glTF material produces each colourway.
    shade = 1.0 + 0.055 * (height - height.mean()) + 0.022 * fibre
    base = np.stack(
        [shade * 0.99, shade * 0.975, shade * 0.95], axis=-1
    )
    base = np.clip(base * (212.0 / 255.0), 0, 1)
    albedo = Image.fromarray((base * 255).astype(np.uint8), "RGB")

    normal = normal_from_height(height, strength=2.6)

    rough = np.clip(0.83 + 0.09 * (1.0 - weave) + 0.02 * fibre, 0.72, 0.96)
    rough_rgb = np.repeat((rough * 255).astype(np.uint8)[:, :, None], 3, axis=2)
    return albedo, normal, Image.fromarray(rough_rgb, "RGB")


def make_rib_normal() -> Image.Image:
    """Vertical 2x2 ribbing for cuffs, hem and the hood edge."""
    y, x = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32)
    height = 0.5 + 0.5 * np.cos(2.0 * math.pi * x / 11.0)
    height += 0.05 * np.sin(2.0 * math.pi * y / 37.0)
    return normal_from_height(height, strength=3.3)


def prepare_plates() -> list[dict[str, object]]:
    manifest: list[dict[str, object]] = []
    ids = [
        "mind-01",
        "mind-02",
        "mind-03",
        "mind-04",
        "mind-05",
    ]
    for piece_id, source in zip(ids, sorted(SOURCE_PLATES.glob("*.webp")), strict=True):
        image = Image.open(source).convert("RGB")
        width, height = image.size
        # Remove the PDF export margin so the DTG print fills the back panel.
        crop = image.crop(
            (
                int(width * 0.035),
                int(height * 0.025),
                int(width * 0.965),
                int(height * 0.965),
            )
        )
        crop = crop.resize((512, 684), Image.Resampling.LANCZOS)
        filename = f"{piece_id}-back-print.jpg"
        PLATE_OUT.mkdir(parents=True, exist_ok=True)
        crop.save(PLATE_OUT / filename, quality=86, optimize=True, progressive=True)
        manifest.append(
            {
                "id": piece_id,
                "plate": f"prints/{filename}",
                "source": str(source.relative_to(ROOT)).replace("\\", "/"),
            }
        )
    return manifest


def prepare_logo() -> None:
    logo = Image.open(SOURCE_LOGO).convert("RGBA")
    alpha = logo.getchannel("A")
    bbox = alpha.getbbox()
    if bbox:
        pad = 8
        bbox = (
            max(0, bbox[0] - pad),
            max(0, bbox[1] - pad),
            min(logo.width, bbox[2] + pad),
            min(logo.height, bbox[3] + pad),
        )
        logo = logo.crop(bbox)
    logo.thumbnail((360, 180), Image.Resampling.LANCZOS)
    save_png(logo, OUT / "crew-chest-mark.png")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    GENERATED.mkdir(parents=True, exist_ok=True)
    albedo, normal, roughness = make_fabric()
    save_png(albedo, GENERATED / "hoodie-fabric-albedo.png")
    (OUT / "fabric-albedo.jpg").write_bytes(
        _jpeg_bytes(albedo)
    )
    save_png(normal, OUT / "fabric-normal.png")
    save_png(roughness, OUT / "fabric-roughness.png")
    save_png(make_rib_normal(), OUT / "rib-normal.png")
    prepare_logo()
    plates = prepare_plates()
    print(
        "Prepared hoodie textures: 5 files + "
        f"{len(plates)} print plates in {OUT.relative_to(ROOT)}"
    )


if __name__ == "__main__":
    main()
