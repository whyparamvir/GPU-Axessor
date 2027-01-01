// The silicon die behind the title. Six blocks, one per slot, lit in the colour of whoever holds it.
// It moves only when something changes or the pointer does, so it leaves the processor to the note reader.
const FRAG = `#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform vec2 res; uniform float time, wide; uniform vec2 tilt; uniform vec4 slot[6];
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// A block of circuitry: split a rectangle again and again, each level a little finer.
vec3 cells(vec2 p, float seed, float px){
  vec2 q = p; vec2 size = vec2(1.0, 1.0); float id = seed, edge = 1e3; vec2 lo = vec2(0.0), hi = vec2(1.0);
  for (int i = 0; i < 9; i++){
    float r = h(vec2(id, float(i) * 1.7 + 3.1)); vec2 s = hi - lo; float k = 0.3 + 0.4 * r;
    if (s.x * 0.62 > s.y * (0.6 + r * 0.5)) { float c = mix(lo.x, hi.x, k); if (p.x < c) { hi.x = c; id = h(vec2(id, 1.3)) * 91.0; } else { lo.x = c; id = h(vec2(id, 2.9)) * 91.0; } }
    else { float c = mix(lo.y, hi.y, k); if (p.y < c) { hi.y = c; id = h(vec2(id, 4.7)) * 91.0; } else { lo.y = c; id = h(vec2(id, 6.1)) * 91.0; } }
  }
  vec2 d = min(p - lo, hi - p) * vec2(0.62, 1.0); edge = min(d.x, d.y);
  float wall = smoothstep(0.0, px * 1.3 + 0.0022, edge);
  // memory rows or logic grain inside the cell
  float kind = h(vec2(id, 8.8)); float f = kind > 0.5 ? 210.0 : 130.0;
  vec2 g = kind > 0.66 ? vec2(p.x * f * 0.62, p.y * f) : kind > 0.33 ? vec2(0.5, p.y * f * 1.3) : vec2(p.x * f, 0.5);
  float grain = 0.5 + 0.5 * sin(g.x * 6.283) * (kind > 0.66 ? sin(g.y * 6.283) : 1.0) ; if (kind <= 0.66 && kind > 0.33) grain = 0.5 + 0.5 * sin(g.y * 6.283);
  float fade = clamp(1.0 - px * f * 1.6, 0.0, 1.0);
  return vec3(wall, mix(0.5, grain, fade), h(vec2(id, 5.5)));
}
void main(){
  vec2 uv = (gl_FragCoord.xy * 2.0 - res) / res.y;
  // look down at the die from one corner
  vec3 ro = vec3(0.0, 0.0, 3.5), rd = normalize(vec3(uv - vec2(wide * 0.62, -0.05), -2.25));
  float a = -0.50 + tilt.x * 0.05, b = -0.92 + tilt.y * 0.05, c = 0.0;
  mat3 X = mat3(1, 0, 0, 0, cos(b), sin(b), 0, -sin(b), cos(b)), Z = mat3(cos(a), sin(a), 0, -sin(a), cos(a), 0, 0, 0, 1);
  mat3 M = Z * X; vec3 o = M * ro, d = M * rd; float t = -o.z / d.z; vec3 hit = o + d * t;
  vec2 p = hit.xy * vec2(1.0, 1.0) + vec2(1.86, 1.5);        // die spans 3.72 by 3.0
  float px = max(fwidth(p.x), fwidth(p.y));
  vec2 st = vec2(p.x / 1.24, p.y / 1.5); vec2 ij = floor(st), f = fract(st);
  float n = ij.x + (1.0 - ij.y) * 3.0; vec3 col = vec3(0.0);
  float sweep = exp(-pow((p.x + p.y * 0.55 - mix(-1.2, 6.4, time)) * 1.15, 2.0));
  float view = dot(normalize(-d), vec3(0.0, 0.0, 1.0));
  if (ij.x >= 0.0 && ij.x < 3.0 && ij.y >= 0.0 && ij.y < 2.0) {
    vec4 s = vec4(0.0); for (int i = 0; i < 6; i++) if (abs(float(i) - n) < 0.5) s = slot[i];
    vec2 m = vec2(0.035, 0.029), q = (f - m) / (1.0 - 2.0 * m); float in_ = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
    vec3 k = cells(clamp(q, 0.0, 1.0), n * 7.7 + 2.0, px / 1.24);
    // thin films of oxide split white light, so neighbouring cells drift through nearby hues
    float film = k.z * 0.55 + view * 1.1 + p.x * 0.10 - p.y * 0.07 + tilt.x * 0.10;
    vec3 iri = 0.5 + 0.5 * cos(6.283 * (film * vec3(1.0, 1.08, 1.2) + vec3(0.02, 0.34, 0.62)));
    vec3 lit = mix(s.rgb, iri, 0.20) * (0.30 + 0.85 * k.z) ; lit *= 0.62 + 0.5 * k.y;
    lit += s.rgb * pow(k.z, 6.0) * 0.9;
    vec3 dead = vec3(0.045, 0.047, 0.055) * (0.5 + k.z) * (0.7 + 0.4 * k.y);
    col = mix(dead, lit, s.a) * mix(0.16, 1.0, k.x);
    col += (iri * 0.55 + 0.45) * sweep * (0.10 + 0.55 * k.z * k.y) * k.x * mix(0.25, 1.0, s.a);
    col *= in_; col += (1.0 - in_) * vec3(0.030, 0.029, 0.036);
    float rim = smoothstep(0.03, 0.0, min(min(q.x, 1.0 - q.x), min(q.y, 1.0 - q.y))) * in_; col += s.rgb * s.a * rim * 0.28;
  } else {
    // the package around the die: bond pads, then falling light
    vec2 e = max(vec2(0.0) - p, p - vec2(3.72, 3.0)); float dist = max(e.x, e.y);
    float along = e.x > e.y ? p.y : p.x; float pad = step(0.10, dist) * step(dist, 0.19) * step(0.45, fract(along * 11.0));
    col = vec3(0.022, 0.022, 0.028) * exp(-dist * 0.8) + vec3(0.80, 0.56, 0.36) * pad * (0.16 + sweep * 0.8);
    vec3 glow = vec3(0.0); for (int i = 0; i < 6; i++) { float fi = float(i); vec2 c0 = vec2((mod(fi, 3.0) + 0.5) * 1.24, (1.5 - floor(fi / 3.0)) * 1.5); glow += slot[i].rgb * slot[i].a * exp(-dot(p - c0, p - c0) * 0.55); }
    col += glow * 0.055;
  }
  if (t < 0.0) col = vec3(0.0);
  col *= smoothstep(9.0, 2.0, t); col = col / (0.72 + col) * 1.35;
  col = pow(col, vec3(0.86)); col += (h(gl_FragCoord.xy) - 0.5) * 0.012;
  gl_FragColor = vec4(mix(vec3(0.031, 0.031, 0.039), col, smoothstep(0.0, 0.06, max(col.r, max(col.g, col.b)) + 0.05)), 1.0);
}`;
const INK = [[.28, .50, 1], [.12, .80, .64], [1, .42, .22]];

