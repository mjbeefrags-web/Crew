# Agent handoff — real 3D hoodie overlay

## Prompt to paste into the agent

> Build an immersive, performance-conscious full-screen 3D hoodie experience for
> the Psychedelic Minds drop. Use the generated GLB assets under
> `public/models/hoodies/` (see `hoodies.json` for the manifest). When a visitor
> clicks the hoodie in the drop room, open a transparent full-screen overlay that
> shows the selected design's real 3D garment, large and slowly breathing, while
> the existing `PsychedelicField` background and its breathing shader keep
> running behind it. Keep the total scene under ~3k triangles and a handful of
> draw calls. Reuse `createStage()` from `src/scenes/lib/stage.ts` for the render
> loop (frame cap, visibility pausing, reduced motion and context-loss recovery).
> Load the model with `GLTFLoader` from `three/addons/loaders/GLTFLoader.js` in a
> lazily imported component, tint the named materials to the selected colourway,
> support drag-to-orbit, wheel zoom, colourway swatches, Escape to close, and a
> graceful image fallback without WebGL. Dispose all GPU resources on close.
> Never unmount the background field when the overlay is open.

## Assets (already generated and committed)

| Path | What |
| --- | --- |
| `public/models/hoodies/hoodies.json` | Manifest: ids, model paths, triangle counts, byte sizes, node names |
| `public/models/hoodies/mind-01-hoodie.glb` … `mind-05-hoodie.glb` | Five self-contained PBR hoodies, one per design (~2.8k triangles, ~0.85 MB each) |
| `public/models/hoodies/textures/fabric-albedo.jpg` | Seamless neutral weave albedo — tint via material, do not recolour the image |
| `public/models/hoodies/textures/fabric-normal.png` | Weave normal map |
| `public/models/hoodies/textures/fabric-roughness.png` | Weave roughness map |
| `public/models/hoodies/textures/rib-normal.png` | Vertical ribbing normal for cuffs/hem/hood edge |
| `public/models/hoodies/textures/crew-chest-mark.png` | Transparent CREW chest mark |
| `public/models/hoodies/textures/prints/mind-0*-back-print.jpg` | Back-print artwork extracted from `CREW_Hoodie_Collection.pdf` slides 21–29 |
| `docs/material/generated/hoodie-fabric-albedo.png` | Source fabric artwork |

Regenerate with:

```powershell
python scripts/prepare-hoodie-textures.py
python scripts/generate-hoodie-glb.py
```

## Model contract

- GLTF 2.0 binary, Y-up, front of garment faces **+Z**.
- Model is centred near the origin, roughly 2.6 units tall
  (y ≈ −0.88 to +1.77), x ≈ ±1.47 with sleeves.
- Camera starting position: `(0, 0.45, 6.4)`, looking at `(0, 0.32, 0)`.
- Node / material names (use `getObjectByName`):

| Node | Material | Purpose |
| --- | --- | --- |
| `Garment` | `Fabric` | Body, sleeves, hood shell, kangaroo pocket (one draw call) |
| `Ribbing` | `Ribbing` | Hem, cuffs, hood edge (one draw call) |
| `HoodLining`, `Drawstrings` | matching | Small detail draws |
| `BackPrint` | `BackPrint` | Curved decal mapped to the back plate |
| `ChestMark` | `ChestMark` | Alpha-blended CREW mark on the chest |

- Colourway tinting: set `baseColorFactor` on `Fabric` to the selected hex via
  `new Color(hex)` (linear components), `Ribbing` to `colour * 0.74`,
  `HoodLining` to `colour * 0.16`, `Drawstrings` to the cream factor from the GLB.
  Leave `BackPrint` and `ChestMark` untouched.

## Interaction / visual requirements

1. **Entry**: clicking the garment (or an explicit "ENTER 3D" button) in
   `PsychedelicDropPage` opens the overlay. The room stays mounted underneath.
2. **Background**: overlay uses a transparent canvas; the existing animated
   field, collage and grain remain visible and keep breathing. Do not render a
   second plasma scene.
3. **Breathing**: animate the model root with a subtle scale
   `1 + sin(elapsed * 0.9) * 0.012` and a slow y-bob; keep the field's own
   breathing shader running independently.
4. **Controls**: drag to orbit (damped), wheel/pinch zoom clamped to a sensible
   range, colourway swatches, `Esc` to close and restore focus to the trigger.
5. **Accessibility**: labelled canvas, focus trap in the overlay, `aria-pressed`
   on swatches, reduced-motion users get a static frame (or the artwork plate).
6. **Budget**: `createStage(..., { fps: 40–45, maxPixelRatio: 1.25, alpha: true })`;
   lazy-load the viewer so Three.js/GLTFLoader stay out of the initial bundle;
   dispose geometries, materials, textures and the stage on close.

## Acceptance checks

- `npm run typecheck`, `npm run lint`, `npm test -- --run`, `npm run build`.
- Opening the overlay does not pause or remount the breathing background.
- Switching colourways changes only the tint, not the print.
- Closing the overlay returns to the exact scroll position and URL state.
- No WebGL context: the supplied artwork plate is shown instead of a blank box.
