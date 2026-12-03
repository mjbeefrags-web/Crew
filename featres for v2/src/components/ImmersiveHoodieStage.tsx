import { useEffect, useRef, useState } from "react";
import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Scene,
  Vector3,
  type Material,
  type Object3D,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createStage, type Stage } from "../scenes/lib/stage";

type Colorway = { name: string; value: string };

type Props = {
  pieceId: string;
  name: string;
  color: string;
  colorways: Colorway[];
  colorIndex: number;
  onColorChange: (index: number) => void;
  fallbackUrl?: string;
  onClose: () => void;
  onEquip?: () => void;
};

type Tintable = {
  fabric: MeshStandardMaterial[];
  rib: MeshStandardMaterial[];
  lining: MeshStandardMaterial[];
  cord: MeshStandardMaterial[];
};

const TINT_FACTORS = { rib: 0.74, lining: 0.16 } as const;

function collectMaterials(root: Object3D): Tintable {
  const tintable: Tintable = { fabric: [], rib: [], lining: [], cord: [] };
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const materials: Material[] = Array.isArray(object.material)
      ? object.material
      : [object.material];
    for (const material of materials) {
      if (!(material instanceof MeshStandardMaterial)) continue;
      if (material.name === "Fabric") tintable.fabric.push(material);
      if (material.name === "Ribbing") tintable.rib.push(material);
      if (material.name === "HoodLining") tintable.lining.push(material);
      if (material.name === "Drawstrings") tintable.cord.push(material);
    }
  });
  return tintable;
}

/**
 * Full-screen product takeover. The canvas is transparent so the room's
 * breathing plasma keeps running behind the garment; only this one extra,
 * frame-capped stage is created while the overlay is open.
 */
