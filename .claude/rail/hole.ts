import * as N from "D:/Projects/LocalBrand/src/crew/horizon/webgl";
const img = (s: string) => new Promise<HTMLImageElement>((z) => { const i = new Image(); i.onload = () => z(i); i.src = s; });
(window as any).shot = async () => { const c = document.createElement("canvas"); c.width = c.height = 1400; const s = N.createGl(c)!;
  const bg = document.createElement("canvas"); bg.width = bg.height = 1024; const x = bg.getContext("2d")!; x.fillStyle = "#0b0812"; x.fillRect(0, 0, 1024, 1024);
  const g = x.createRadialGradient(512, 512, 0, 512, 512, 560); g.addColorStop(0, "#3a1f63"); g.addColorStop(1, "#0b0812"); x.fillStyle = g; x.fillRect(0, 0, 1024, 1024);
  N.uploadBackdrop(s, bg); N.uploadPaint(s, "gas", await img("/gas.webp")); N.uploadPaint(s, "things", await img("/things.webp"));
  N.drawGl(s, { width: 1400, height: 1400, pixel: 1.6, centre: [0.5, 0.5], radius: 165, time: 9, tilt: 0.2, shift: [0, 0], colours: { hot: [1, .84, .5], warm: [.92, .36, .14] }, flare: [0, 0, 0, 0] as any, ate: { pick: [[0, 0, 1], [0, 0, 1]], picked: 0, meals: new Float32Array(8), mealsAs: new Float32Array(8), flareTint: [1, 1, 1] } });
  return c.toDataURL("image/png"); };
