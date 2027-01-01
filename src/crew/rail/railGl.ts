import {
  hangerOf,
  placeAt,
  RY,
  shapeCell,
  WALL,
  type Place,
  type Rail,
  type Scene,
} from "./line";

/**
 * Draws the hoodies on the Shop's rail, and their hooks, over the picture of
 * the empty room (room-wide.webp, room-phone.webp) and from the same camera.
 *
 * Each hoodie is its own studio photo with the photo's outline, given a body:
 * a grid whose thickness was worked out from that outline and the cloth's
 * folds (scripts/cut-rail.py, shapes.png). Lit as the room is: a lamp from the
 * front, the rail's line of light above, the hole's colours from behind.
 */

/** The photo's size in metres, and the grid it is drawn on. */
const CLOTH = [0.88, 1.08] as const;
const GRID = [48, 58] as const;
/** The thickest a hoodie gets either side of its middle (shapes.png's 255). */
const THICKEST = 0.09;
/** The hanger's wood starts this far under the rail; its hook spans it. */
const HOOK = 0.075;
const NEAR = 0.4;
const FAR = 12;

const CAMERA = `
uniform vec3 uEye; uniform vec4 uView;
vec4 seen(vec3 p) {
  vec3 r = p - uEye; float w = -r.z;
  return vec4(r.x / uView.x, (r.y - uView.z * w) / uView.y,
    ${((FAR + NEAR) / (FAR - NEAR)).toFixed(6)} * w - ${((2 * FAR * NEAR) / (FAR - NEAR)).toFixed(6)}, w);
}`;

const CLOTH_VERTEX = `
attribute vec2 aAt; attribute vec3 aBody;
uniform vec3 uHang; uniform vec2 uTurn, uHook; uniform vec3 uSwing; uniform float uPush;
varying vec2 vAt; varying vec3 vNormal, vWorld; varying float vFlat;
${CAMERA}
void main() {
  vec3 l = vec3((aAt.x - uHook.x) * ${CLOTH[0]}, 0., aBody.x * uPush * mix(.3, 1., smoothstep(.115, .15, aAt.y)));
  vec3 p = uHang + vec3(uTurn.x * l.x + uTurn.y * l.z, (uHook.y - aAt.y) * ${CLOTH[1]}, uTurn.x * l.z - uTurn.y * l.x);
  float h = uHang.y - p.y + ${HOOK};
  p.xz += uSwing.xy * uSwing.z * h * h;
  vec3 n = normalize(vec3(-aBody.y, aBody.z, 1.));
  vNormal = vec3(uTurn.x * n.x + uTurn.y * n.z, n.y, uTurn.x * n.z - uTurn.y * n.x);
  vFlat = abs(n.z); vAt = aAt; vWorld = p; gl_Position = seen(p);
}`;

