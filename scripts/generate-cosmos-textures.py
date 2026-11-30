"""Generate small realistic space textures for the navbar solar system.

Run from the repo root:

    python scripts/generate-cosmos-textures.py

Outputs 256px RGBA sprites in public/images/brand/cosmos/. They are painted
once, cached by the browser, and only transformed/animated in CSS.
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/images/brand/cosmos"
SIZE = 256


def smooth_noise(size: int, cells: int, seed: int) -> np.ndarray:
    """Bicubic-smoothed value noise in [0, 1]."""
    rng = np.random.default_rng(seed)
    small = rng.random((cells, cells), dtype=np.float32)
    image = Image.fromarray((small * 255).astype(np.uint8), "L")
    image = image.resize((size, size), Image.Resampling.BICUBIC)
    return np.asarray(image, dtype=np.float32) / 255.0


def fbm(size: int, seed: int) -> np.ndarray:
    return (
        0.52 * smooth_noise(size, 5, seed)
        + 0.28 * smooth_noise(size, 12, seed + 1)
        + 0.14 * smooth_noise(size, 28, seed + 2)
        + 0.06 * smooth_noise(size, 64, seed + 3)
    )


def sphere(size: int) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    axis = np.linspace(-1, 1, size, dtype=np.float32)
    x, y = np.meshgrid(axis, axis)
    r2 = x * x + y * y
    z = np.sqrt(np.maximum(0.0, 1.0 - r2))
    # Light from upper-left, soft terminator like a real lit sphere.
    lambert = np.clip(0.72 * z - 0.34 * x - 0.28 * y, 0, 1)
    shade = 0.16 + 0.84 * lambert
    alpha = np.clip((1.02 - np.sqrt(r2)) * size * 0.5, 0, 1)
    return x, y, z, shade * alpha[:, :, None]


def rgba(rgb: np.ndarray, mask: np.ndarray) -> Image.Image:
    array = np.concatenate(
        [np.clip(rgb, 0, 255), np.clip(mask * 255, 0, 255)[:, :, None]], axis=-1
    ).astype(np.uint8)
    return Image.fromarray(array, "RGBA")


def save(name: str, image: Image.Image) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    image.save(OUT / name, optimize=True)


def planet(name: str, palette: list[tuple[int, int, int]], seed: int, bands: bool = False,
           spot: bool = False, polar: bool = False) -> None:
    x, _y, _z, lit = sphere(SIZE)
    noise = fbm(SIZE, seed)
    if bands:
        band = (0.5 + 0.5 * np.sin(x * 0.0 + np.linspace(0, 42, SIZE)[:, None] + noise * 3.2))
        noise = 0.55 * noise + 0.45 * band
    colors = np.asarray(palette, dtype=np.float32)
    index = np.clip((noise * len(colors)).astype(int), 0, len(colors) - 1)
    rgb = colors[index]
    if spot:
        s = np.exp(-(((x - 0.34) / 0.26) ** 2 + ((np.linspace(-1, 1, SIZE)[:, None] + 0.18) / 0.13) ** 2))
        rgb = rgb * (1 - s[:, :, None] * 0.75) + np.array([196, 92, 70]) * s[:, :, None] * 0.75
    if polar:
        axis = np.linspace(-1, 1, SIZE, dtype=np.float32)
        yy = axis[:, None]
        cap = np.clip((np.abs(yy) - 0.78) * 5, 0, 1)
        rgb = rgb * (1 - cap[:, :, None]) + np.array([236, 240, 236]) * cap[:, :, None]
    save(name, rgba(rgb * lit / 255.0 * 255.0 if False else rgb * (lit / 255.0), np.clip(lit / 255.0, 0, 1) * 0 + 1))


def planet_simple(name: str, palette: list[tuple[int, int, int]], seed: int,
                  bands: bool = False, spot: bool = False, polar: bool = False) -> None:
    x, _y, _z, lit_alpha = sphere(SIZE)
    # sphere() returns shade folded into lit_alpha; recover alpha separately.
    axis = np.linspace(-1, 1, SIZE, dtype=np.float32)
    xx, yy = np.meshgrid(axis, axis)
    r = np.sqrt(xx * xx + yy * yy)
    zz = np.sqrt(np.maximum(0, 1 - r * r))
    lambert = np.clip(0.72 * zz - 0.34 * xx - 0.28 * yy, 0, 1)
    shade = 0.16 + 0.84 * lambert
    alpha = np.clip((1.0 - r) * SIZE * 0.5, 0, 1)

    noise = fbm(SIZE, seed)
    if bands:
        v = np.linspace(0, 46, SIZE, dtype=np.float32)[:, None]
        band = 0.5 + 0.5 * np.sin(v + noise * 3.4)
        noise = 0.52 * noise + 0.48 * band
    colors = np.asarray(palette, dtype=np.float32)
    index = np.clip((noise * len(colors)).astype(int), 0, len(colors) - 1)
    rgb = colors[index].copy()
    if spot:
        s = np.exp(-(((xx - 0.32) / 0.3) ** 2 + ((yy + 0.16) / 0.14) ** 2))
        rgb = rgb * (1 - s[:, :, None] * 0.7) + np.array([198, 96, 72]) * s[:, :, None] * 0.7
    if polar:
        cap = np.clip((np.abs(yy) - 0.8) * 6, 0, 1)
        rgb = rgb * (1 - cap[:, :, None]) + np.array([238, 240, 235]) * cap[:, :, None]
    rgb = rgb * shade[:, :, None]
    save(name, rgba(rgb, alpha))


def star(name: str, seed: int, core: tuple[int, int, int], glow: tuple[int, int, int]) -> None:
    axis = np.linspace(-1, 1, SIZE, dtype=np.float32)
    xx, yy = np.meshgrid(axis, axis)
    r = np.sqrt(xx * xx + yy * yy)
    gran = fbm(SIZE, seed)
    limb = np.clip(1.08 - r, 0, 1) ** 0.45
    surface = np.asarray(core, dtype=np.float32)[None, None, :] * (0.78 + 0.32 * gran)[:, :, None]
    surface = surface * limb[:, :, None]
    corona = np.clip((1.35 - r) / 1.35, 0, 1) ** 2.2
    outer = np.asarray(glow, dtype=np.float32)[None, None, :] * corona[:, :, None] * 0.55
    rgb = np.maximum(surface, outer)
    alpha = np.clip((1.36 - r) * 2.2, 0, 1)
    save(name, rgba(rgb, alpha))


def moon(name: str, seed: int) -> None:
    axis = np.linspace(-1, 1, SIZE, dtype=np.float32)
    xx, yy = np.meshgrid(axis, axis)
    r = np.sqrt(xx * xx + yy * yy)
    z = np.sqrt(np.maximum(0, 1 - r * r))
    base = fbm(SIZE, seed)
    # Craters: dark rings around randomly placed centres.
    rng = np.random.default_rng(seed + 40)
    craters = np.zeros_like(base)
    for _ in range(26):
        cx, cy = rng.uniform(-0.82, 0.82, 2)
        radius = rng.uniform(0.035, 0.14)
        d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
        craters += np.exp(-((d - radius) / (radius * 0.28)) ** 2) * 0.4
        craters -= np.exp(-(d / (radius * 0.6)) ** 2) * 0.22
    grey = np.clip(0.58 + 0.26 * base - craters, 0.12, 0.95)
    rgb = np.stack([grey * 224, grey * 221, grey * 210], axis=-1)
    shade = np.clip(0.72 * z - 0.34 * xx - 0.28 * yy, 0, 1)
    rgb *= (0.2 + 0.8 * shade)[:, :, None]
    alpha = np.clip((1.0 - r) * SIZE * 0.5, 0, 1)
    save(name, rgba(rgb, alpha))


def blackhole(name: str, seed: int) -> None:
    axis = np.linspace(-1, 1, SIZE, dtype=np.float32)
    xx, yy = np.meshgrid(axis, axis)
    # Disk is seen at an angle; photon ring stays circular.
    r = np.sqrt(xx * xx + (yy / 0.42) ** 2)
    rr = np.sqrt(xx * xx + yy * yy)
    rng = np.random.default_rng(seed)
    turb = smooth_noise(SIZE, 9, seed)
    disk = np.exp(-(((r - 0.56) / 0.13) ** 2)) * (0.7 + 0.5 * turb)
    # Doppler beaming: left side brighter.
    beaming = np.clip(0.55 - 0.5 * xx, 0.12, 1.15)
    hot = np.asarray([255, 226, 170], dtype=np.float32)
    cool = np.asarray([196, 88, 54], dtype=np.float32)
    mix = np.clip(0.5 + 0.5 * xx, 0, 1)[:, :, None]
    disk_rgb = (hot * (1 - mix) + cool * mix) * disk[:, :, None] * beaming[:, :, None]
    photon = np.exp(-(((rr - 0.36) / 0.035) ** 2))[:, :, None] * np.array([255, 246, 224])
    core = (rr < 0.33).astype(np.float32)[:, :, None]
    rgb = np.maximum(disk_rgb, photon)
    rgb = rgb * (1 - core)
    glow = np.exp(-((rr - 0.6) ** 2) / 0.18)[:, :, None] * np.array([120, 56, 110]) * 0.32
    rgb = np.maximum(rgb, glow)
    alpha = np.clip((1.22 - rr) * 2.4, 0, 1)
    image = rgba(rgb, alpha).filter(ImageFilter.GaussianBlur(0.5))
    save(name, image)


def galaxy(name: str, seed: int) -> None:
    axis = np.linspace(-1, 1, SIZE, dtype=np.float32)
    xx, yy = np.meshgrid(axis, axis)
    r = np.sqrt(xx * xx + yy * yy)
    theta = np.arctan2(yy, xx)
    rng = np.random.default_rng(seed)

    # Two logarithmic spiral arms with soft falloff.
    arms = np.zeros_like(r)
    for phase in (0.0, np.pi):
        spiral_theta = 2.6 * np.log(r + 0.045) + phase
        delta = np.angle(np.exp(1j * (theta - spiral_theta)))
        arms += np.exp(-((delta / 0.42) ** 2)) * np.exp(-r * 1.5)

    core = np.exp(-((r / 0.16) ** 2))
    palette = np.array([182, 156, 255], dtype=np.float32)
    pink = np.array([242, 160, 196], dtype=np.float32)
    blue = np.array([131, 214, 239], dtype=np.float32)
    rgb = (
        palette[None, None, :] * arms[:, :, None] * 0.9
        + pink[None, None, :] * core[:, :, None]
        + blue[None, None, :] * arms[:, :, None] * (r[:, :, None] * 0.6)
    )

    # Scattered stars with small glows across the disc.
    for _ in range(90):
        radius = rng.uniform(0.05, 0.98)
        angle = rng.uniform(0, 2 * np.pi)
        sx = int((radius * np.cos(angle) * 0.5 + 0.5) * (SIZE - 1))
        sy = int((radius * np.sin(angle) * 0.5 + 0.5) * (SIZE - 1))
        brightness = rng.uniform(0.35, 1.0)
        y0 = max(0, sy - 2)
        y1 = min(SIZE, sy + 3)
        x0 = max(0, sx - 2)
        x1 = min(SIZE, sx + 3)
        rgb[y0:y1, x0:x1] += brightness * 190

    alpha = np.clip((1.18 - r) * 2.6, 0, 1)
    save(name, rgba(rgb, alpha))


def main() -> None:
    planet_simple("planet-earth.png", [(28, 74, 132), (46, 118, 154), (66, 150, 174),
                                       (96, 142, 92), (176, 158, 108), (238, 240, 236)], 11, polar=True)
    planet_simple("planet-mars.png", [(96, 42, 34), (154, 70, 48), (196, 104, 70),
                                      (222, 150, 110)], 22, polar=True)
    planet_simple("planet-saturn.png", [(176, 142, 96), (214, 184, 132), (238, 216, 170),
                                        (196, 166, 118)], 33, bands=True)
    planet_simple("planet-jupiter.png", [(120, 96, 160), (180, 206, 120), (226, 214, 176),
                                         (196, 122, 90), (238, 232, 210)], 44, bands=True, spot=True)
    planet_simple("planet-mercury.png", [(86, 80, 76), (126, 118, 110), (160, 150, 140)], 111)
    planet_simple("planet-venus.png", [(172, 132, 84), (206, 170, 116), (236, 208, 156)], 122)
    planet_simple("planet-uranus.png", [(86, 170, 190), (126, 206, 224), (178, 230, 238)], 133, bands=True)
    planet_simple("planet-neptune.png", [(40, 70, 150), (64, 104, 186), (104, 148, 214)], 144, bands=True)
    star("sun.png", 101, (255, 248, 220), (255, 168, 72))
    galaxy("galaxy.png", 202)
    moon("moon.png", 55)
    star("star-white.png", 66, (255, 246, 214), (255, 198, 120))
    star("star-lime.png", 77, (232, 255, 186), (176, 226, 96))
    star("star-pink.png", 88, (255, 220, 232), (226, 132, 176))
    blackhole("blackhole.png", 99)
    print(f"Generated {len(list(OUT.glob('*.png')))} cosmos textures in {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
