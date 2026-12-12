/**
 * Star dash — diagonal streak layer (top-right to bottom-left).
 *
 * Used by Voyage transitions:
 *   - Transition 1 (zoom): progress tied to zoom-out scale
 *   - Transition 2 (orbit): progress tied to orbital theta
 *
 * Respects prefers-reduced-motion and graphics budget tier.
 */

import { prefersReducedMotion } from "../../lib/motion";
import { getGraphicsState } from "../../lib/graphicsBudget";

interface StarDashConfig {
  width: number;
  height: number;
  /** Diagonal direction: 'tr-bl' = top-right to bottom-left */
  diagonal: "tr-bl";
}

export interface StarDash {
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  buffers: { positions: WebGLBuffer; uvs: WebGLBuffer };
  uniforms: Map<string, WebGLUniformLocation>;
  attribs: { aPos: number; aUv: number };
  config: StarDashConfig;
  enabled: boolean;
  particleCount: number;
}

/** Vertex shader (WebGL1): emits streaks along the diagonal vector. */
const VERT = `
attribute vec2 a_position;
attribute vec2 a_uv;

uniform vec2 uResolution;
uniform float uProgress;
uniform float uDensity;
uniform float uSpeed;
uniform float uTime;

varying vec2 v_uv;
varying float v_alpha;

void main() {
  // Diagonal vector: top-right (1,0) -> bottom-left (0,1)
  vec2 dashDir = normalize(vec2(-1.0, 1.0));
  vec2 dashStart = vec2(1.0, 0.0);
  vec2 dashEnd = vec2(0.0, 1.0);

  // Position along diagonal based on progress
  vec2 center = mix(dashStart, dashEnd, uProgress);

  // Streak offset along diagonal (a_position.x = streak index, a_position.y = along streak)
  float streakIndex = a_position.x;
  float streakPos = a_position.y; // 0 to 1 along streak

  // Streak length in normalized coords
  float streakLen = 0.08 * uDensity;

  // Position: center + along diagonal + perpendicular jitter
  float perp = (mod(streakIndex * 13.7 + uTime * 0.3, 1.0) - 0.5) * 0.02;
  vec2 pos = center + dashDir * (streakPos - 0.5) * streakLen + vec2(-dashDir.y, dashDir.x) * perp;

  // Convert to clip space
  vec2 clip = (pos * 2.0 - 1.0) * vec2(uResolution.x / uResolution.y, 1.0);
  gl_Position = vec4(clip, 0.0, 1.0);

  // UV for gradient along streak
  v_uv = vec2(streakPos, streakIndex / 200.0);

  // Alpha: fade at ends, pulse with time
  float fade = smoothstep(0.0, 0.1, streakPos) * smoothstep(1.0, 0.9, streakPos);
  float pulse = 0.6 + 0.4 * sin(uTime * uSpeed * 3.0 + streakIndex * 0.7);
  v_alpha = fade * pulse * uDensity;
}
`;

/** Fragment shader (WebGL1): accretion-disk colored streaks with additive glow. */
const FRAG = `
precision highp float;

varying vec2 v_uv;
varying float v_alpha;

uniform vec3 uColorA;  // --disk
uniform vec3 uColorB;  // --disk-hover

void main() {
  // Gradient along streak: bright center, fade to transparent
  float core = smoothstep(0.45, 0.55, v_uv.x);
  float glow = 1.0 - abs(v_uv.x - 0.5) * 2.0;
  float alpha = v_alpha * glow * (0.3 + 0.7 * core);

  // Color shift: colorA at start, colorB at end
  vec3 color = mix(uColorA, uColorB, v_uv.x);

  // Additive blend for glow effect
  gl_FragColor = vec4(color * alpha * 2.0, alpha);
}
`;

/** Compile shader program. */
function createProgram(
  gl: WebGLRenderingContext,
  vert: string,
  frag: string,
): WebGLProgram {
  const vs = gl.createShader(gl.VERTEX_SHADER)!;
  gl.shaderSource(vs, vert);
  gl.compileShader(vs);
  if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
    throw new Error("Vertex shader: " + gl.getShaderInfoLog(vs));
  }
  const fs = gl.createShader(gl.FRAGMENT_SHADER)!;
  gl.shaderSource(fs, frag);
  gl.compileShader(fs);
  if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
    throw new Error("Fragment shader: " + gl.getShaderInfoLog(fs));
  }
  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error("Program link: " + gl.getProgramInfoLog(prog));
  }
  return prog;
}

