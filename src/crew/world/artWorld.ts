import { createResolutionControl } from "../horizon/adapt";
import { artOf, liftOf, printOf } from "./art";
import { dustSeeds, dustShaders } from "./dust";
import {
  beat,
  blink,
  CHANNEL_EVERY,
  CHANNELS,
  GAZE,
  LAWS,
  pop,
  spring,
} from "./laws";
import cut from "./scenes.json";
import {
  alive,
  centring,
  door,
  farHole,
  holeRadius,
  JOURNEY,
  lift,
  orbiting,
  presence,
  printed,
  project,
  sceneFor,
  spread,
  stretch,
  worldBehind,
  type Eye,
  type Piece,
  type WorldId,
} from "./scene";
import { spaceShader } from "./space";

/**
 * Draws a print's world: the space beyond (space.ts), the cutouts standing in
 * it, and the dust in the air (dust.ts), all under that world's law (laws.ts).
 * On the way in, the print itself hangs in front: whole at first, then without
 * the objects that have come out of it, then with its doorway open.
 * Raw WebGL: four programs, three textures.
 */

const SPRITE_VERTEX = `
attribute vec2 aPos;
attribute vec2 aUv;
attribute vec3 aLook;
attribute vec2 aCell;
attribute vec4 aShift;
varying vec2 vUv;
varying vec3 vLook;
varying vec2 vCell;
varying vec4 vShift;
void main() {
  vUv = aUv;
  vLook = aLook;
  vCell = aCell;
  vShift = aShift;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;
const SPRITE_FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uArt;
uniform float uTime;
uniform float uStop;
varying vec2 vUv;
varying vec3 vLook;   // how solid, how far off in the haze, how much static
varying vec2 vCell;   // -1 to 1 across the cutout
varying vec4 vShift;  // how far an eye has turned, and half its size in the texture
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  // An eye turns: its middle slides over, its outline stays.
  vec2 uv = vUv;
  float middle = 1.0 - smoothstep(0.4, 0.9, length(vCell));
  if (vShift.z != 0.0 && middle > 0.0) {
    vec2 from = vCell - vShift.xy * middle;
    // Never from past its outline, which would smear across the white.
    from *= min(1.0, max(0.78, length(vCell)) / max(length(from), 1e-3));
    uv += (from - vCell) * vShift.zw;
  }
  float tick = floor(uTime * 24.0);
  if (vLook.z > 0.0) uv.x += (hash2(vec2(floor(vCell.y * 18.0), tick)) - 0.5) * 0.014 * vLook.z;
  vec4 c = texture2D(uArt, uv);
  if (vLook.z > 0.0) c.rgb = mix(c.rgb, vec3(hash2(floor(vCell * 24.0) + tick)) * c.a, vLook.z * 0.8);
  c.rgb = mix(c.rgb, vec3(0.1, 0.06, 0.16) * c.a, vLook.y);
  c.rgb = mix(c.rgb, vec3(dot(c.rgb, vec3(0.3, 0.55, 0.15))), uStop * 0.85);
  c *= vLook.x;
  gl_FragColor = c;
}`;
const FULL_VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

