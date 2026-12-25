// Draws, with WebGL 2, the meshes and textures that Blood generates. No image files: colors come from the shaders.
import { axes, perspective, multiply, view } from './matrix.js';

const FIELD = 1.25;
const NUMBERS = 8; // per vertex, like PER_VERTEX in game/mesh.blood
const SIZE = 256, CHUNK = 16, SEA = 20, WATER = 10;
const FOG = [70, 135];

const DAY_LIGHT = `
vec3 skyAt(vec3 d, float sun) {
  float day = smoothstep(-0.15, 0.3, sun);
  float sunset = exp(-abs(sun) * 6.0);
  vec3 high = mix(vec3(0.012, 0.012, 0.05), vec3(0.16, 0.30, 0.42), day);
  vec3 low = mix(vec3(0.05, 0.025, 0.09), vec3(0.95, 0.66, 0.48), day) + sunset * vec3(0.45, 0.10, 0.02);
  return mix(low, high, smoothstep(-0.1, 0.7, d.y));
}`;

const BLOCK_LIGHT = `
uniform mediump sampler2DArray textures;
vec3 skin(int kind, int face, vec2 uv) {
  int part = face == 2 ? 1 : face == 3 ? 2 : 0;
  return pow(texture(textures, vec3(uv, float(kind * 3 + part))).rgb, vec3(2.2));
}
vec3 shade(vec3 base, int kind, int face, float sky, float warm, float sun) {
  float day = smoothstep(-0.15, 0.3, sun);
  float side = face == 2 ? 1.0 : face == 3 ? 0.5 : face < 2 ? 0.8 : 0.68;
  vec3 air = mix(vec3(0.12, 0.13, 0.27), vec3(1.25, 1.15, 1.05), day);
  vec3 light = air * sky * side + vec3(1.25, 0.72, 0.30) * warm * warm * 1.1;
  vec3 c = base * light;
  if (kind == 4) c += base * smoothstep(0.25, 0.6, base.r) * 0.6;
  if (kind == 8) c = max(c, base * smoothstep(0.3, 0.7, base.r) * 1.15);
  return c;
}`;

const BLOCK_VS = `#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec4 data; // face, kind, corner, sky
layout(location=2) in float lamp;
uniform mat4 camera;
out vec3 place; out float corner; out float sky; out float warm;
flat out int face; flat out int kind;
void main() {
  place = pos; face = int(data.x); kind = int(data.y);
  if (kind == ${WATER} && face == 2) place.y -= 0.12;
  corner = data.z / 3.0; sky = data.w; warm = lamp;
  gl_Position = camera * vec4(place, 1.0);
}`;

const BLOCK_FS = `#version 300 es
precision highp float;
in vec3 place; in float corner; in float sky; in float warm;
flat in int face; flat in int kind;
uniform vec3 eye; uniform float sun; uniform float time; uniform float submerged;
out vec4 color;
${BLOCK_LIGHT}
${DAY_LIGHT}
void main() {
  int axis = face / 2;
  vec2 uv = axis == 0 ? place.zy : axis == 1 ? place.xz : place.xy;
  vec3 d = place - eye;
  float far = length(d);
  float alpha = 1.0;
  vec3 base;
  if (kind == ${WATER}) {
    // Two layers sliding in different directions.
    vec2 q = uv * 0.35;
    base = (skin(kind, 2, q + time * vec2(0.02, 0.013)) + skin(kind, 2, q.yx * 1.7 - time * vec2(0.017, 0.024))) * 0.5;
    alpha = mix(0.93, 0.68, abs(d.y) / far);
  } else {
    base = skin(kind, face, uv);
  }
  vec3 final = shade(base, kind, face, sky, warm, sun) * (0.45 + 0.55 * corner);
  vec3 backdrop = skyAt(normalize(d), sun);
  float fog = smoothstep(${FOG[0]}.0, ${FOG[1]}.0, far);
  if (submerged > 0.5) {
    backdrop = vec3(0.02, 0.14, 0.20) * (0.15 + 0.85 * smoothstep(-0.15, 0.3, sun));
    fog = 1.0 - exp(-far * 0.09);
  }
  final = mix(final, backdrop, fog);
  color = vec4(pow(final, vec3(1.0 / 2.2)), mix(alpha, 1.0, fog));
}`;

const SKY_VS = `#version 300 es
out vec2 screen;
void main() {
  screen = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(screen, 1.0, 1.0);
}`;

