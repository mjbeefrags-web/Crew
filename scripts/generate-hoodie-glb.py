"""Build real, low-poly PBR .glb hoodie models for the Psychedelic Minds drop.

Run from the repo root:

    python scripts/prepare-hoodie-textures.py
    python scripts/generate-hoodie-glb.py

Outputs one self-contained GLB per design in public/models/hoodies/ plus a
manifest (hoodies.json). The meshes are indexed, share a single fabric material
per garment, and use mirrored-repeat PBR textures so a full-screen viewer needs
only a handful of draw calls.
"""

from __future__ import annotations

import json
import math
import struct
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
TEXTURES = ROOT / "public/models/hoodies/textures"
OUT = ROOT / "public/models/hoodies"

PIECES = [
    ("mind-01", "Out of Focus"),
    ("mind-02", "Life in Scroll"),
    ("mind-03", "The Gift Theory"),
    ("mind-04", "Lost in the Frequency"),
    ("mind-05", "Outsourced Mind"),
]

# Body profiles: y, x-radius, z-radius. The silhouette is a relaxed pullover.
BODY_Y = np.array([-0.86, -0.78, -0.60, -0.28, 0.05, 0.38, 0.66, 0.84, 0.97])
BODY_RX = np.array([0.50, 0.54, 0.57, 0.59, 0.60, 0.61, 0.60, 0.56, 0.44])
BODY_RZ = np.array([0.24, 0.26, 0.28, 0.29, 0.30, 0.30, 0.29, 0.27, 0.23])


def body_radii(y: float) -> tuple[float, float]:
    return float(np.interp(y, BODY_Y, BODY_RX)), float(np.interp(y, BODY_Y, BODY_RZ))


def surface(rows: list[list[tuple[float, float, float]]], uvs: list[list[tuple[float, float]]],
            outward: np.ndarray | None = None, center: np.ndarray | None = None) -> dict:
    """Grid surface with averaged normals and optional outward orientation."""
    grid = np.asarray(rows, dtype=np.float32)
    vertices = grid.reshape(-1, 3)
    uv = np.asarray(uvs, dtype=np.float32).reshape(-1, 2)
    rows_n, cols_n = grid.shape[:2]
    triangles: list[int] = []
    for r in range(rows_n - 1):
        for c in range(cols_n - 1):
            a = r * cols_n + c
            b = a + 1
            d = a + cols_n
            e = d + 1
            triangles.extend((a, b, e, a, e, d))
    indices = np.asarray(triangles, dtype=np.uint32)

    tri = vertices[indices.reshape(-1, 3)]
    face_normals = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    normals = np.zeros_like(vertices)
    flat_indices = indices.ravel()
    np.add.at(normals, flat_indices, np.repeat(face_normals, 3, axis=0))
    lengths = np.linalg.norm(normals, axis=-1, keepdims=True)
    normals = normals / np.maximum(lengths, 1e-8)

    if outward is not None:
        refs = (
            np.broadcast_to(outward, vertices.shape)
            if outward.ndim == 1
            else vertices - center
            if center is not None
            else outward
        )
        if float(np.mean(np.einsum("ij,ij->i", normals, refs))) < 0:
            normals = -normals
            indices = indices.reshape(-1, 3)[:, ::-1].ravel()
    elif center is not None:
        if float(np.mean(np.einsum("ij,ij->i", normals, vertices - center))) < 0:
            normals = -normals
            indices = indices.reshape(-1, 3)[:, ::-1].ravel()

    return {"positions": vertices, "normals": normals, "uvs": uv, "indices": indices}


def combine(parts: list[dict]) -> dict:
    positions, normals, uvs, indices = [], [], [], []
    offset = 0
    for part in parts:
        positions.append(part["positions"])
        normals.append(part["normals"])
        uvs.append(part["uvs"])
        indices.append(part["indices"] + offset)
        offset += len(part["positions"])
    return {
        "positions": np.concatenate(positions),
        "normals": np.concatenate(normals),
        "uvs": np.concatenate(uvs),
        "indices": np.concatenate(indices),
    }