/** The print, less what has been lifted out of it and its open doorway. */
const PRINT_VERTEX = `
attribute vec2 aPos;
uniform vec4 uAt;     // its middle and half its size, across the screen
varying vec2 vUv;
void main() {
  // A hair inside its edges, where the scan has a seam.
  vUv = vec2(0.005 + 0.99 * (aPos.x * 0.5 + 0.5), 0.5 - aPos.y * 0.5);
  gl_Position = vec4(uAt.xy + aPos * uAt.zw, 0.0, 1.0);
}`;
const PRINT_FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uPrint;
uniform sampler2D uParts;
uniform vec3 uShow;   // lifted out, doorway open, how much is left of it
varying vec2 vUv;
void main() {
  vec4 parts = texture2D(uParts, vUv);
  float left = (1.0 - parts.r * uShow.x) * (1.0 - parts.g * uShow.y);
  gl_FragColor = texture2D(uPrint, vUv) * left * uShow.z;
}`;

/** Floats per corner: position, texture, look, cell, shift. */
const STRIDE = 13;
/** Tabs a visitor can open before the oldest closes. */
const MOST_TABS = 14;
const TABS = [
  "loading",
  "keyhole",
  "porthole",
  "round-door",
  "beach-house",
  "fridge",
  "arch",
] as const;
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

export type Moment = {
  /** The world's own time, in seconds: it can stop and run back. */
  time: number;
  /** Real time, in seconds, for what answers a touch. */
  now: number;
  /** 1 while time is held still. */
  stop: number;
  /** The pointer, in CSS pixels on the canvas, if there is one. */
  pointer: { x: number; y: number } | null;
  /** The print's objects flying into their places, 0 to 1, at the end of the
   *  tunnel from the last world: at 1 the print is whole. */
  gather?: number;
};

/** What a tap landed on, for the sound it makes. */
export type Touched = {
  name: string | null;
  /** -1 (left) to 1 (right). */
  side: number;
  /** 0 (bottom) to 1 (top). */
  height: number;
};

export type ArtWorld = {
  /** Draw one frame. */
  draw: (eye: Eye, moment: Moment) => void;
  /** Touch the world at a point on the canvas, in CSS pixels. */
  tap: (x: number, y: number) => Touched;
  /** Whether something there would answer. */
  over: (x: number, y: number) => boolean;
  /** Something in sight worth touching, for the ride: a point on the canvas,
   *  in CSS pixels, never the same thing twice running. */
  pick: (turn: number) => { x: number; y: number } | null;
  /** Where the hole is on the canvas, and its radius, in CSS pixels. */
  hole: () => { x: number; y: number; r: number };
  resize: () => void;
  dispose: () => void;
};

/** Rejects when WebGL or the art isn't available; the caller has a fallback. */
export async function createArtWorld(
  canvas: HTMLCanvasElement,
  id: WorldId,
): Promise<ArtWorld> {
  const [image, print, parts] = await Promise.all([
    artOf(id),
    printOf(id),
    liftOf(id),
  ]);
  const gl = canvas.getContext("webgl", {
    antialias: false,
    alpha: false,
    depth: false,
    powerPreference: "high-performance",
  });
  if (!gl) throw new Error("no webgl");
  gl.getExtension("OES_standard_derivatives");
  const scene = sceneFor(id);
  const law = LAWS[id];
  const cutouts = cut[id].cutouts as unknown as Record<
    string,
    { size: number[]; uv: number[] }
  >;
  const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;

  const space = link(gl, FULL_VERTEX, spaceShader(id));
  const sprites = link(gl, SPRITE_VERTEX, SPRITE_FRAGMENT);
  const dust = link(gl, ...dustShaders(law));
  const plate = link(gl, PRINT_VERTEX, PRINT_FRAGMENT);
  const spaceAt = (name: string) => gl.getUniformLocation(space, name);
  const uniforms = {
    centre: spaceAt("uCentre"),
    unit: spaceAt("uUnit"),
    travel: spaceAt("uTravel"),
    time: spaceAt("uTime"),
    world: spaceAt("uWorld"),
    far: spaceAt("uFar"),
    hole: spaceAt("uHole"),
    mid: spaceAt("uMid"),
    tap: spaceAt("uTap"),
    beat: spaceAt("uBeat"),
    tear: spaceAt("uTear"),
    stop: spaceAt("uStop"),
    roll: spaceAt("uRoll"),
    artTime: gl.getUniformLocation(sprites, "uTime"),
    artStop: gl.getUniformLocation(sprites, "uStop"),
  };
  const dustAt = (name: string) => gl.getUniformLocation(dust, name);
  const air = {
    size: dustAt("uSize"),
    way: dustAt("uWay"),
    lean: dustAt("uLean"),
    unit: dustAt("uUnit"),
    travel: dustAt("uTravel"),
    time: dustAt("uTime"),
    beat: dustAt("uBeat"),
    stop: dustAt("uStop"),
  };
  const hung = {
    at: gl.getUniformLocation(plate, "uAt"),
    show: gl.getUniformLocation(plate, "uShow"),
    print: gl.getUniformLocation(plate, "uPrint"),
    parts: gl.getUniformLocation(plate, "uParts"),
  };
  const platePos = gl.getAttribLocation(plate, "aPos");
  const seedPos = gl.getAttribLocation(dust, "aSeed");
  const specks = coarse ? 80 : 150;
  const spacePos = gl.getAttribLocation(space, "aPos");
  const layout = (
    [
      ["aPos", 2, 0],
      ["aUv", 2, 2],
      ["aLook", 3, 4],
      ["aCell", 2, 7],
      ["aShift", 4, 9],
    ] as const
  ).map(
    ([name, size, offset]) =>
      [gl.getAttribLocation(sprites, name), size, offset] as const,
  );

  const triangle = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  const sheet = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, sheet);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW,
  );
  const seeds = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, seeds);
  gl.bufferData(gl.ARRAY_BUFFER, dustSeeds(specks), gl.STATIC_DRAW);
  const corners = new Float32Array(
    (scene.pieces.length + MOST_TABS + 1) * 6 * STRIDE,
  );
  const quads = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quads);
  gl.bufferData(gl.ARRAY_BUFFER, corners.byteLength, gl.DYNAMIC_DRAW);

  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const [texture, whole, taken] = [image, print, parts].map((picture) => {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      picture,
    );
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
    return made;
  }) as [WebGLTexture, WebGLTexture, WebGLTexture];
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  // Drawn at most 2x; stepped down while this machine can't keep up, and back
  // up once it can (adapt.ts).
  const base = Math.min(2, window.devicePixelRatio || 1);
  const control = createResolutionControl({
    start: coarse ? Math.max(0.75, 1 / base) : 1,
    floor: 0.7 / base,
  });
  let density = base * control.scale;
  let width = 1;
  let height = 1;
  const resize = () => {
    density = base * control.scale;
    width = Math.max(1, Math.round(canvas.clientWidth * density));
    height = Math.max(1, Math.round(canvas.clientHeight * density));
    canvas.width = width;
    canvas.height = height;
  };
  resize();

  let last = 0;
  const keepUp = (now: number) => {
    const took = (now - last) * 1000;
    last = now;
    const change = control.observe(took, 1000 / 60);
    if (change === "up" || change === "down") resize();
  };

  // What has been touched, and when; the tabs opened by hand; the last frame,
  // to know what a touch lands on.
  let pieces: Piece[] = [...scene.pieces];
  const touched = new Map<Piece, number>();
  const channel = new Map<Piece, number>();
  const changed = new Map<Piece, number>();
  const born = new Map<Piece, number>();
  let opened = 0;
  let tapAt: readonly [number, number, number] = [0, 0, -9];
  let seen: { piece: Piece; x: number; y: number; w: number; h: number }[] = [];
  let view = { now: 0, midX: 0, midY: 0, unit: 1, wayX: 0, wayY: 0 };
  let eyeNow: Eye = { travel: 0, leanX: 0, leanY: 0 };
  let picked: Piece | null = null;

  /** The topmost loose thing under a point, in canvas pixels, y up. */
  const under = (x: number, y: number) => {
    for (let i = seen.length - 1; i >= 0; i -= 1) {
      const it = seen[i]!;
      if (Math.abs(x - it.x) < it.w * 0.46 && Math.abs(y - it.y) < it.h * 0.46)
        return it.piece;
    }
    return null;
  };

  const draw = (
    from: Eye,
    { time, now, stop, pointer, gather = 1 }: Moment,
  ) => {
    if (gl.isContextLost()) return;
    keepUp(now);
    const { travel } = from;
    // The whole print hangs still; looking round begins as you walk in.
    const turned = Math.min(1, travel / 0.6);
    const eye = {
      travel,
      leanX: from.leanX * turned,
      leanY: from.leanY * turned,
    };
    const awake = alive(travel);
    const behind = worldBehind(travel);
    const [px, py] = scene.portal;
    // Pixels per print unit. The print fits whole at first, above the words
    // (world.css puts the waiting picture in the same place); once inside,
    // the world fills the screen.
    const fit = Math.min(height * 0.7, (width * 0.9) / scene.width);
    const turn = centring(travel);
    const unit = fit + (Math.max(fit, height * 0.85) - fit) * turn;
    const midX = width / 2;
    // On a phone held upright the words take more of the foot.
    const rest = height > width ? 0.59 : 0.555;
    const midY = height * (rest + (0.56 - rest) * turn);
    // The way in, and the hole at its end, which sits still as you lean.
    const centreX = midX + px * (1 - turn) * unit;
    const centreY = midY + py * (1 - turn) * unit;
    // The Open Tabs turn over as you go, like their stairs, and come level
    // again before the hole.
    const inside = Math.min(1, Math.max(0, (travel - 1.4) / 2));
    const level = Math.min(1, Math.max(0, (JOURNEY - 0.6 - travel) / 2.4));
    const roll =
      law === "tabs"
        ? 0.34 * Math.sin((travel - 1.4) * 0.62) * inside * level
        : 0;
    const pulse = beat(law, time);
    view = { now, midX, midY, unit, wayX: centreX, wayY: centreY };
    eyeNow = eye;
    // Which way the pointer is, in print units from the middle.
    const at = pointer && {
      x: (pointer.x * density - midX) / unit,
      y: (height - pointer.y * density - midY) / unit,
    };

    let tear = 0;
    for (const when of changed.values())
      tear = Math.max(tear, 1 - (now - when) / 0.3);

    gl.viewport(0, 0, width, height);
    gl.disable(gl.BLEND);
    gl.useProgram(space);
    gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
    gl.enableVertexAttribArray(spacePos);
    gl.vertexAttribPointer(spacePos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(uniforms.centre, centreX, centreY);
    gl.uniform1f(uniforms.unit, unit);
    gl.uniform1f(uniforms.travel, travel);
    // Kept above zero: the hourglass's time can run back past its start.
    const clock = (((time + 60) % 600) + 600) % 600;
    gl.uniform1f(uniforms.time, clock);
    gl.uniform1f(uniforms.world, behind);
    gl.uniform1f(uniforms.far, farHole(travel));
    gl.uniform1f(uniforms.hole, holeRadius(travel));
    gl.uniform2f(uniforms.mid, midX, midY);
    gl.uniform3f(uniforms.tap, tapAt[0], tapAt[1], now - tapAt[2]);
    gl.uniform1f(uniforms.beat, pulse);
    gl.uniform1f(uniforms.tear, tear);
    gl.uniform1f(uniforms.stop, stop);
    gl.uniform1f(uniforms.roll, roll);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    let n = 0;
    const hub = {
      x: (centreX - midX) / unit,
      y: (centreY - midY) / unit,
    };
    const rc = Math.cos(roll);
    const rs = Math.sin(roll);
    const quad = (
      x: number,
      y: number,
      w: number,
      h: number,
      angle: number,
      uv: readonly number[],
      alpha: number,
      haze = 0,
      noise = 0,
      gazeX = 0,
      gazeY = 0,
      drawn = 1,
    ) => {
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      // Which way the hole is from here: near it, things are drawn out along
      // that line.
      const away = Math.hypot(x - hub.x, y - hub.y) || 1;
      const ux = (x - hub.x) / away;
      const uy = (y - hub.y) / away;
      for (const [cx, cy] of CORNERS) {
        const qx = cx * w;
        const qy = cy * h;
        let dx = qx * c - qy * s;
        let dy = qx * s + qy * c;
        if (drawn > 1) {
          const along = (dx * ux + dy * uy) * (drawn - 1);
          dx += ux * along;
          dy += uy * along;
        }
        corners[n++] = ((midX + (x + dx) * unit) / width) * 2 - 1;
        corners[n++] = ((midY + (y + dy) * unit) / height) * 2 - 1;
        corners[n++] = cx < 0 ? uv[0]! : uv[2]!;
        corners[n++] = cy < 0 ? uv[3]! : uv[1]!;
        corners[n++] = alpha;
        corners[n++] = haze;
        corners[n++] = noise;
        corners[n++] = cx * 2;
        corners[n++] = cy * 2;
        corners[n++] = gazeX;
        corners[n++] = gazeY;
        corners[n++] = gazeX || gazeY ? (uv[2]! - uv[0]!) / 2 : 0;
        // Down the texture is up the cutout, negative.
        corners[n++] = gazeX || gazeY ? (uv[1]! - uv[3]!) / 2 : 0;
      }
    };

    seen = [];
    const apart = spread(travel);
    const place = (piece: Piece) => {
      // Nearer or farther, it still lines up into the print from the start.
      const near = piece.orbit ? 1 : (1 + (piece.z - 1) * apart) / piece.z;
      const z = piece.z * near;
      const ahead = z - travel;
      let alpha = presence(z, travel);
      // What is not in the print itself comes up with the world behind it.
      if (piece.orbit) alpha *= behind;
      if (alpha <= 0.003) return;
      const free = awake * (piece.loose ? 1 : 0);
      const loose = piece.loose * awake;
      const bob = 0.02 * loose * Math.sin(time * 0.7 + piece.phase);
      const [ox, oy] = orbiting(scene, piece, time);
      const flat = project(scene, eye, ox * near, oy * near + bob, z);
      let x = flat.x;
      let y = flat.y;
      if (roll) {
        const dx = x - hub.x;
        const dy = y - hub.y;
        x = hub.x + dx * rc - dy * rs;
        y = hub.y + dx * rs + dy * rc;
      }
      let w = piece.w * near * flat.scale;
      let h = piece.h * near * flat.scale;
      let uv = piece.uv;
      let angle = 0.14 * loose * Math.sin(time * 0.45 + piece.phase * 1.3);
      let noise = 0;
      let gazeX = 0;
      let gazeY = 0;

      // It gives way a little to the pointer, and springs when touched.
      if (free && at) {
        const dx = x - at.x;
        const dy = y - at.y;
        const push = Math.exp(-(dx * dx + dy * dy) * 14) * 0.035 * free;
        const far = Math.hypot(dx, dy) || 1;
        x += (dx / far) * push;
        y += (dy / far) * push;
      }
      const since = now - (touched.get(piece) ?? -9);
      const sprung = spring(since);
      let size = 1 + 0.32 * sprung;
      angle += 0.5 * sprung;

      if (law === "time") {
        // Its hands may be drawn, but the dials turn with the time.
        if (/^(clock-white|moon|planet)$/.test(piece.name))
          angle += time * 0.5 * free;
        if (since < 1.2) angle -= Math.PI * 2 * (1 - since / 1.2) ** 3;
      } else if (law === "eyes" && piece.name in GAZE) {
        const [gx, gy] = GAZE[piece.name]!;
        // At the pointer; without one, round the room, now and then at you.
        let lx = 0.34 * Math.sin(now * 0.5 + piece.phase);
        let ly = 0.2 * Math.sin(now * 0.37 + piece.phase * 2);
        if (at) {
          const dx = at.x - x;
          const dy = at.y - y;
          const far = Math.hypot(dx, dy) || 1;
          const reach = 0.36 * Math.min(1, far / 0.35);
          lx = (dx / far) * reach;
          ly = (dy / far) * reach;
        }
        gazeX = (lx - gx) * awake;
        gazeY = (ly - gy) * awake;
        angle *= 0.3;
        const shut =
          since < 0.3
            ? Math.sin((since / 0.3) * Math.PI)
            : blink(now, piece.phase);
        h *= 1 - 0.9 * shut * awake;
      } else if (law === "channels" && awake === 1) {
        const own = CHANNELS.indexOf(piece.name as (typeof CHANNELS)[number]);
        if (own >= 0) {
          const taps = channel.get(piece) ?? 0;
          const own_t = now / CHANNEL_EVERY + ((piece.phase * 0.37) % 1);
          const showing = (own + Math.floor(own_t) + taps) % CHANNELS.length;
          const set = cutouts[CHANNELS[showing]!]!;
          uv = set.uv;
          // Another set, but as big as this one.
          const mine = piece.w * piece.h;
          const ratio = set.size[0]! / set.size[1]!;
          h = Math.sqrt(mine / ratio) * flat.scale;
          w = h * ratio;
          const fresh = Math.min(
            (own_t % 1) * CHANNEL_EVERY,
            (1 - (own_t % 1)) * CHANNEL_EVERY + 0.1,
            now - (changed.get(piece) ?? -9),
          );
          noise = Math.max(0, 1 - fresh / 0.32);
        }
      } else if (law === "beat") {
        // The wave comes from the hole: near things move last.
        const hit = beat(law, time, (9 - ahead) * 0.22) * free;
        size *= 1 + 0.2 * hit;
        if (piece.name === "cd") angle += time * 0.8 * free;
        else if (piece.name.startsWith("note")) y += 0.03 * hit * flat.scale;
      } else if (law === "tabs") {
        const birth = born.get(piece);
        if (birth !== undefined) {
          const open_t = Math.min(1, (now - birth) / 0.42);
          size *= pop(1 - open_t * 0.9, 1);
        } else if (piece.orbit) {
          size *= pop(ahead, 7.4);
          alpha =
            ahead < 7.4 ? Math.max(alpha, presence(1, 1 - ahead) * behind) : 0;
        }
      }
      if (size <= 0.01) return;
      if (gather < 1) {
        // Out of the tunnel, round and in, each to its own place in the print.
        const own = (piece.phase * 0.618) % 1;
        const t = Math.min(1, Math.max(0, gather * 1.45 - 0.45 * own));
        const away = (1 - t) ** 3;
        const turn = piece.phase + away * 2.2;
        x += Math.cos(turn) * away * (0.8 + 0.5 * own);
        y += Math.sin(turn) * away * (0.8 + 0.5 * own);
        size *= 1 + away * (0.4 + own);
        angle += away * (own < 0.5 ? -1.6 : 1.6);
        alpha *= Math.min(1, t * 5);
      }
      w *= size;
      h *= size;
      const reach = Math.hypot(w, h) * unit;
      if (
        Math.abs(x * unit) > width * 0.5 + reach ||
        Math.abs(y * unit) > height * 0.6 + reach
      )
        return;
      // The farther off, the deeper in the haze.
      const haze =
        0.62 * awake * Math.min(1, Math.max(0, (ahead - 1.8) / 6)) ** 1.2;
      quad(
        x,
        y,
        w,
        h,
        angle,
        uv,
        alpha,
        haze,
        noise,
        gazeX,
        gazeY,
        piece.orbit ? stretch(piece.z) : 1,
      );
      if (free === 1 && alpha > 0.4 && travel > 1)
        seen.push({
          piece,
          x: midX + x * unit,
          y: midY + y * unit,
          w: w * unit,
          h: h * unit,
        });
    };
    // The whole print hides what stands behind it, until that comes out.
    const out = lift(travel);
    const formed = gather < 1 ? Math.max(0, gather * 2.5 - 1.5) : 1;
    const left = printed(travel) * formed;
    let beyond = 0;
    if (left <= 0 && gather >= 1) for (const piece of pieces) place(piece);
    else if (out > 0 || gather < 1) {
      // Behind the print, what is on the way to the hole; then the print; then
      // what has come out of it.
      for (const piece of pieces) if (piece.orbit) place(piece);
      beyond = n / STRIDE;
      for (const piece of pieces) if (!piece.orbit) place(piece);
    }

    gl.enable(gl.BLEND);
    gl.useProgram(sprites);
    gl.uniform1f(uniforms.artTime, clock);
    gl.uniform1f(uniforms.artStop, stop);
    gl.bindBuffer(gl.ARRAY_BUFFER, quads);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, corners.subarray(0, n));
    const things = (first: number, count: number) => {
      if (!count) return;
      gl.useProgram(sprites);
      gl.bindBuffer(gl.ARRAY_BUFFER, quads);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      for (const [where, size, offset] of layout) {
        gl.enableVertexAttribArray(where);
        gl.vertexAttribPointer(
          where,
          size,
          gl.FLOAT,
          false,
          STRIDE * 4,
          offset * 4,
        );
      }
      gl.drawArrays(gl.TRIANGLES, first, count);
      for (const [where] of layout) gl.disableVertexAttribArray(where);
    };
    things(0, beyond);

    if (left > 0) {
      const at = project(scene, eye, 0, 0, 1);
      gl.useProgram(plate);
      gl.bindBuffer(gl.ARRAY_BUFFER, sheet);
      gl.enableVertexAttribArray(platePos);
      gl.vertexAttribPointer(platePos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform4f(
        hung.at,
        ((midX + at.x * unit) / width) * 2 - 1,
        ((midY + at.y * unit) / height) * 2 - 1,
        (scene.width * 0.99 * at.scale * unit) / width,
        (at.scale * unit) / height,
      );
      gl.uniform3f(hung.show, out, door(travel), left);
      gl.uniform1i(hung.print, 0);
      gl.uniform1i(hung.parts, 1);
      gl.bindTexture(gl.TEXTURE_2D, whole);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, taken);
      gl.activeTexture(gl.TEXTURE0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disableVertexAttribArray(platePos);
    }
    things(beyond, n / STRIDE - beyond);

    gl.useProgram(dust);
    gl.bindBuffer(gl.ARRAY_BUFFER, seeds);
    gl.enableVertexAttribArray(seedPos);
    gl.vertexAttribPointer(seedPos, 4, gl.FLOAT, false, 0, 0);
    gl.uniform2f(air.size, width, height);
    gl.uniform2f(air.way, centreX, centreY);
    gl.uniform2f(air.lean, eye.leanX, eye.leanY);
    gl.uniform1f(air.unit, unit);
    gl.uniform1f(air.travel, travel);
    gl.uniform1f(air.time, clock);
    gl.uniform1f(air.beat, pulse);
    gl.uniform1f(air.stop, stop);
    gl.drawArrays(gl.POINTS, 0, specks);
    gl.disableVertexAttribArray(seedPos);
  };

  const tap = (cssX: number, cssY: number): Touched => {
    const x = cssX * density;
    const y = height - cssY * density;
    const { now, midX, midY, unit, wayX, wayY } = view;
    const { travel } = eyeNow;
    if (travel > 1) tapAt = [(x - wayX) / unit, (y - wayY) / unit, now];
    const piece = under(x, y);
    if (piece) {
      touched.set(piece, now);
      if (law === "channels" && piece.name.startsWith("tv-")) {
        channel.set(piece, (channel.get(piece) ?? 0) + 1);
        changed.set(piece, now);
      }
    } else if (law === "tabs" && travel > 1) {
      // Another tab, where you touched, a little way ahead.
      const name = TABS[opened % TABS.length]!;
      const it = cutouts[name]!;
      const z = travel + 1.7 + (opened % 3) * 0.15;
      const depth = z - travel;
      const sx = (x - midX) / unit;
      const sy = (y - midY) / unit;
      const scale = (0.36 * depth) / Math.max(it.size[0]!, it.size[1]!);
      const [px, py] = scene.portal;
      const turn = centring(travel);
      const tab: Piece = {
        name,
        // project(), the other way round.
        x: (sx + px * turn - eyeNow.leanX) * depth + px * travel + eyeNow.leanX,
        y: (sy + py * turn - eyeNow.leanY) * depth + py * travel + eyeNow.leanY,
        z,
        w: it.size[0]! * scale,
        h: it.size[1]! * scale,
        uv: it.uv,
        loose: 1,
        phase: opened * 1.7,
        orbit: 0,
      };
      opened += 1;
      born.set(tab, now);
      const mine = [...born.keys()];
      if (mine.length > MOST_TABS) born.delete(mine[0]!);
      pieces = [...scene.pieces, ...born.keys()].sort((a, b) => b.z - a.z);
    }
    return {
      name: piece?.name ?? null,
      side: (x / width) * 2 - 1,
      height: y / height,
    };
  };

  const pick = (turn: number) => {
    // Clear of the controls: the middle of the picture, above the words.
    const inside = (x: number, y: number) =>
      x > width * 0.1 &&
      x < width * 0.9 &&
      y > height * 0.3 &&
      y < height * 0.86;
    const css = (x: number, y: number) => ({
      x: x / density,
      y: (height - y) / density,
    });
    if (law === "tabs") {
      // A tab opens where nothing is yet.
      for (let i = 0; i < 9; i += 1) {
        const angle = (turn + i * 5) * 2.39996;
        const out = Math.min(width, height) * (0.2 + 0.05 * (i % 4));
        const x = view.wayX + Math.cos(angle) * out;
        const y = view.wayY + Math.sin(angle) * out;
        if (inside(x, y) && !under(x, y)) return css(x, y);
      }
      return null;
    }
    const own = { eyes: /^eye-/, channels: /^tv-/, time: /clock|moon|planet/ };
    const wanted = own[law as keyof typeof own];
    const there = seen.filter(
      (it) => inside(it.x, it.y) && it.piece !== picked,
    );
    const best = there.filter((it) => wanted?.test(it.piece.name));
    // The biggest few, taken in turn.
    const list = (best.length ? best : there).sort(
      (a, b) => b.w * b.h - a.w * a.h,
    );
    const it = list[turn % Math.min(3, list.length)];
    if (!it) return null;
    picked = it.piece;
    return css(it.x, it.y);
  };

  return {
    draw,
    tap,
    over: (x, y) => under(x * density, height - y * density) !== null,
    pick,
    hole: () => ({
      x: view.wayX / density,
      y: (height - view.wayY) / density,
      r: (holeRadius(eyeNow.travel) * view.unit) / density,
    }),
    resize,
    dispose: () => {
      // Once the closing animation is over: giving a context back can stall.
      window.setTimeout(() => {
        for (const made of [texture, whole, taken]) gl.deleteTexture(made);
        gl.deleteBuffer(triangle);
        gl.deleteBuffer(quads);
        gl.deleteProgram(space);
        gl.deleteBuffer(seeds);
        gl.deleteBuffer(sheet);
        gl.deleteProgram(plate);
        gl.deleteProgram(sprites);
        gl.deleteProgram(dust);
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }, 1200);
    },
  };
}