const SKY_FS = `#version 300 es
precision highp float;
in vec2 screen;
uniform vec3 right, up, back; uniform vec2 aperture; uniform float sun, timeOfDay, submerged;
out vec4 color;
${DAY_LIGHT}
void main() {
  vec3 d = normalize(right * screen.x * aperture.x + up * screen.y * aperture.y - back);
  vec3 c = skyAt(d, sun);
  float a = timeOfDay * 6.28318;
  vec3 body = normalize(vec3(cos(a), sin(a), 0.35));
  float s = dot(d, body);
  c += vec3(1.0, 0.75, 0.5) * (smoothstep(0.9975, 0.998, s) + 0.35 * pow(max(s, 0.0), 60.0));
  // At night a ringed planet rises.
  vec3 l = -body; l.z = 0.3; l = normalize(l);
  vec3 u = normalize(cross(l, vec3(0.3, 1.0, 0.2))), v = cross(l, u);
  vec2 p = vec2(dot(d, u), dot(d, v)) / 0.09;
  if (dot(d, l) > 0.0) {
    float r = length(p), ring = length(p * vec2(1.0, 3.2));
    if (r < 1.0) c = mix(c, vec3(0.45, 0.62, 0.70) * (0.6 + 0.4 * p.x), 0.9);
    else if (ring > 1.45 && ring < 2.1) c = mix(c, vec3(0.75, 0.55, 0.45), 0.7);
  }
  // Stars: a round dot in some cells of the sky.
  vec3 g = floor(d * 60.0);
  float e = fract(sin(dot(g, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float dot_ = 1.0 - smoothstep(0.05, 0.13, length(fract(d * 60.0) - 0.5));
  c += dot_ * step(0.93, e) * (1.0 - smoothstep(-0.2, 0.1, sun)) * smoothstep(0.0, 0.25, d.y);
  if (submerged > 0.5) c = vec3(0.02, 0.14, 0.20) * (0.15 + 0.85 * smoothstep(-0.15, 0.3, sun));
  color = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
}`;

const OUTLINE_VS = `#version 300 es
layout(location=0) in vec3 pos;
uniform mat4 camera; uniform vec3 cell;
out vec3 place;
void main() { place = pos; gl_Position = camera * vec4(cell + 0.5 + (pos - 0.5) * 1.004, 1.0); }`;

// Negative progress draws the edges; from 0 to 1, cracks that grow from the center of each face.
const OUTLINE_FS = `#version 300 es
precision highp float;
in vec3 place;
uniform float progress;
out vec4 color;
vec2 rand2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
void main() {
  if (progress < 0.0) { color = vec4(0.08, 0.03, 0.06, 0.85); return; }
  vec3 b = abs(place - 0.5);
  vec2 uv = b.x > 0.499 ? place.zy : b.y > 0.499 ? place.xz : place.xy;
  vec2 p = uv * 4.0, i = floor(p), f = p - i;
  float near = 9.0, second = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(x, y);
    float d = length(o + rand2(i + o) - f);
    if (d < near) { second = near; near = d; } else if (d < second) second = d;
  }
  float reach = progress * 1.1 - length(uv - 0.5);
  float crack = (1.0 - smoothstep(0.03, 0.05 + progress * 0.09, second - near)) * smoothstep(0.0, 0.12, reach);
  color = vec4(0.05, 0.02, 0.05, crack * 0.85);
}`;

// Loose cubes: the fragments and the block in hand.
const SHARD_VS = `#version 300 es
layout(location=0) in vec3 pos;
uniform mat4 camera; uniform vec3 center; uniform float size; uniform vec2 crop; uniform mat3 rot;
out vec2 uv; flat out int face;
void main() {
  face = (gl_VertexID - 24) / 6; // the faces come after the 24 edge points
  uv = crop + (face < 2 ? pos.zy : face < 4 ? pos.xz : pos.xy) * (crop.x < 0.0 ? 1.0 : 0.2);
  gl_Position = camera * vec4(center + rot * (pos - 0.5) * size, 1.0);
}`;

const SHARD_FS = `#version 300 es
precision highp float;
in vec2 uv; flat in int face;
uniform int kind; uniform float sky, warm, sun;
out vec4 color;
${BLOCK_LIGHT}
void main() { color = vec4(pow(shade(skin(kind, face, uv), kind, face, sky, warm, sun), vec3(1.0 / 2.2)), 1.0); }`;

