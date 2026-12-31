/**
 * The row of hoodies either side of the chosen one, as two pictures without a
 * background: what the Shop shows before the live rail is drawn, and instead
 * of it where there is no graphics chip. Drawn by the site's own code, so run
 * it with the dev server up, after any change to src/crew/rail. It also hangs
 * the five prints in the band of the same room on Home (ui/RailBand.tsx).
 *
 *   node scripts/rail-rows.mjs http://localhost:5173 <band wall png>
 */
import { execFileSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

/** One of each colour, so the band says there are five of those too. */
const HUES = ["deep-red", "black", "petrol-blue", "white", "chocolate-brown"];

const base = process.argv[2] ?? "http://localhost:5173";
/** The empty stretch of wall and rail behind the five. */
const BAND = process.argv[3];
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage();
await page.goto(`${base}/shop`);
await page.waitForSelector(".rack-room[data-live]");

for (const [name, width, height] of [
  ["wide", 1900, 1000],
  ["phone", 1050, 1500],
  ...(BAND ? [["band", 2240, 800]] : []),
]) {
  const png = await page.evaluate(
    async ([name, width, height, hues]) => {
      const { createRailGl, onPicture } =
        await import("/src/crew/rail/railGl.ts");
      const line = await import("/src/crew/rail/line.ts");
      const keys = document
        .querySelector("[data-rail]")
        .dataset.rail.split(" ");
      const open = async (src) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        return image;
      };
      const shapes = await open("/images/rail/shapes.png");
      const flat = Object.assign(document.createElement("canvas"), {
        width: shapes.naturalWidth,
        height: shapes.naturalHeight,
      }).getContext("2d");
      flat.drawImage(shapes, 0, 0);
      const canvas = Object.assign(document.createElement("canvas"), {
        width,
        height,
      });
      const gl = createRailGl(
        canvas,
        keys,
        flat.getImageData(0, 0, flat.canvas.width, flat.canvas.height),
      );
      await Promise.all(
        keys.map(async (key, index) =>
          gl.give(index, await open(line.picture(key, 1024)), false),
        ),
      );
      const flatten = Object.assign(document.createElement("canvas"), {
        width,
        height,
      });
      const out = flatten.getContext("2d");
      const rail = line.createRail(keys.length);
      if (name === "band") {
        // Each of the five square to the rail, seen from the band's middle.
        const { x } = line.placeAt(0, line.WIDE);
        const five = [1, 2, 3, 4, 5].map((print, index) =>
          keys.findIndex((key) => key === `mind-0${print}-${hues[index]}`),
        );
        five.forEach((mine, index) => {
          const scene = {
            ...line.WIDE,
            aspect: width / height,
            eye: [x - (index - 2) * 0.98, 1.5, 3.35],
            fov: 0.56,
            shift: -0.055,
            arch: [40, 0.8, 1.75],
          };
          gl.draw(
            {
              ...rail,
              offset: () => 0,
              taken: (other) => other !== mine,
            },
            scene,
            1,
          );
          out.drawImage(canvas, 0, 0);
        });
        return flatten.toDataURL("image/png");
      }
      // Everything but the one in front, which the page shows on its own:
      // only the steel it hangs from.
      const scene = name === "wide" ? line.WIDE : line.PHONE;
      gl.draw({ ...rail, taken: (index) => index === 0 }, scene, 1);
      out.drawImage(canvas, 0, 0);
      const { x, z } = line.placeAt(0, scene);
      const at = (y) => {
        const [across, down] = onPicture(scene, [x, y, z]);
        return [across * width, down * height];
      };
      out.lineWidth = (0.0058 / scene.fov / 3.35) * height;
      out.strokeStyle = "#6f6b66";
      out.beginPath();
      out.moveTo(...at(line.RY - 0.022));
      out.lineTo(...at(line.RY - 0.09));
      out.stroke();
      return flatten.toDataURL("image/png");
    },
    [name, width, height, HUES],
  );
  const from = `public/images/rail/row-${name}.png`;
  writeFileSync(from, Buffer.from(png.split(",")[1], "base64"));
  // The band is one picture, wall and all, at two widths; the rows keep their
  // clear background, to lie over the live opening.
  execFileSync("python", [
    "-c",
    name === "band"
      ? `from PIL import Image
wall = Image.open("${BAND}").convert("RGBA")
wall.alpha_composite(Image.open("${from}").convert("RGBA"))
wall = wall.convert("RGB")
for width in (2240, 1400):
    wall.resize((width, width * 800 // 2240), Image.LANCZOS).save(f"public/images/rail/band-{width}.webp", quality=80, method=6)`
      : `from PIL import Image
Image.open("${from}").save("public/images/rail/row-${name}.webp", quality=78, method=6)`,
  ]);
  rmSync(from);
}
await browser.close();