export function die(canvas) {
  const gl = canvas.getContext("webgl", { antialias: false, powerPreference: "low-power", preserveDrawingBuffer: true });
  if (!gl || !gl.getExtension("OES_standard_derivatives")) { canvas.hidden = true; return () => {}; }
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram(); gl.attachShader(pr, make(gl.VERTEX_SHADER, "attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }")); gl.attachShader(pr, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, "p"); gl.vertexAttribPointer(gl.getAttribLocation(pr, "p"), 2, gl.FLOAT, false, 0, 0);
  const at = n => gl.getUniformLocation(pr, n), still = matchMedia("(prefers-reduced-motion: reduce)");
  let now = new Float32Array(24), goal = new Float32Array(24), tilt = [0, 0], want = [0, 0], begun = -1e9, last = 0, busy = false, first = true;
  const frame = ms => {
    const dt = Math.min(.05, (ms - last) / 1000), k = still.matches ? 1 : 1 - Math.exp(-dt * 4.5); last = ms; let moving = 0;
    for (let i = 0; i < 24; i++) { now[i] += (goal[i] - now[i]) * k; moving += Math.abs(goal[i] - now[i]); }
    for (let i = 0; i < 2; i++) { tilt[i] += (want[i] - tilt[i]) * k; moving += Math.abs(want[i] - tilt[i]); }
    const sweep = still.matches ? .62 : Math.min(1, (ms - begun) / 2600);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(at("res"), canvas.width, canvas.height);
    const aspect = canvas.width / canvas.height; gl.uniform1f(at("wide"), aspect > 1 ? Math.min(1, aspect - .75) : 0);
    gl.uniform1f(at("time"), sweep); gl.uniform2f(at("tilt"), tilt[0], tilt[1]); gl.uniform4fv(at("slot"), now); gl.drawArrays(gl.TRIANGLES, 0, 3);
    busy = !still.matches && (moving > .01 || sweep < 1); if (busy) requestAnimationFrame(frame);
  };
  const wake = () => { if (!busy) { busy = true; last = performance.now(); requestAnimationFrame(frame); } };
  new ResizeObserver(() => { const r = Math.min(devicePixelRatio || 1, 1.5); canvas.width = Math.max(1, canvas.clientWidth * r); canvas.height = Math.max(1, canvas.clientHeight * r); wake(); }).observe(canvas);
  canvas.parentElement.addEventListener("pointermove", e => { if (still.matches || e.pointerType === "touch") return; want = [e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1]; wake(); });
  // owners: one entry per slot. 0 to 2 is a group, null is free or offline.
  return owners => {
    const next = new Float32Array(owners.flatMap(g => g == null ? [.3, .3, .34, 0] : [...INK[g], 1]));
    if (!first && next.every((v, i) => v === goal[i])) return;
    goal = next; if (first) { now.set(next); first = false; } begun = performance.now(); wake();
  };
}
