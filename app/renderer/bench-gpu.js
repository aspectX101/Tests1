'use strict';
// Leistungstest, graphics part (Web Worker): renders a fixed 3D test scene (1280x720, several shader passes) as fast as
// possible, without vsync, and counts frames per second. Each frame waits for the GPU (1-pixel read), so the number is
// real rendering throughput. Read-only: nothing on the PC is changed.
self.onmessage = (e) => {
  const { width = 1280, height = 720, seconds = 4, passes = 4 } = e.data || {};
  let gl;
  try {
    gl = new OffscreenCanvas(width, height).getContext('webgl2', { antialias: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  } catch { gl = null; }
  if (!gl) { self.postMessage({ phase: 'result', error: 'bench_no_gpu' }); return; }
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`));
  // Procedural terrain-like noise with lighting: stands in for the per-pixel work of a game scene.
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, `#version 300 es
precision highp float; in vec2 uv; uniform float t; uniform float k; out vec4 o;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 8; i++) { v += a * n(p); p = p * 2.02 + vec2(1.7, 9.2); a *= .5; } return v; }
void main(){
  vec2 p = uv * vec2(6., 3.4) + vec2(t * .2, k);
  float e = .02, v = fbm(p), dx = fbm(p + vec2(e, 0.)) - v, dy = fbm(p + vec2(0., e)) - v;
  vec3 nrm = normalize(vec3(-dx / e, -dy / e, 1.));
  float light = max(dot(nrm, normalize(vec3(.4, .5, .8))), 0.);
  vec3 c = mix(vec3(.05, .15, .1), vec3(.9), v) * (.3 + .7 * light);
  o = vec4(c, 1.);
}`));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { self.postMessage({ phase: 'result', error: 'bench_no_gpu' }); return; }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uT = gl.getUniformLocation(prog, 't'), uK = gl.getUniformLocation(prog, 'k');
  gl.viewport(0, 0, width, height);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const px = new Uint8Array(4);
  let frames = 0;
  const draw = () => {
    gl.uniform1f(uT, frames * 0.016);
    for (let i = 0; i < passes; i++) { gl.uniform1f(uK, i * 3.1); gl.drawArrays(gl.TRIANGLES, 0, 6); }
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // wait until the GPU has finished this frame
    frames++;
  };
  const warm = performance.now() + 500;
  while (performance.now() < warm) draw();
  frames = 0;
  const start = performance.now(), end = start + seconds * 1000;
  let next = start + 200;
  while (performance.now() < end) {
    draw();
    if (performance.now() > next) { next += 200; self.postMessage({ phase: 'gpu', done: (performance.now() - start) / (seconds * 1000) }); }
  }
  const fps = frames / ((performance.now() - start) / 1000);
  let name = '';
  try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''); } catch { name = ''; }
  // "ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x...) Direct3D11 vs_5_0 ps_5_0, D3D11)" -> "NVIDIA GeForce RTX 4070"
  const m = /ANGLE \([^,]*,\s*([^,(]+?)\s*(?:\(0x[0-9a-f]+\))?\s*(?:Direct3D|,|$)/i.exec(name);
  self.postMessage({ phase: 'result', fps, name: (m ? m[1] : name.replace(/^ANGLE \((?:[^,()]+,\s*)?/, '').replace(/\s*\(0x[0-9a-f]+\).*$/i, '')).replace(/[^\w .()+\-/]/g, '').trim().slice(0, 80) });
};