/** Rotates around the y axis, then around the x axis. */
function rotate(y, x) {
  const sy = Math.sin(y), cy = Math.cos(y), sx = Math.sin(x), cx = Math.cos(x);
  return [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy];
}

/** Whether a chunk can show: before the fog closes in, and not wholly behind the camera. */
function inView([x, z], eye, back, pitch) {
  const dx = x - eye[0], dz = z - eye[2];
  if (Math.hypot(dx, dz) > FOG[1] + CHUNK) return false;
  return Math.abs(pitch) > 0.6 || dx * back[0] + dz * back[2] < CHUNK;
}

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true });
    if (!gl) throw new Error('this browser does not support WebGL 2');
    this.blocks = this.program(BLOCK_VS, BLOCK_FS, ['camera', 'eye', 'sun', 'time', 'submerged']);
    this.sky = this.program(SKY_VS, SKY_FS, ['right', 'up', 'back', 'aperture', 'sun', 'timeOfDay', 'submerged']);
    this.outline = this.program(OUTLINE_VS, OUTLINE_FS, ['camera', 'cell', 'progress']);
    this.shards = this.program(SHARD_VS, SHARD_FS, ['camera', 'center', 'size', 'crop', 'rot', 'kind', 'sky', 'warm', 'sun']);
    this.empty = gl.createVertexArray();
    this.meshes = new Map();
    this.indices = gl.createBuffer();
    this.quads = 0;
    this.makeCube();
    this.makeSea();
    gl.enable(gl.CULL_FACE);
  }

  program(vs, fs, names) {
    const { gl } = this;
    const p = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(kind);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return { p, ...Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)])) };
  }

  /** The 12 edges and 6 faces of a cube, with the faces in the same order as the mesh. */
  makeCube() {
    const { gl } = this;
    const c = (i) => [i & 1, i >> 1 & 1, i >> 2 & 1];
    const edges = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
    // Two diagonals per face: +x, -x, +y, -y, +z, -z.
    const faces = [1, 3, 7, 1, 7, 5, 0, 4, 6, 0, 6, 2, 2, 6, 7, 2, 7, 3, 0, 1, 5, 0, 5, 4, 4, 5, 7, 4, 7, 6, 0, 2, 3, 0, 3, 1];
    this.cube = gl.createVertexArray();
    gl.bindVertexArray(this.cube);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...edges, ...faces].flatMap(c)), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  /** The sea around the world, out to where the fog hides it. */
  makeSea() {
    const a = -FOG[1] - 8, b = SIZE - a, y = SEA + 1, data = [];
    for (const [x0, z0, x1, z1] of [[a, a, b, 0], [a, SIZE, b, b], [a, 0, 0, SIZE], [SIZE, 0, b, SIZE]]) {
      for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x1, z0]]) data.push(x, y, z, 2, WATER, 3, 1, 0);
    }
    this.setMesh('sea', new Float32Array(data), 16, [SIZE / 2, SIZE / 2], true);
  }

  /** Receives the textures from Blood: three layers of `size` x `size` per block kind. */
  useTextures(bytes, size) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, size, size, bytes.length / (size * size * 4), 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharp) gl.texParameterf(gl.TEXTURE_2D_ARRAY, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }

  /** Makes sure there are indices for `n` quads; every mesh shares the same buffer. */
  ensureIndices(n) {
    if (n <= this.quads) return;
    const { gl } = this;
    this.quads = Math.max(n, this.quads * 2, 4096);
    const data = new Uint32Array(this.quads * 6);
    for (let i = 0; i < this.quads; i++) data.set([0, 1, 2, 0, 2, 3].map((k) => i * 4 + k), i * 6);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data, gl.STATIC_DRAW);
  }

  /** Replaces the mesh of one chunk, centered at (x, z). `data` is copied to the graphics card. */
  setMesh(key, data, vertices, center, water = false) {
    const { gl } = this;
    this.ensureIndices(vertices / 4);
    let m = this.meshes.get(key);
    if (!m) {
      m = { vao: gl.createVertexArray(), vbo: gl.createBuffer(), center, water };
      this.meshes.set(key, m);
      gl.bindVertexArray(m.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
      [[3, 0], [4, 12], [1, 28]].forEach(([size, start], i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, size, gl.FLOAT, false, NUMBERS * 4, start);
      });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indices);
      gl.bindVertexArray(null);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    m.n = vertices / 4 * 6;
  }

  fitCanvas() {
    const { canvas, gl } = this;
    const scale = Math.min(devicePixelRatio, 2);
    const w = Math.round(canvas.clientWidth * scale), h = Math.round(canvas.clientHeight * scale);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    return w / Math.max(h, 1);
  }

  /**
   * `target` is the targeted cell, or null; `progress` goes from 0 to 1 while it breaks.
   * `hand` is { kind, swing, sky, warm }, and `shards` a list of small cubes.
   */
  draw({ eye, yaw, pitch, timeOfDay, time, target, progress, submerged, hand, shards }) {
    const { gl } = this;
    const aspect = this.fitCanvas();
    const e = axes(yaw, pitch);
    const lens = perspective(FIELD, aspect, 0.05, 260);
    const camera = multiply(lens, view(eye, e));
    const sun = Math.sin(timeOfDay * Math.PI * 2);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.sky.p);
    gl.uniform3fv(this.sky.right, e.right);
    gl.uniform3fv(this.sky.up, e.up);
    gl.uniform3fv(this.sky.back, e.back);
    const t = Math.tan(FIELD / 2);
    gl.uniform2f(this.sky.aperture, t * aspect, t);
    gl.uniform1f(this.sky.sun, sun);
    gl.uniform1f(this.sky.timeOfDay, timeOfDay);
    gl.uniform1f(this.sky.submerged, submerged);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(this.blocks.p);
    gl.uniformMatrix4fv(this.blocks.camera, false, camera);
    gl.uniform3fv(this.blocks.eye, eye);
    gl.uniform1f(this.blocks.sun, sun);
    gl.uniform1f(this.blocks.time, time);
    gl.uniform1f(this.blocks.submerged, submerged);
    const visible = [...this.meshes].filter(([key, m]) => m.n && (key === 'sea' || inView(m.center, eye, e.back, pitch))).map(([, m]) => m);
    this.drawMeshes(visible.filter((m) => !m.water));
    if (target) this.drawOutline(camera, target, progress);
    this.drawShards(camera, shards, sun);

    gl.useProgram(this.blocks.p);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.CULL_FACE);
    this.drawMeshes(visible.filter((m) => m.water));
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    if (hand) this.drawHand(lens, hand, sun);
  }

  drawMeshes(meshes) {
    const { gl } = this;
    for (const m of meshes) {
      gl.bindVertexArray(m.vao);
      gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0);
    }
  }

  drawShard({ kind, center, size, crop, rot, sky, warm }) {
    const { gl, shards } = this;
    gl.uniform3fv(shards.center, center);
    gl.uniform1f(shards.size, size);
    gl.uniform2fv(shards.crop, crop);
    gl.uniformMatrix3fv(shards.rot, false, rot);
    gl.uniform1i(shards.kind, kind);
    gl.uniform1f(shards.sky, sky);
    gl.uniform1f(shards.warm, warm);
    gl.drawArrays(gl.TRIANGLES, 24, 36);
  }

  prepareShards(camera, sun) {
    const { gl, shards } = this;
    gl.useProgram(shards.p);
    gl.uniformMatrix4fv(shards.camera, false, camera);
    gl.uniform1f(shards.sun, sun);
    gl.bindVertexArray(this.cube);
  }

  drawShards(camera, shards, sun) {
    this.prepareShards(camera, sun);
    for (const s of shards) this.drawShard({ ...s, rot: rotate(s.angle, 0.6) });
  }

  /** The selected block, in the corner of the screen. `swing` goes from 1 to 0 with each hit. */
  drawHand(lens, { kind, swing, sky, warm }, sun) {
    const { gl } = this;
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.prepareShards(lens, sun);
    const arc = Math.sin(swing * Math.PI);
    this.drawShard({ kind, center: [0.62 - arc * 0.25, -0.52 + arc * 0.12, -1.05 - arc * 0.25], size: 0.4, crop: [-1, -1], rot: rotate(0.15 + arc * 0.5, 0.35 - arc * 0.5), sky, warm });
  }

  drawOutline(camera, target, progress) {
    const { gl, outline } = this;
    gl.useProgram(outline.p);
    gl.uniformMatrix4fv(outline.camera, false, camera);
    gl.uniform3fv(outline.cell, target);
    gl.bindVertexArray(this.cube);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(outline.progress, -1);
    gl.drawArrays(gl.LINES, 0, 24);
    if (progress > 0) {
      gl.uniform1f(outline.progress, progress);
      gl.drawArrays(gl.TRIANGLES, 24, 36);
    }
    gl.disable(gl.BLEND);
  }
}