export function ImmersiveHoodieStage({
  pieceId,
  name,
  color,
  colorways,
  colorIndex,
  onColorChange,
  fallbackUrl,
  onClose,
  onEquip,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<Stage | null>(null);
  const modelRef = useRef<Group | null>(null);
  const materialsRef = useRef<Tintable | null>(null);
  const colourRef = useRef(color);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(
    "loading",
  );
  // The render loop reads this ref; keep the mirror out of the render phase.
  useEffect(() => {
    colourRef.current = color;
  }, [color]);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    rootRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    let disposed = false;
    const disposables = new Set<{ dispose(): void }>();
    const scene = new Scene();
    const camera = new PerspectiveCamera(34, 1, 0.1, 40);
    const target = new Vector3(0, 0.32, 0);

    scene.add(new HemisphereLight("#ffffff", "#2a2630", 2.2));
    const key = new DirectionalLight("#fff5e8", 3.0);
    key.position.set(-3.2, 4.2, 4.6);
    scene.add(key);
    const rim = new DirectionalLight("#cfc9ff", 2.4);
    rim.position.set(3.6, 1.8, -3.4);
    scene.add(rim);
    const warm = new PointLight("#ffcf94", 14, 11);
    warm.position.set(1.8, -0.8, 2.6);
    scene.add(warm);

    let yaw = 0.18;
    let velocity = 0;
    let zoom = 6.4;
    let targetZoom = 6.4;

    const loader = new GLTFLoader();
    loader.load(
      `${import.meta.env.BASE_URL}models/hoodies/${pieceId}-hoodie.glb`,
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;
        modelRef.current = model;
        materialsRef.current = collectMaterials(model);
        scene.add(model);
        model.traverse((object) => {
          if (!(object instanceof Mesh)) return;
          disposables.add(object.geometry);
          const materials = Array.isArray(object.material)
            ? object.material
            : [object.material];
          materials.forEach((material) => {
            disposables.add(material);
            for (const value of Object.values(material)) {
              if (value && typeof value === "object" && "isTexture" in value) {
                disposables.add(value as unknown as { dispose(): void });
              }
            }
          });
        });

        const tint = (hex: string) => {
          const base = new Color(hex);
          const set = (list: MeshStandardMaterial[], factor: number) => {
            list.forEach((material) => {
              material.color.copy(base).multiplyScalar(factor);
              material.needsUpdate = true;
            });
          };
          set(materialsRef.current?.fabric ?? [], 1);
          set(materialsRef.current?.rib ?? [], TINT_FACTORS.rib);
          set(materialsRef.current?.lining ?? [], TINT_FACTORS.lining);
        };
        tint(colourRef.current);
        materialsRef.current && (model.userData.tint = tint);

        const stage = createStage(canvas, {
          scene,
          camera,
          alpha: true,
          fps: 42,
          maxPixelRatio: 1.25,
          antialias: true,
          visibilityTarget: canvas.parentElement ?? undefined,
          disposables,
          onResize: (width, height) => {
            camera.aspect = width / Math.max(1, height);
            camera.updateProjectionMatrix();
          },
          onFrame: (delta, elapsed) => {
            yaw += velocity * delta;
            velocity *= Math.exp(-delta * 5);
            zoom += (targetZoom - zoom) * (1 - Math.exp(-delta * 8));
            model.rotation.y = yaw;
            // The garment itself breathes; the plasma behind it has its own,
            // independently paced breathing shader.
            const breath = 1 + Math.sin(elapsed * 0.9) * 0.012;
            model.scale.set(breath, breath, breath);
            model.position.y = Math.sin(elapsed * 0.9 - 0.6) * 0.018;
            camera.position.set(0, target.y + 0.14, zoom);
            camera.lookAt(target);
          },
        });
        if (!stage) {
          setStatus("failed");
          return;
        }
        stageRef.current = stage;
        setStatus("ready");
        // The overlay can mount before its grid has measured, leaving the
        // drawing buffer at the canvas default 300x150. Force a real size on
        // the next layout passes; the shared stage also self-corrects.
        const forceSize = () => {
          const live = canvasRef.current;
          if (!live) return;
          const ratio = Math.min(window.devicePixelRatio || 1, 1.25);
          live.width = Math.max(
            1,
            Math.floor((live.clientWidth || window.innerWidth) * ratio),
          );
          live.height = Math.max(
            1,
            Math.floor((live.clientHeight || window.innerHeight) * ratio),
          );
          stage.resize();
          stage.requestRender();
        };
        const raf = window.requestAnimationFrame(forceSize);
        const timer = window.setTimeout(forceSize, 160);
        disposables.add({
          dispose: () => {
            window.cancelAnimationFrame(raf);
            window.clearTimeout(timer);
          },
        });
      },
      () => setStatus("failed"),
    );

    let dragging = false;
    let lastX = 0;
    const onPointerDown = (event: PointerEvent) => {
      dragging = true;
      lastX = event.clientX;
      canvas.setPointerCapture?.(event.pointerId);
      canvas.focus({ preventScroll: true });
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      const deltaX = event.clientX - lastX;
      yaw -= deltaX * 0.007;
      velocity = -deltaX * 0.04;
      lastX = event.clientX;
    };
    const onPointerUp = (event: PointerEvent) => {
      dragging = false;
      canvas.releasePointerCapture?.(event.pointerId);
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      targetZoom = MathUtils.clamp(targetZoom + event.deltaY * 0.004, 4.6, 9);
    };
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      disposed = true;
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
      stageRef.current?.dispose();
      stageRef.current = null;
      modelRef.current = null;
      materialsRef.current = null;
    };
  }, [pieceId]);

  useEffect(() => {
    const tint = modelRef.current?.userData.tint as
      ((hex: string) => void) | undefined;
    tint?.(color);
    stageRef.current?.requestRender();
  }, [color]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="immersive-hoodie"
      role="dialog"
      aria-modal="true"
      aria-label={`${name} — immersive 3D view`}
      ref={rootRef}
      tabIndex={-1}
    >
      <div className="immersive-hud">
        <div className="immersive-title">
          <span>ITEM INSPECT / {pieceId.toUpperCase()}</span>
          <b>{name}</b>
        </div>
        <button
          type="button"
          className="immersive-close"
          onClick={onClose}
          aria-label="Close immersive 3D view"
        >
          ✕ CLOSE
        </button>
      </div>

      {fallbackUrl && status !== "failed" && (
        <img
          className="immersive-backdrop-garment"
          src={fallbackUrl}
          alt=""
          aria-hidden="true"
        />
      )}
      {status === "failed" ? (
        <div className="immersive-fallback">
          {fallbackUrl ? (
            <img src={fallbackUrl} alt={`${name} garment view`} />
          ) : (
            <p>3D view is unavailable in this browser.</p>
          )}
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          className="immersive-canvas"
          tabIndex={0}
          aria-label={`${name}, drag to rotate and scroll to zoom`}
          data-cursor="TURN"
        />
      )}
      {status === "loading" && (
        <p className="immersive-loading" role="status">
          LOADING REAL 3D GARMENT…
        </p>
      )}

      <div className="immersive-controls">
        <div
          className="immersive-swatches"
          role="group"
          aria-label="Choose a colourway"
        >
          {colorways.map((swatch, index) => (
            <button
              key={swatch.name}
              type="button"
              aria-label={`${swatch.name} colourway`}
              aria-pressed={colorIndex === index}
              title={swatch.name}
              style={{ background: swatch.value }}
              onClick={() => onColorChange(index)}
            />
          ))}
        </div>
        <span>{colorways[colorIndex]?.name ?? color}</span>
        <span className="immersive-hint">DRAG · ZOOM · ESC TO EXIT</span>
        {onEquip && (
          <button type="button" className="immersive-equip" onClick={onEquip}>
            ADD TO BAG ↗
          </button>
        )}
      </div>
    </div>
  );
}