const CLOTH_FRAGMENT = `
precision highp float;
uniform sampler2D uPhoto; uniform float uPale, uShade, uAlpha, uLit; uniform vec3 uEye, uHang; uniform vec3 uArch;
varying vec2 vAt; varying vec3 vNormal, vWorld; varying float vFlat;
vec3 lit(vec3 c) { return pow(c, vec3(2.2)); }
vec3 plain(vec2 at, float blur) { vec4 c = texture2D(uPhoto, at, blur); return lit(c.rgb / max(c.a, .05)); }
vec3 film(vec3 x) { return clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main() {
  vec4 photo = texture2D(uPhoto, vAt, -.4);
  if (photo.a < .3) discard;
  vec3 ray = vWorld - uEye;
  if (vWorld.z < ${WALL}) {
    vec2 q = uEye.xy + ray.xy * ((${WALL} - uEye.z) / ray.z) - vec2(uArch.x, 0.);
    float inside = q.y < uArch.z ? abs(q.x) - uArch.y : length(q - vec2(0., uArch.z)) - uArch.y;
    if (inside > 0.) discard;
  }
  vec3 n = normalize(vNormal), look = normalize(ray);
  vec3 cloth = lit(photo.rgb / photo.a);
  // The sun in a white hoodie's photo leaves its shadows brown: cool them,
  // beside the print and never on it.
  float beside = uPale * smoothstep(.24, .20, min(vAt.x, 1. - vAt.x)) * step(.128, vAt.y);
  cloth = mix(cloth, dot(cloth, vec3(.3, .55, .15)) * vec3(1.03, 1., .95), beside * .8);
  if (vAt.y > .128) {
    // Side-on, the photo's edge would smear: plain cloth from just inside it.
    vec2 middle = vec2(.5, clamp(vAt.y, .2, .85));
    vec3 inner = plain(vAt + normalize(middle - vAt) * .03, 3.5);
    float turned = smoothstep(.22, .85, 1. - vFlat);
    inner = mix(inner, dot(inner, vec3(.3, .55, .15)) * vec3(1.03, 1., .95), beside * .8);
    cloth = mix(cloth, inner, turned);
  }
  // Deeper between its neighbours, less of the light gets in.
  float deep = uShade * smoothstep(.34, -.30, vWorld.z - uHang.z);
  float open = 1. - .78 * deep;
  // A long soft lamp over your head, and the line of light in the rail.
  vec3 to = normalize(vec3(uHang.x * .7 - .5, 3.1, 2.7) - vWorld);
  float lamp = 1.02 * uLit * max(0., (dot(n, to) + .3) / 1.3) * mix(open, 1., .2);
  float below = uHang.y - vWorld.y;
  float strip = .55 * exp(-below * 4.2) * max(0., n.y + .45) * open;
  vec3 light = cloth * (vec3(1., .955, .90) * lamp + vec3(1., .90, .76) * strip
    + vec3(.17, .14, .24) * open);
  // The hole's own colours, from the opening behind them.
  vec3 hole = vec3(uArch.x, 1.35, ${WALL}) - vWorld; float away = dot(hole, hole);
  hole /= sqrt(away);
  float turn = atan(vWorld.y - 1.35, vWorld.x - uArch.x);
  vec3 tint = mix(vec3(1., .12, .46), vec3(.44, .16, 1.), .5 + .5 * sin(turn * 2. + vWorld.y * 3.));
  tint = mix(tint, vec3(.08, .66, .92), .5 + .5 * sin(vWorld.y * 5. + 1.));
  light += (cloth * .8 + .02) * tint * 13. * max(0., dot(n, hole)) / away * open;
  float edge = pow(1. - abs(dot(n, look)), 2.6);
  light += tint * edge * (.16 + 2.4 * max(0., dot(n, hole) + .35) / away) * open;
  light *= 1.1; light = mix(light, film(light * .82), .85);
  float a = photo.a * uAlpha;
  gl_FragColor = vec4(pow(clamp(light, 0., 1.), vec3(1. / 2.2)) * a, a);
}`;

const HOOK_VERTEX = `
attribute vec3 aBend; uniform vec3 uHang; uniform vec2 uAcross; uniform float uThin;
varying float vEdge, vBehind;
${CAMERA}
void main() {
  vec3 c = uHang + vec3(uAcross.x * aBend.x, aBend.y, uAcross.y * aBend.x);
  vec3 toEye = normalize(uEye - c);
  vec3 along = abs(aBend.x) > .0001 ? normalize(vec3(uAcross.x * -aBend.y, aBend.x, uAcross.y * -aBend.y)) : vec3(0., 1., 0.);
  vec3 out_ = normalize(cross(along, toEye) + vec3(1e-5, 0., 0.));
  vBehind = dot(c - uHang, toEye) < 0. && abs(aBend.y) < .0165 ? 1. : 0.;
  vEdge = aBend.z; gl_Position = seen(c + out_ * aBend.z * uThin);
}`;
const HOOK_FRAGMENT = `
precision mediump float; uniform float uAlpha; varying float vEdge, vBehind;
void main() {
  if (vBehind > .5) discard;
  float shine = .34 + .5 * smoothstep(.55, .0, abs(vEdge + .35));
  gl_FragColor = vec4(vec3(shine, shine * .985, shine * .96) * uAlpha, uAlpha);
}`;

