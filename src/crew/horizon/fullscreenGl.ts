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

/** The canvas's WebGL context; asking again gives the same one. */
export function contextFor(
  canvas: HTMLCanvasElement,
  powerPreference: WebGLPowerPreference,
) {
  const gl = canvas.getContext("webgl", {
    antialias: false,
    alpha: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference,
  });
  // dFdx / dFdy, for the stars (stars.ts).
  gl?.getExtension("OES_standard_derivatives");
  // Reading a picture at a chosen sharpness, for the disk (webgl.ts).
  gl?.getExtension("EXT_shader_texture_lod");
  return gl;
}

/** Start compiling and linking; nothing here waits for the driver. */
function startProgram(gl: WebGLRenderingContext, fragment: string) {
  const program = gl.createProgram();
  const vs = gl.createShader(gl.VERTEX_SHADER);
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  if (!program || !vs || !fs) return null;
  gl.shaderSource(vs, VERTEX);
  gl.shaderSource(fs, fragment);
  gl.compileShader(vs);
  gl.compileShader(fs);
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  return { program, vs, fs };
}

/** Check the link (this waits if the driver isn't done) and set up drawing. */
function finishProgram(
  gl: WebGLRenderingContext,
  started: { program: WebGLProgram; vs: WebGLShader; fs: WebGLShader },
  uniformNames: readonly string[],
): FullscreenGl | null {
  const { program, vs, fs } = started;
  const linked = gl.getProgramParameter(program, gl.LINK_STATUS) as boolean;
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!linked) {
    gl.deleteProgram(program);
    return null;
  }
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
}

/** A context with `fragment` linked and ready to draw, or null if WebGL fails. */
export function createFullscreenGl(
  canvas: HTMLCanvasElement,
  fragment: string,
  uniformNames: readonly string[],
  powerPreference: WebGLPowerPreference,
): FullscreenGl | null {
  const gl = contextFor(canvas, powerPreference);
  if (!gl) return null;
  try {
    const started = startProgram(gl, fragment);
    return started ? finishProgram(gl, started, uniformNames) : null;
  } catch {
    return null;
  }
}

/**
 * The same, without freezing the page while the driver compiles: with
 * KHR_parallel_shader_compile the compile runs off the main thread and this
 * polls until it is done; without it, the one blocking check waits for an
 * idle moment. For heavy shaders started before they are needed.
 */
export function createFullscreenGlAsync(
  canvas: HTMLCanvasElement,
  fragment: string,
  uniformNames: readonly string[],
  powerPreference: WebGLPowerPreference,
): Promise<FullscreenGl | null> {
  const gl = contextFor(canvas, powerPreference);
  if (!gl) return Promise.resolve(null);
  let started: ReturnType<typeof startProgram>;
  try {
    started = startProgram(gl, fragment);
  } catch {
    return Promise.resolve(null);
  }
  if (!started) return Promise.resolve(null);
  const ready = started;
  const parallel = gl.getExtension("KHR_parallel_shader_compile") as {
    COMPLETION_STATUS_KHR: number;
  } | null;
  return new Promise((resolve) => {
    const finish = () => {
      try {
        resolve(
          gl.isContextLost() ? null : finishProgram(gl, ready, uniformNames),
        );
      } catch {
        resolve(null);
      }
    };
    const poll = () => {
      if (gl.isContextLost()) return resolve(null);
      if (
        gl.getProgramParameter(ready.program, parallel!.COMPLETION_STATUS_KHR)
      )
        finish();
      else window.setTimeout(poll, 16);
    };
    if (parallel) poll();
    else if (typeof window.requestIdleCallback === "function")
      window.requestIdleCallback(finish, { timeout: 1500 });
    else setTimeout(finish, 200);
  });
}

/** Free the GPU objects and give the context back.
 *
 *  Later, when the page is idle: giving a context back waits for the GPU
 *  to finish (half a second on some machines), and a scene is usually
 *  disposed in the middle of a page change, whose animation would stop. */
export function disposeFullscreenGl(
  state: FullscreenGl | null,
  extra?: (gl: WebGLRenderingContext) => void,
) {
  if (!state) return;
  const { gl } = state;
  const release = () => {
    if (!gl.isContextLost()) {
      extra?.(gl);
      gl.deleteBuffer(state.buffer);
      gl.deleteProgram(state.program);
    }
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
  if (typeof window === "undefined") release();
  // After the page change has played (about 0.7 s), then when idle.
  else
    window.setTimeout(() => {
      if (typeof window.requestIdleCallback === "function")
        window.requestIdleCallback(release, { timeout: 2000 });
      else release();
    }, 1500);
}
