# 3D Scenes

`HoodieViewer.tsx` is the dynamically imported product-inspection viewer, and
`PsychedelicField.tsx` is the drop-page shader backdrop. Both scenes use direct
Three.js through the shared `lib/stage.ts` runtime, which avoids adding R3F/Drei
for a small, still-rendered scene.

Both keep fallback DOM/CSS paths, a bounded pixel ratio, no continuous render
loop while offscreen or in a hidden tab, and dispose every owned geometry,
material and texture on unmount. These procedural scenes are experience
prototypes, not approved product/environment modeling. Physical mobile
performance and screen-reader review remain open.