def body_surface(y_values: np.ndarray, u_tiles: float = 3.0, v_tiles: float = 2.2, z_bias: float = 0.0) -> dict:
    cols = 33
    rows, uvs = [], []
    for y in y_values:
        rx, rz = body_radii(float(y))
        row, uv_row = [], []
        for c in range(cols):
            theta = 2.0 * math.pi * c / (cols - 1)
            back_fullness = -0.018 * max(0.0, -math.sin(theta))
            row.append((rx * math.cos(theta), float(y), rz * math.sin(theta) + back_fullness + z_bias))
            uv_row.append((u_tiles * c / (cols - 1), v_tiles * (float(y) + 0.86) / 1.83))
        rows.append(row)
        uvs.append(uv_row)
    return surface(rows, uvs, center=np.array([0, 0, 0], dtype=np.float32))


def sleeve_surface(side: int, start_ring: int = 0) -> dict:
    control = [
        (0.52, 0.78, 0.0, 0.205),
        (0.72, 0.70, 0.0, 0.20),
        (0.96, 0.45, 0.0, 0.18),
        (1.18, 0.06, 0.0, 0.16),
        (1.33, -0.36, 0.0, 0.145),
    ]
    rows_n, cols = 13, 17
    rows, uvs = [], []
    for r in range(rows_n):
        t = r / (rows_n - 1) * (len(control) - 1)
        i = min(int(t), len(control) - 2)
        f = t - i
        a, b = control[i], control[i + 1]
        cx, cy, cz = (a[k] * (1 - f) + b[k] * f for k in range(3))
        radius = a[3] * (1 - f) + b[3] * f
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = math.hypot(dx, dy) or 1.0
        bx, by = -dy / length, dx / length
        row, uv_row = [], []
        for c in range(cols):
            theta = 2.0 * math.pi * c / (cols - 1)
            x = side * cx + bx * radius * math.cos(theta)
            y = cy + by * radius * math.cos(theta)
            z = cz + radius * 0.92 * math.sin(theta)
            row.append((x, y, z))
            uv_row.append((2.0 * c / (cols - 1), 2.6 * r / (rows_n - 1)))
        rows.append(row)
        uvs.append(uv_row)
    index = slice(start_ring, None)
    return surface(rows[index], uvs[index], center=np.array([side * 0.9, 0.2, 0], dtype=np.float32))


def hood_surface(scale: float = 1.0, rows_n: int = 9, polar_range: tuple[float, float] = (0.10, 1.90)) -> dict:
    cols = 19
    rows, uvs = [], []
    for r in range(rows_n):
        polar = polar_range[0] + (polar_range[1] - polar_range[0]) * r / (rows_n - 1)
        row, uv_row = [], []
        for c in range(cols):
            azimuth = -math.pi / 2 + math.pi * c / (cols - 1)
            x = 0.44 * scale * math.sin(polar) * math.sin(azimuth)
            z = -0.34 * scale * math.sin(polar) * math.cos(azimuth) - 0.10
            y = 1.15 + 0.62 * scale * math.cos(polar)
            row.append((x, y, z))
            uv_row.append((2.4 * c / (cols - 1), 1.8 * r / (rows_n - 1)))
        rows.append(row)
        uvs.append(uv_row)
    return surface(rows, uvs, center=np.array([0, 1.10, -0.16], dtype=np.float32))


def patch(piece_id: str) -> dict:
    """Curved decal that follows the body surface (back or chest)."""
    back = piece_id == "back"
    rows_n, cols = (15, 13) if back else (5, 9)
    rows, uvs = [], []
    for r in range(rows_n):
        v = r / (rows_n - 1)
        y = (-0.20 + 1.14 * v) if back else (0.54 + 0.18 * v)
        rx, rz = body_radii(y)
        row, uv_row = [], []
        for c in range(cols):
            u = c / (cols - 1)
            x = ((-0.42 + 0.84 * u) if back else (-0.17 + 0.34 * u)) * rx / 0.60
            ratio = min(0.96, abs(x) / rx)
            z = rz * math.sqrt(1.0 - ratio * ratio)
            z = -z - 0.014 if back else z + 0.014
            row.append((x, y, z))
            uv_row.append((u, 1.0 - v))
        rows.append(row)
        uvs.append(uv_row)
    normal = np.array([0, 0, -1 if back else 1], dtype=np.float32)
    return surface(rows, uvs, outward=normal)