/** Create star dash instance. */
export function createStarDash(
  gl: WebGLRenderingContext,
  config: StarDashConfig,
): StarDash {
  const program = createProgram(gl, VERT, FRAG);

  // Uniform locations
  const uniforms = new Map<string, WebGLUniformLocation>([
    ["uProgress", gl.getUniformLocation(program, "uProgress")!],
    ["uDensity", gl.getUniformLocation(program, "uDensity")!],
    ["uSpeed", gl.getUniformLocation(program, "uSpeed")!],
    ["uTime", gl.getUniformLocation(program, "uTime")!],
    ["uResolution", gl.getUniformLocation(program, "uResolution")!],
    ["uColorA", gl.getUniformLocation(program, "uColorA")!],
    ["uColorB", gl.getUniformLocation(program, "uColorB")!],
  ]);

  // Attribute locations
  const aPos = gl.getAttribLocation(program, "a_position");
  const aUv = gl.getAttribLocation(program, "a_uv");

  // Positions: [streakIndex, streakPos] for N streaks * 2 vertices (line strip)
  const STREAK_COUNT = 200;
  const positions = new Float32Array(STREAK_COUNT * 2 * 2);
  const uvs = new Float32Array(STREAK_COUNT * 2 * 2);
  let pi = 0,
    ui = 0;
  for (let i = 0; i < STREAK_COUNT; i++) {
    // Two vertices per streak (start, end)
    positions[pi++] = i;
    positions[pi++] = 0.0;
    positions[pi++] = i;
    positions[pi++] = 1.0;
    uvs[ui++] = 0.0;
    uvs[ui++] = i / STREAK_COUNT;
    uvs[ui++] = 1.0;
    uvs[ui++] = i / STREAK_COUNT;
  }

  const posBuf = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
  gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);

  const uvBuf = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
  gl.bufferData(gl.ARRAY_BUFFER, uvs, gl.STATIC_DRAW);

  return {
    gl,
    program,
    buffers: { positions: posBuf, uvs: uvBuf },
    uniforms,
    attribs: { aPos, aUv },
    config,
    enabled: false,
    particleCount: STREAK_COUNT,
  };
}

/** Update uniforms and render. */
export function renderStarDash(
  dash: StarDash,
  params: { progress: number; density: number; speed: number; time: number },
): void {
  if (!dash.enabled) return;

  // Respect reduced motion and graphics budget
  if (prefersReducedMotion() || getGraphicsState().effective === "still")
    return;

  const { gl, program, buffers, uniforms, attribs, config } = dash;

  gl.useProgram(program);

  // Bind position buffer
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers.positions);
  gl.enableVertexAttribArray(attribs.aPos);
  gl.vertexAttribPointer(attribs.aPos, 2, gl.FLOAT, false, 0, 0);

  // Bind uv buffer
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers.uvs);
  gl.enableVertexAttribArray(attribs.aUv);
  gl.vertexAttribPointer(attribs.aUv, 2, gl.FLOAT, false, 0, 0);

  // Enable additive blending for glow
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE); // additive
  gl.disable(gl.DEPTH_TEST);

  gl.uniform1f(uniforms.get("uProgress")!, params.progress);
  gl.uniform1f(uniforms.get("uDensity")!, params.density);
  gl.uniform1f(uniforms.get("uSpeed")!, params.speed);
  gl.uniform1f(uniforms.get("uTime")!, params.time);
  gl.uniform2f(uniforms.get("uResolution")!, config.width, config.height);
  // --disk #fec652 (254, 198, 82) / 255
  gl.uniform3f(uniforms.get("uColorA")!, 254 / 255, 198 / 255, 82 / 255);
  // --disk-hover #ffd476 (255, 212, 118) / 255
  gl.uniform3f(uniforms.get("uColorB")!, 255 / 255, 212 / 255, 118 / 255);

  gl.drawArrays(gl.LINES, 0, dash.particleCount * 2);

  gl.disable(gl.BLEND);
  gl.enable(gl.DEPTH_TEST);
}

/** Resize dash (call on canvas resize). */
export function resizeStarDash(
  dash: StarDash,
  width: number,
  height: number,
): void {
  dash.config.width = width;
  dash.config.height = height;
}

/** Cleanup. */
export function disposeStarDash(dash: StarDash): void {
  const { gl, program, buffers } = dash;
  gl.deleteProgram(program);
  gl.deleteBuffer(buffers.positions);
  gl.deleteBuffer(buffers.uvs);
}
