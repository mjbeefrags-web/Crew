/**
 * The plumbing both black holes share: one fragment shader drawn over a
 * full-screen triangle. Each renderer brings its own shader and uniforms.
 */

const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export type FullscreenGl = {
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  buffer: WebGLBuffer;
  uniforms: Record<string, WebGLUniformLocation | null>;
};

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(log ?? "shader compile failed");
  }
  return shader;
}

/** A context with `fragment` linked and ready to draw, or null if WebGL fails. */
export function createFullscreenGl(
  canvas: HTMLCanvasElement,
  fragment: string,
  uniformNames: readonly string[],
  powerPreference: WebGLPowerPreference,
): FullscreenGl | null {
  const gl = canvas.getContext("webgl", {
    antialias: false,
    alpha: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference,
  });
  if (!gl) return null;
  try {
    const program = gl.createProgram();
    if (!program) return null;
    const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fs = compile(gl, gl.FRAGMENT_SHADER, fragment);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    if (!buffer) return null;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const position = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const uniforms: FullscreenGl["uniforms"] = {};
    for (const name of uniformNames)
      uniforms[name] = gl.getUniformLocation(program, name);
    return { gl, program, buffer, uniforms };
  } catch {
    return null;
  }
}

/** Free the GPU objects and give the context back. */
export function disposeFullscreenGl(
  state: FullscreenGl | null,
  extra?: (gl: WebGLRenderingContext) => void,
) {
  if (!state) return;
  const { gl } = state;
  if (!gl.isContextLost()) {
    extra?.(gl);
    gl.deleteBuffer(state.buffer);
    gl.deleteProgram(state.program);
  }
  gl.getExtension("WEBGL_lose_context")?.loseContext();
}