function build(gl: WebGLRenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (import.meta.env.DEV) console.warn(gl.getProgramInfoLog(program));
    return null;
  }
  const places = new Map<string, WebGLUniformLocation | null>();
  return {
    program,
    at: (name: string) => {
      if (!places.has(name))
        places.set(name, gl.getUniformLocation(program, name));
      return places.get(name)!;
    },
  };
}

/** The bent steel over the rail: round its top, then down to the wood. */
function hookPoints() {
  const R = 0.0205;
  const line: [number, number][] = [];
  for (let k = 0; k <= 22; k += 1) {
    const angle = -1.9 + ((Math.PI + 1.9) * k) / 22;
    line.push([Math.sin(angle) * R, Math.cos(angle) * R]);
  }
  line.push([0, -R - 0.002], [0, -HOOK - 0.012]);
  return new Float32Array(line.flatMap(([x, y]) => [x, y, -1, x, y, 1]));
}

/** Each corner of the grid: where in the photo, how thick, which way it leans. */
function bodyOf(pixels: ImageData, key: string) {
  const [w, h] = GRID;
  const [column, row] = shapeCell(key);
  const thick = (x: number, y: number) => {
    const cx = Math.min(Math.max(x, 0), w - 1) + column * w;
    const cy = Math.min(Math.max(y, 0), h - 1) + row * h;
    return (pixels.data[(cy * pixels.width + cx) * 4]! / 255) * THICKEST;
  };
  const corners = new Float32Array(w * h * 5);
  const lean = (value: number) => Math.min(3, Math.max(-3, value));
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1)
      corners.set(
        [
          (x + 0.5) / w,
          (y + 0.5) / h,
          thick(x, y),
          lean(((thick(x + 1, y) - thick(x - 1, y)) * w) / (2 * CLOTH[0])),
          lean(((thick(x, y + 1) - thick(x, y - 1)) * h) / (2 * CLOTH[1])),
        ],
        (y * w + x) * 5,
      );
  const faces: number[] = [];
  for (let y = 0; y < h - 1; y += 1)
    for (let x = 0; x < w - 1; x += 1) {
      const a = y * w + x;
      if (
        !(thick(x, y) + thick(x + 1, y) + thick(x, y + 1) + thick(x + 1, y + 1))
      )
        continue;
      faces.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  return { corners, faces: new Uint16Array(faces) };
}

type Hoodie = {
  key: string;
  corners: WebGLBuffer | null;
  faces: WebGLBuffer | null;
  count: number;
  photo: WebGLTexture | null;
  sharp: WebGLTexture | null;
  /** 0 until its photo is here, then up to 1. */
  shown: number;
};

export type RailGl = NonNullable<ReturnType<typeof createRailGl>>;

