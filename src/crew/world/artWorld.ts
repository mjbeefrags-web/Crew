import {
  centring,
  JOURNEY,
  opening,
  presence,
  project,
  sceneFor,
  worldOf,
  type Eye,
  type Piece,
  type WorldId,
} from "./scene";
import { spaceShader } from "./space";

/**
 * Draws a print's world: the space beyond (space.ts), the print itself with
 * the opening burnt through it, and the cutouts standing in between. Raw
 * WebGL: two programs, two textures, four draw calls.
 */

const SPRITE_VERTEX = `
attribute vec2 aPos;
attribute vec2 aUv;
attribute float aAlpha;
varying vec2 vUv;
varying float vAlpha;
void main() {
  vUv = aUv;
  vAlpha = aAlpha;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;
const SPRITE_FRAGMENT = `
precision highp float;
uniform sampler2D uArt;
// The opening, in pixels: centre and radius. Nothing is drawn inside it, or
// only inside it when the radius is negative.
uniform vec3 uHide;
varying vec2 vUv;
varying float vAlpha;
void main() {
  vec4 c = texture2D(uArt, vUv) * vAlpha;
  if (uHide.z != 0.0) c *= smoothstep(-1.5, 1.5, (distance(gl_FragCoord.xy, uHide.xy) - abs(uHide.z)) * sign(uHide.z));
  gl_FragColor = c;
}`;
const FULL_VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

/** Floats per corner: position, texture, alpha. */
const STRIDE = 5;
const CORNERS = [
  [-0.5, -0.5],
  [0.5, -0.5],
  [0.5, 0.5],
  [-0.5, -0.5],
  [0.5, 0.5],
  [-0.5, 0.5],
] as const;

function link(gl: WebGLRenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source.trim());
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program) ?? "link");
  return program;
}

const files = (id: WorldId) => [
  `/images/worlds/${id}-print.webp`,
  `/images/worlds/${id}-cutouts.webp`,
];

const loading = new Map<string, Promise<HTMLImageElement>>();
function load(src: string) {
  let image = loading.get(src);
  if (!image) {
    image = new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => {
        loading.delete(src);
        reject(new Error(src));
      };
      element.src = src;
    });
    loading.set(src, image);
  }
  return image;
}

/** Fetch a world's art ahead of time, when its button is pointed at. */
export const preloadArt = (slug: string) => {
  const id = worldOf(slug);
  if (!id) return;
  for (const file of files(id)) load(file).catch(() => undefined);
};

export type ArtWorld = {
  /** Draw one frame. `time` is in seconds. */
  draw: (eye: Eye, time: number) => void;
  resize: () => void;
  dispose: () => void;
};

/** Rejects when WebGL or the art isn't available; the caller has a fallback. */
export async function createArtWorld(
  canvas: HTMLCanvasElement,
  id: WorldId,
): Promise<ArtWorld> {
  const images = await Promise.all(files(id).map(load));
  const gl = canvas.getContext("webgl", {
    antialias: false,
    alpha: false,
    depth: false,
    powerPreference: "high-performance",
  });
  if (!gl) throw new Error("no webgl");
  gl.getExtension("OES_standard_derivatives");
  const scene = sceneFor(id);

  const space = link(gl, FULL_VERTEX, spaceShader(id));
  const sprites = link(gl, SPRITE_VERTEX, SPRITE_FRAGMENT);
  const spaceAt = (name: string) => gl.getUniformLocation(space, name);
  const uniforms = {
    centre: spaceAt("uCentre"),
    unit: spaceAt("uUnit"),
    travel: spaceAt("uTravel"),
    time: spaceAt("uTime"),
    open: spaceAt("uOpen"),
    hole: spaceAt("uHole"),
    hide: gl.getUniformLocation(sprites, "uHide"),
  };
  const spacePos = gl.getAttribLocation(space, "aPos");
  const layout = (["aPos", "aUv", "aAlpha"] as const).map(
    (name, i) =>
      [
        gl.getAttribLocation(sprites, name),
        [2, 2, 1][i],
        [0, 2, 4][i],
      ] as const,
  );

  const triangle = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  const corners = new Float32Array((scene.pieces.length + 1) * 6 * STRIDE);
  const quads = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quads);
  gl.bufferData(gl.ARRAY_BUFFER, corners.byteLength, gl.DYNAMIC_DRAW);

  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const textures = images.map((image) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // The print's file is squeezed sideways; this keeps it sharp.
    if (aniso)
      gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return texture;
  });
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  // Drawn at most 2x, and stepped down if this machine can't keep up.
  let density = Math.min(2, window.devicePixelRatio || 1);
  let width = 1;
  let height = 1;
  const resize = () => {
    width = Math.max(1, Math.round(canvas.clientWidth * density));
    height = Math.max(1, Math.round(canvas.clientHeight * density));
    canvas.width = width;
    canvas.height = height;
  };
  resize();

  let last = 0;
  let slow = 0;
  const keepUp = (time: number) => {
    const took = time - last;
    last = time;
    if (took <= 0 || took > 0.2) return;
    slow = took > 0.024 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 24 && density > 0.75) {
      density = Math.max(0.75, density * 0.8);
      slow = 0;
      resize();
    }
  };

  const draw = (eye: Eye, time: number) => {
    if (gl.isContextLost()) return;
    keepUp(time);
    const { travel } = eye;
    const [px, py] = scene.portal;
    // Pixels per print unit. The print fits whole at first, above the words;
    // once inside, the world fills the screen.
    const fit = Math.min(height * 0.74, (width * 0.94) / scene.width);
    const turn = centring(travel);
    const unit = fit + (Math.max(fit, height * 0.85) - fit) * turn;
    const midX = width / 2;
    const midY = height * (0.56 + 0.04 * (1 - turn));
    // The way in, and the hole at its end, which sits still as you lean.
    const centreX = midX + px * (1 - turn) * unit;
    const centreY = midY + py * (1 - turn) * unit;
    const open = opening(travel);

    gl.viewport(0, 0, width, height);
    gl.disable(gl.BLEND);
    gl.useProgram(space);
    gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
    gl.enableVertexAttribArray(spacePos);
    gl.vertexAttribPointer(spacePos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(uniforms.centre, centreX, centreY);
    gl.uniform1f(uniforms.unit, unit);
    gl.uniform1f(uniforms.travel, travel);
    gl.uniform1f(uniforms.time, time % 600);
    gl.uniform1f(uniforms.open, open);
    gl.uniform1f(uniforms.hole, 0.32 / (JOURNEY + 1.25 - travel) + 0.012);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    let n = 0;
    const quad = (
      x: number,
      y: number,
      w: number,
      h: number,
      angle: number,
      uv: readonly number[],
      alpha: number,
    ) => {
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      for (const [cx, cy] of CORNERS) {
        const dx = cx * w;
        const dy = cy * h;
        corners[n++] = ((midX + (x + dx * c - dy * s) * unit) / width) * 2 - 1;
        corners[n++] = ((midY + (y + dx * s + dy * c) * unit) / height) * 2 - 1;
        corners[n++] = cx < 0 ? uv[0] : uv[2];
        corners[n++] = cy < 0 ? uv[3] : uv[1];
        corners[n++] = alpha;
      }
    };

    const print = project(scene, eye, 0, 0, 1);
    const printAlpha = travel < 0.97 ? presence(1, travel) : 0;
    quad(
      print.x,
      print.y,
      // A hair inside its edges, where the scan has a seam.
      scene.width * print.scale * 0.99,
      print.scale,
      0,
      [0.005, 0, 0.995, 1],
      printAlpha,
    );
    // Objects come loose only once the picture starts to open, so the first
    // thing you see is the print exactly as it is on the hoodie.
    const freed = Math.min(1, travel / 0.9);
    const place = (piece: Piece) => {
      const alpha = presence(piece.z, travel);
      if (alpha <= 0.003) return;
      const loose = piece.loose * freed;
      const bob = 0.02 * loose * Math.sin(time * 0.7 + piece.phase);
      const at = project(scene, eye, piece.x, piece.y + bob, piece.z);
      const w = piece.w * at.scale;
      const h = piece.h * at.scale;
      const reach = Math.hypot(w, h) * unit;
      if (
        Math.abs(at.x * unit) > width * 0.5 + reach ||
        Math.abs(at.y * unit) > height * 0.6 + reach
      )
        return;
      const angle = 0.14 * loose * Math.sin(time * 0.45 + piece.phase * 1.3);
      quad(at.x, at.y, w, h, angle, piece.uv, alpha);
    };
    let front = 6;
    for (const piece of scene.pieces) {
      place(piece);
      if (piece.z > 1) front = n / STRIDE;
    }

    gl.enable(gl.BLEND);
    gl.useProgram(sprites);
    gl.bindBuffer(gl.ARRAY_BUFFER, quads);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, corners.subarray(0, n));
    for (const [at, size, offset] of layout) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, STRIDE * 4, offset * 4);
    }
    const way = project(scene, eye, px, py, 1);
    const wayX = midX + way.x * unit;
    const wayY = midY + way.y * unit;
    // Everything stands behind the print, so until you are through it, it is
    // seen only through the opening, and the rest of the print stays whole.
    if (open > 0) {
      gl.bindTexture(gl.TEXTURE_2D, textures[1]);
      gl.uniform3f(uniforms.hide, wayX, wayY, printAlpha ? -open * unit : 0);
      gl.drawArrays(gl.TRIANGLES, 6, front - 6);
    }
    if (printAlpha > 0) {
      gl.bindTexture(gl.TEXTURE_2D, textures[0]);
      gl.uniform3f(uniforms.hide, wayX, wayY, open * unit);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    // The lettering stands in front of it all, and is flown through last.
    gl.bindTexture(gl.TEXTURE_2D, textures[1]);
    gl.uniform3f(uniforms.hide, 0, 0, 0);
    gl.drawArrays(gl.TRIANGLES, front, n / STRIDE - front);
  };

  return {
    draw,
    resize,
    dispose: () => {
      // Once the closing animation is over: giving a context back can stall.
      window.setTimeout(() => {
        for (const texture of textures) gl.deleteTexture(texture);
        gl.deleteBuffer(triangle);
        gl.deleteBuffer(quads);
        gl.deleteProgram(space);
        gl.deleteProgram(sprites);
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }, 1200);
    },
  };
}