def pocket_surface() -> dict:
    rows_n, cols = 7, 9
    rows, uvs = [], []
    for r in range(rows_n):
        v = r / (rows_n - 1)
        y = -0.64 + 0.44 * v
        rx, rz = body_radii(y)
        row, uv_row = [], []
        for c in range(cols):
            u = c / (cols - 1)
            x = (-0.30 + 0.60 * u) * rx / 0.58
            ratio = min(0.96, abs(x) / rx)
            z = rz * math.sqrt(1.0 - ratio * ratio) + 0.010 + 0.006 * math.sin(math.pi * v)
            row.append((x, y, z))
            uv_row.append((1.4 * u, 0.9 * v))
        rows.append(row)
        uvs.append(uv_row)
    return surface(rows, uvs, outward=np.array([0, 0, 1], dtype=np.float32))


def tube(points: list[tuple[float, float, float]], radius: float, radial: int = 8) -> dict:
    rows, uvs = [], []
    for i, point in enumerate(points):
        previous = np.array(points[max(0, i - 1)], dtype=np.float32)
        following = np.array(points[min(len(points) - 1, i + 1)], dtype=np.float32)
        tangent = following - previous
        tangent /= np.linalg.norm(tangent) + 1e-8
        helper = np.array([0.0, 0.0, 1.0])
        if abs(float(tangent @ helper)) > 0.95:
            helper = np.array([0.0, 1.0, 0.0])
        b1 = np.cross(tangent, helper)
        b1 /= np.linalg.norm(b1) + 1e-8
        b2 = np.cross(tangent, b1)
        row, uv_row = [], []
        for c in range(radial + 1):
            theta = 2.0 * math.pi * c / radial
            vertex = np.array(point) + radius * (math.cos(theta) * b1 + math.sin(theta) * b2)
            row.append(tuple(float(v) for v in vertex))
            uv_row.append((2.0 * c / radial, 1.6 * i / (len(points) - 1)))
        rows.append(row)
        uvs.append(uv_row)
    return surface(rows, uvs, center=np.array(points[len(points) // 2], dtype=np.float32))


def drawstrings() -> dict:
    parts = []
    for side in (-1, 1):
        points = [
            (side * 0.12, 1.38, 0.02),
            (side * 0.13, 1.24, 0.13),
            (side * 0.14, 1.05, 0.21),
            (side * 0.13, 0.86, 0.23),
            (side * 0.12, 0.74, 0.22),
        ]
        parts.append(tube(points, 0.012))
        end = points[-1]
        tip = [
            (end[0] + 0.012 * math.cos(2 * math.pi * c / 8),
             end[1] + 0.008 * math.sin(2 * math.pi * c / 8),
             end[2] + 0.012 * math.sin(2 * math.pi * c / 8))
            for c in range(9)
        ]
        parts.append(tube([tip[0], end, tip[4]], 0.018, radial=8))
    return combine(parts)


def make_geometry() -> dict[str, dict]:
    garment = combine(
        [
            body_surface(BODY_Y),
            sleeve_surface(1),
            sleeve_surface(-1),
            hood_surface(),
            pocket_surface(),
        ]
    )
    ribbing = combine(
        [
            body_surface(np.array([-0.88, -0.82, -0.70])),
            body_surface(np.array([0.94, 0.985]), z_bias=-0.005),
            sleeve_surface(1, start_ring=10),
            sleeve_surface(-1, start_ring=10),
            hood_surface(scale=1.015, rows_n=3, polar_range=(1.72, 1.90)),
        ]
    )
    return {
        "Garment": garment,
        "Ribbing": ribbing,
        "HoodLining": hood_surface(scale=0.95, rows_n=5),
        "Drawstrings": drawstrings(),
        "BackPrint": patch("back"),
        "ChestMark": patch("chest"),
    }


class GlbBuilder:
    def __init__(self) -> None:
        self.binary = bytearray()
        self.buffer_views: list[dict] = []
        self.accessors: list[dict] = []

    def add_view(self, data: bytes, target: int | None = None) -> int:
        while len(self.binary) % 4:
            self.binary.append(0)
        offset = len(self.binary)
        self.binary.extend(data)
        view: dict[str, object] = {"buffer": 0, "byteOffset": offset, "byteLength": len(data)}
        if target is not None:
            view["target"] = target
        self.buffer_views.append(view)
        return len(self.buffer_views) - 1

    def add_accessor(self, array: np.ndarray, component_type: int, kind: str,
                     target: int | None = None, minmax: bool = False) -> int:
        if component_type == 5126:
            array = array.astype(np.float32)
            data = array.tobytes()
        elif component_type == 5125:
            array = array.astype(np.uint32)
            data = array.tobytes()
        else:
            raise ValueError(component_type)
        view = self.add_view(data, target)
        accessor: dict[str, object] = {
            "bufferView": view,
            "componentType": component_type,
            "count": len(array),
            "type": kind,
        }
        if minmax:
            accessor["min"] = array.min(axis=0).tolist()
            accessor["max"] = array.max(axis=0).tolist()
        self.accessors.append(accessor)
        return len(self.accessors) - 1

    def add_image(self, path: Path) -> int:
        suffix = path.suffix.lower()
        mime = "image/jpeg" if suffix in {".jpg", ".jpeg"} else "image/png"
        view = self.add_view(path.read_bytes())
        self.images.append({"bufferView": view, "mimeType": mime, "name": path.stem})
        return len(self.images) - 1

    images: list[dict] = []


def build(piece_id: str, name: str, builder: GlbBuilder, geometry: dict[str, dict]) -> dict:
    builder.images = []
    fabric_albedo = builder.add_image(TEXTURES / "fabric-albedo.jpg")
    fabric_normal = builder.add_image(TEXTURES / "fabric-normal.png")
    fabric_roughness = builder.add_image(TEXTURES / "fabric-roughness.png")
    rib_normal = builder.add_image(TEXTURES / "rib-normal.png")
    back_print = builder.add_image(TEXTURES / "prints" / f"{piece_id}-back-print.jpg")
    chest_mark = builder.add_image(TEXTURES / "crew-chest-mark.png")

    gltf: dict = {
        "asset": {"version": "2.0", "generator": "Crew hoodie GLB generator"},
        "scene": 0,
        "scenes": [{"name": f"{piece_id}-hoodie", "nodes": []}],
        "nodes": [],
        "meshes": [],
        "materials": [],
        "textures": [
            {"sampler": 0, "source": fabric_albedo},
            {"sampler": 0, "source": fabric_normal},
            {"sampler": 0, "source": fabric_roughness},
            {"sampler": 0, "source": rib_normal},
            {"sampler": 1, "source": back_print},
            {"sampler": 1, "source": chest_mark},
        ],
        "samplers": [
            {"magFilter": 9729, "minFilter": 9987, "wrapS": 33648, "wrapT": 33648},
            {"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071},
        ],
        "images": builder.images,
        "accessors": builder.accessors,
        "bufferViews": builder.buffer_views,
        "buffers": [{"byteLength": 0}],
    }

    def material(mat_name: str, base: int | None, normal: int | None, rough: int | None,
                 factor: list[float], alpha: str = "OPAQUE", double: bool = True) -> int:
        result: dict[str, object] = {
            "name": mat_name,
            "pbrMetallicRoughness": {
                "baseColorFactor": factor,
                "metallicFactor": 0.0,
                "roughnessFactor": 1.0,
            },
            "alphaMode": alpha,
            "doubleSided": double,
        }
        if base is not None:
            result["pbrMetallicRoughness"]["baseColorTexture"] = {"index": base}
        if rough is not None:
            result["pbrMetallicRoughness"]["roughnessTexture"] = {"index": rough}
        if normal is not None:
            result["normalTexture"] = {"index": normal, "scale": 0.75}
        gltf["materials"].append(result)
        return len(gltf["materials"]) - 1

    material("Fabric", 0, 1, 2, [1.0, 1.0, 1.0, 1.0])
    material("Ribbing", 0, 3, 2, [0.74, 0.74, 0.74, 1.0])
    material("HoodLining", 0, 1, 2, [0.16, 0.16, 0.17, 1.0])
    material("Drawstrings", 0, 1, 2, [0.92, 0.87, 0.76, 1.0])
    material("BackPrint", 4, None, None, [1.0, 1.0, 1.0, 1.0])
    material("ChestMark", 5, None, None, [1.0, 1.0, 1.0, 1.0], alpha="BLEND")

    mat_by_node = {
        "Garment": 0,
        "Ribbing": 1,
        "HoodLining": 2,
        "Drawstrings": 3,
        "BackPrint": 4,
        "ChestMark": 5,
    }

    for node_name, mesh in geometry.items():
        positions = builder.add_accessor(mesh["positions"], 5126, "VEC3", 34962, minmax=True)
        normals = builder.add_accessor(mesh["normals"], 5126, "VEC3", 34962)
        uvs = builder.add_accessor(mesh["uvs"], 5126, "VEC2", 34962)
        indices = builder.add_accessor(mesh["indices"], 5125, "SCALAR", 34963)
        gltf["meshes"].append(
            {
                "name": node_name,
                "primitives": [
                    {
                        "attributes": {"POSITION": positions, "NORMAL": normals, "TEXCOORD_0": uvs},
                        "indices": indices,
                        "material": mat_by_node[node_name],
                        "mode": 4,
                    }
                ],
            }
        )
        node_index = len(gltf["nodes"])
        gltf["nodes"].append({"name": node_name, "mesh": len(gltf["meshes"]) - 1})
        gltf["scenes"][0]["nodes"].append(node_index)

    gltf["buffers"][0]["byteLength"] = len(builder.binary)
    return gltf


def write_glb(path: Path, gltf: dict, binary: bytearray) -> None:
    json_chunk = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    json_chunk += b" " * ((4 - len(json_chunk) % 4) % 4)
    bin_chunk = bytes(binary) + b"\0" * ((4 - len(binary) % 4) % 4)
    total = 12 + 8 + len(json_chunk) + 8 + len(bin_chunk)
    header = struct.pack("<4sII", b"glTF", 2, total)
    chunks = (
        struct.pack("<I4s", len(json_chunk), b"JSON")
        + json_chunk
        + struct.pack("<I4s", len(bin_chunk), b"BIN\0")
        + bin_chunk
    )
    path.write_bytes(header + chunks)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    geometry = make_geometry()
    triangles = sum(len(mesh["indices"]) // 3 for mesh in geometry.values())
    manifest = []
    for piece_id, name in PIECES:
        builder = GlbBuilder()
        gltf = build(piece_id, name, builder, geometry)
        filename = f"{piece_id}-hoodie.glb"
        write_glb(OUT / filename, gltf, builder.binary)
        size = (OUT / filename).stat().st_size
        manifest.append(
            {
                "id": piece_id,
                "name": name,
                "model": f"{filename}",
                "print": f"textures/prints/{piece_id}-back-print.jpg",
                "triangles": triangles,
                "bytes": size,
                "nodes": list(geometry.keys()),
            }
        )
        print(f"{filename}: {triangles} triangles, {size / 1024:.0f} KB")
    (OUT / "hoodies.json").write_text(
        json.dumps(
            {
                "generator": "scripts/generate-hoodie-glb.py",
                "materials": ["Fabric", "Ribbing", "HoodLining", "Drawstrings", "BackPrint", "ChestMark"],
                "models": manifest,
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