export function createRailGl(
  canvas: HTMLCanvasElement,
  keys: readonly string[],
  shapes: ImageData,
) {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: true,
    depth: true,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: "high-performance",
  });
  if (!gl || gl.isContextLost()) return null;
  const cloth = build(gl, CLOTH_VERTEX, CLOTH_FRAGMENT);
  const steel = build(gl, HOOK_VERTEX, HOOK_FRAGMENT);
  if (!cloth || !steel) return null;
  const crisp = gl.getExtension("EXT_texture_filter_anisotropic");
  const buffer = (
    kind: number,
    data: Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer>,
  ) => {
    const made = gl.createBuffer();
    gl.bindBuffer(kind, made);
    gl.bufferData(kind, data, gl.STATIC_DRAW);
    return made;
  };
  const hookLine = hookPoints();
  const hook = buffer(gl.ARRAY_BUFFER, hookLine);
  const hoodies: Hoodie[] = keys.map((key) => {
    const body = bodyOf(shapes, key);
    return {
      key,
      corners: buffer(gl.ARRAY_BUFFER, body.corners),
      faces: buffer(gl.ELEMENT_ARRAY_BUFFER, body.faces),
      count: body.faces.length,
      photo: null,
      sharp: null,
      shown: 0,
    };
  });
  const corner = gl.getAttribLocation(cloth.program, "aAt");
  const thick = gl.getAttribLocation(cloth.program, "aBody");
  const bend = gl.getAttribLocation(steel.program, "aBend");
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthFunc(gl.LEQUAL);
  gl.clearColor(0, 0, 0, 0);

  return {
    has: (index: number, sharp: boolean) =>
      Boolean(sharp ? hoodies[index]?.sharp : hoodies[index]?.photo),
    /** Its photo has arrived: small for the row, sharp for the chosen one. */
    give(index: number, image: TexImageSource, sharp: boolean) {
      const hoodie = hoodies[index];
      if (!hoodie || gl.isContextLost()) return;
      const made = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, made);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        image,
      );
      gl.generateMipmap(gl.TEXTURE_2D);
      for (const [name, value] of [
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      ] as const)
        gl.texParameteri(gl.TEXTURE_2D, name, value);
      if (crisp)
        gl.texParameteri(gl.TEXTURE_2D, crisp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      if (sharp) {
        // Only a few are ever sharp at once.
        const others = hoodies.filter((one) => one.sharp && one !== hoodie);
        if (others.length > 4) {
          gl.deleteTexture(others[0]!.sharp);
          others[0]!.sharp = null;
        }
        hoodie.sharp = made;
      } else hoodie.photo = made;
    },
    /** One picture of the row. Says whether any hoodie is still appearing. */
    draw(rail: Rail, scene: Scene, seconds: number): boolean {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const view = [
        (scene.fov * scene.aspect) / 2,
        scene.fov / 2,
        scene.shift,
        0,
      ];
      const last = keys.length - Math.min(9.5, keys.length * 0.4);
      const row: { hoodie: Hoodie; place: Place; alpha: number; o: number }[] =
        [];
      let appearing = false;
      hoodies.forEach((hoodie, index) => {
        if (rail.taken(index)) {
          hoodie.shown = 0;
          return;
        }
        if (!hoodie.photo && !hoodie.sharp) return;
        const o = rail.offset(index);
        if (hoodie.shown < 1) {
          hoodie.shown = Math.min(1, hoodie.shown + seconds / 0.22);
          appearing ||= hoodie.shown < 1;
        }
        // Where the row ends far right, and starts again out of view.
        const end = Math.min(1, Math.max(0, (last - 0.5 - o) / 1.2));
        const alpha = hoodie.shown * end;
        if (alpha > 0.004)
          row.push({ hoodie, place: placeAt(o, scene), alpha, o });
      });
      const [ex, , ez] = scene.eye;
      const far = ({ x, z }: Place) => (x - ex) ** 2 + (z - ez) ** 2;
      row.sort((a, b) => far(b.place) - far(a.place));

      for (const { hoodie, place, alpha, o } of row) {
        gl.disable(gl.DEPTH_TEST);
        gl.useProgram(steel.program);
        gl.uniform3fv(steel.at("uEye"), [...scene.eye]);
        gl.uniform4fv(steel.at("uView"), view);
        gl.uniform3f(steel.at("uHang"), place.x, RY, place.z);
        gl.uniform2f(steel.at("uAcross"), place.along[1], -place.along[0]);
        gl.uniform1f(steel.at("uThin"), 0.0029);
        gl.uniform1f(steel.at("uAlpha"), alpha);
        gl.bindBuffer(gl.ARRAY_BUFFER, hook);
        gl.enableVertexAttribArray(bend);
        gl.vertexAttribPointer(bend, 3, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, hookLine.length / 3);

        gl.enable(gl.DEPTH_TEST);
        gl.useProgram(cloth.program);
        const [hx, hy] = hangerOf(hoodie.key);
        gl.uniform3fv(cloth.at("uEye"), [...scene.eye]);
        gl.uniform4fv(cloth.at("uView"), view);
        gl.uniform3fv(cloth.at("uArch"), [...scene.arch]);
        gl.uniform3f(cloth.at("uHang"), place.x, RY - HOOK, place.z);
        gl.uniform2f(
          cloth.at("uTurn"),
          Math.cos(place.yaw),
          Math.sin(place.yaw),
        );
        gl.uniform2f(cloth.at("uHook"), hx!, hy!);
        gl.uniform3f(
          cloth.at("uSwing"),
          place.along[0],
          place.along[1],
          rail.swing() * Math.min(1, Math.max(0.3, place.pace)),
        );
        const crowd = Math.min(1, Math.max(0, (Math.abs(o) - 0.3) / 1.2));
        gl.uniform1f(cloth.at("uShade"), o > 0 ? crowd * 0.8 : crowd);
        // The lamp is on the chosen one; the row waits in half light.
        const lit = Math.max(0, 1 - Math.abs(o));
        gl.uniform1f(
          cloth.at("uLit"),
          0.4 + 0.6 * lit + 0.12 * Math.max(0, 1 - Math.abs(Math.abs(o) - 1)),
        );
        gl.uniform1f(cloth.at("uAlpha"), alpha);
        gl.uniform1f(cloth.at("uPale"), hoodie.key.endsWith("white") ? 1 : 0);
        gl.bindTexture(
          gl.TEXTURE_2D,
          Math.abs(o) < 0.98 && hoodie.sharp
            ? hoodie.sharp
            : (hoodie.photo ?? hoodie.sharp),
        );
        gl.bindBuffer(gl.ARRAY_BUFFER, hoodie.corners);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, hoodie.faces);
        gl.enableVertexAttribArray(corner);
        gl.enableVertexAttribArray(thick);
        gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 20, 0);
        gl.vertexAttribPointer(thick, 3, gl.FLOAT, false, 20, 8);
        // Its far side, its near side, and the layers between that close the
        // seam where the two meet.
        for (const push of Math.abs(place.yaw) > 0.05
          ? [-1, -0.6, -0.2, 0.2, 0.6, 1]
          : [1]) {
          gl.uniform1f(cloth.at("uPush"), push);
          gl.drawElements(gl.TRIANGLES, hoodie.count, gl.UNSIGNED_SHORT, 0);
        }
        gl.disableVertexAttribArray(thick);
      }
      return appearing;
    },
    lost: () => gl.isContextLost(),
    dispose() {
      for (const hoodie of hoodies) {
        gl.deleteBuffer(hoodie.corners);
        gl.deleteBuffer(hoodie.faces);
        gl.deleteTexture(hoodie.photo);
        gl.deleteTexture(hoodie.sharp);
      }
      gl.deleteBuffer(hook);
      gl.deleteProgram(cloth.program);
      gl.deleteProgram(steel.program);
    },
  };
}

/** A point of the room on the picture, as parts of its width and height. */
export function onPicture(
  scene: Scene,
  [x, y, z]: readonly [number, number, number],
): [number, number] {
  const deep = scene.eye[2] - z;
  return [
    0.5 + (x - scene.eye[0]) / deep / (scene.fov * scene.aspect),
    0.5 - ((y - scene.eye[1]) / deep - scene.shift) / scene.fov,
  ];
}

/** Which hoodie is under a point of the picture; -1 for none. */
export function hoodieAt(
  rail: Rail,
  scene: Scene,
  count: number,
  [px, py]: readonly [number, number],
): number {
  let best = -1;
  let nearest = Infinity;
  for (let index = 0; index < count; index += 1) {
    if (rail.taken(index)) continue;
    const place = placeAt(rail.offset(index), scene);
    const half = 0.36;
    const [dx, dz] = [Math.cos(place.yaw) * half, -Math.sin(place.yaw) * half];
    const [ax] = onPicture(scene, [place.x - dx, 1.4, place.z - dz]);
    const [bx] = onPicture(scene, [place.x + dx, 1.4, place.z + dz]);
    const [, top] = onPicture(scene, [place.x, RY - 0.05, place.z]);
    const [, foot] = onPicture(scene, [place.x, RY - 1.06, place.z]);
    const slack = 0.06 / (scene.fov * scene.aspect * 3.35);
    if (px < Math.min(ax, bx) - slack || px > Math.max(ax, bx) + slack)
      continue;
    if (py < top || py > foot) continue;
    const far = (place.x - scene.eye[0]) ** 2 + (place.z - scene.eye[2]) ** 2;
    if (far < nearest) [best, nearest] = [index, far];
  }
  return best;
}
