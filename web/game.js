// Connects the Blood simulation to the browser: input, clock, bag and saved world.
import { Scene } from './scene.js';

// The same positions as game/state.blood.
const X = 0, Y = 1, Z = 2, YAW = 6, PITCH = 7, TIME = 9, TARGET = 10, PROGRESS = 17, SELECTED = 18, CHANGED = 19, CHANGED_KIND = 21, BAG = 24;
const JUMP = 1, MINE = 2, BUILD = 4, RUN = 8;
const SIZE = 256, CELLS = SIZE * SIZE * 64, CHUNK = 16, CHUNKS = SIZE / CHUNK;
const EYES = 1.55, LANTERN = 8, WATER = 10, TEXTURE_SIZE = 64;
const MAX_MESH = 49152 * 4 * 8; // checkerboard: the worst possible chunk
const NAMES = ['', 'Moss', 'Clay', 'Basalt', 'Crystal', 'Log', 'Coral', 'Brick', 'Lantern', 'Sand', 'Water', 'Snow', 'Plank'];
const HOTBAR = [1, 2, 3, 9, 11, 5, 6, 4, 12, 7, 8]; // the slot order; water cannot be carried
const RECIPES = { 7: '1 clay and 1 basalt', 8: '1 crystal and 1 log', 12: '1 log' };
const SAVE_KEY = 'voxel-in-blood.world';

const $ = (id) => document.getElementById(id);
const screen = $('screen');
const keys = new Set();
const taps = new Set(); // what was pressed since the last step, even if already released
let wasm, scene, state, world, meshBuf;
let shards = [], swing = 0;
let seed = 0, changes = {};
let playing = false, previous = 0, savedAt = 0;

const view = (Type, b) => new Type(wasm.memory.buffer, b.p, b.n);
const stateView = () => view(Float64Array, state);

function reserve(n, bytes) {
  const p = wasm.blood_alloc(n * bytes, 16) >>> 0;
  if (!p) throw new Error('not enough memory for the world');
  return { p, n };
}

// ── World ──────────────────────────────────────────────────────────────────────────────────

function mesh(cx, cz) {
  const center = [(cx + 0.5) * CHUNK, (cz + 0.5) * CHUNK];
  for (const water of [0, 1]) {
    const vertices = wasm.game_mesh(world.p, world.n, cx, cz, water, meshBuf.p, meshBuf.n);
    const key = (cz * CHUNKS + cx) * 2 + water;
    if (vertices || scene.meshes.has(key)) scene.setMesh(key, new Float32Array(wasm.memory.buffer, meshBuf.p, vertices * 8), vertices, center, water === 1);
  }
}

function meshAll() {
  for (let z = 0; z < CHUNKS; z++) for (let x = 0; x < CHUNKS; x++) mesh(x, z);
}

/** Rebuilds the chunks that can see the cell. A lantern reaches farther than a shadow. */
function meshNear(i, kind) {
  const x = i % SIZE, z = Math.floor(i / SIZE) % SIZE, reach = kind === LANTERN ? 8 : 1;
  const range = (v) => [Math.max(0, Math.floor((v - reach) / CHUNK)), Math.min(CHUNKS - 1, Math.floor((v + reach) / CHUNK))];
  const [x0, x1] = range(x), [z0, z1] = range(z);
  for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) mesh(cx, cz);
}

function createWorld(saved) {
  seed = saved?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0] >>> 8;
  changes = saved?.changes ?? {};
  wasm.game_generate(world.p, world.n, seed);
  const blocks = view(Uint8Array, world);
  for (const [i, kind] of Object.entries(changes)) blocks[i] = kind;
  wasm.game_new_player(state.p, state.n, world.p, world.n);
  if (saved) stateView().set(saved.state);
  meshAll();
  showHotbar();
}

function save() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ seed, changes, state: [...stateView()] }));
  } catch {
    notify("Couldn't save the world in this browser");
  }
}

function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    return Number.isInteger(s?.seed) && s.state?.length === state.n && s.state.every(Number.isFinite) ? s : null;
  } catch {
    return null;
  }
}

// ── Bag ────────────────────────────────────────────────────────────────────────────────────

/** Paints the side of a block as an icon. Textures start from the bottom, and the picture from the top. */
function icon(textures, kind) {
  const c = document.createElement('canvas');
  c.width = c.height = TEXTURE_SIZE;
  const row = TEXTURE_SIZE * 4, start = kind * 3 * TEXTURE_SIZE * row;
  const image = new ImageData(TEXTURE_SIZE, TEXTURE_SIZE);
  for (let y = 0; y < TEXTURE_SIZE; y++) image.data.set(textures.subarray(start + y * row, start + (y + 1) * row), (TEXTURE_SIZE - 1 - y) * row);
  c.getContext('2d').putImageData(image, 0, 0);
  return c;
}

let slots = [];
function makeHotbar(textures) {
  slots = HOTBAR.map((kind) => {
    const b = document.createElement('button');
    b.className = 'slot';
    b.title = NAMES[kind];
    b.append(icon(textures, kind), document.createElement('span'));
    b.addEventListener('click', () => { choose(kind); b.blur(); });
    $('hotbar').append(b);
    return b;
  });
}

function showHotbar() {
  const e = stateView();
  slots.forEach((b, i) => {
    const n = e[BAG + HOTBAR[i]];
    b.lastChild.textContent = n;
    b.classList.toggle('empty', n === 0);
    b.setAttribute('aria-pressed', e[SELECTED] === HOTBAR[i]);
    b.setAttribute('aria-label', `${NAMES[HOTBAR[i]]}: ${n}`);
  });
}

let clearNotice;
function notify(text) {
  $('notice').textContent = text;
  clearTimeout(clearNotice);
  clearNotice = setTimeout(() => { $('notice').textContent = ''; }, 2200);
}

function choose(kind) {
  stateView()[SELECTED] = kind;
  showHotbar();
  notify(RECIPES[kind] ? `${NAMES[kind]}: press C to craft with ${RECIPES[kind]}` : NAMES[kind]);
}

function craft() {
  const kind = stateView()[SELECTED];
  if (!RECIPES[kind]) return notify(`${NAMES[kind]} can't be crafted. Pick plank, brick or lantern.`);
  const ok = wasm.game_craft(state.p, state.n);
  showHotbar();
  notify(ok ? `You crafted ${kind === 12 ? 4 : 2} ${NAMES[kind].toLowerCase()}` : `Not enough material: ${RECIPES[kind]}`);
}

// ── Effects ────────────────────────────────────────────────────────────────────────────────

const blockAt = (x, y, z) => (y < 0 || y >= 64 || x < 0 || x >= SIZE || z < 0 || z >= SIZE ? 0
  : view(Uint8Array, world)[Math.floor(x) + Math.floor(z) * SIZE + Math.floor(y) * SIZE * SIZE]);
const solid = (x, y, z) => { const t = blockAt(x, y, z); return t !== 0 && t !== WATER; };

/** How much light a point gets from the sky and from lanterns, to light whatever moves. */
function lightAt(x, y, z) {
  let sky = 1;
  for (let a = y; a < 64 && sky > 0.25; a++) if (solid(x, a, z)) sky -= 0.15;
  let warm = 0;
  for (let dy = -4; dy <= 4; dy++) for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
    if (blockAt(x + dx, y + dy, z + dz) === LANTERN) warm = Math.max(warm, 1 - Math.hypot(dx, dy, dz) / 8);
  }
  return { sky: Math.max(sky, 0.25), warm };
}

function spawnShards([x, y, z], kind, amount) {
  const light = lightAt(x + 0.5, y + 1, z + 0.5);
  for (let i = 0; i < amount; i++) {
    const r = () => Math.random();
    const center = [x + 0.15 + r() * 0.7, y + 0.15 + r() * 0.7, z + 0.15 + r() * 0.7];
    const v = [(r() - 0.5) * 3, 1 + r() * 3, (r() - 0.5) * 3];
    shards.push({ kind, center, v, size: 0.07 + r() * 0.09, crop: [r() * 0.8, r() * 0.8], angle: r() * 6, left: 0.5 + r() * 0.5, ...light });
  }
}

function moveShards(dt) {
  for (const s of shards) {
    s.left -= dt;
    s.v[1] -= 16 * dt;
    const [x, y, z] = s.center.map((c, i) => c + s.v[i] * dt);
    if (solid(x, y, z)) s.v = [0, 0, 0];
    else { s.center = [x, y, z]; s.angle += dt * 6; }
  }
  shards = shards.filter((s) => s.left > 0);
}

// ── Main loop ──────────────────────────────────────────────────────────────────────────────

const held = (key) => keys.has(key) || taps.has(key);
const axis = (minus, plus) => held(plus) - held(minus);

function look(dx, dy) {
  const e = stateView();
  e[YAW] = (e[YAW] - dx) % (Math.PI * 2);
  e[PITCH] = Math.max(-1.55, Math.min(1.55, e[PITCH] - dy));
}

function tick(dt) {
  look(axis('ArrowLeft', 'ArrowRight') * dt * 2.2, axis('ArrowUp', 'ArrowDown') * dt * 1.8);
  const buttons = (held('Space') && JUMP) | (held('ShiftLeft') && RUN)
    | ((held('Mouse0') || held('KeyF')) && MINE) | ((held('Mouse2') || held('KeyG')) && BUILD);
  wasm.game_tick(state.p, state.n, world.p, world.n, axis('KeyS', 'KeyW'), axis('KeyA', 'KeyD'), buttons, dt);
  taps.clear();
  const e = stateView();
  const breaking = e[PROGRESS] > 0;
  swing = Math.max(0, swing - dt * 4);
  if (breaking && swing === 0) {
    swing = 1;
    const c = e.slice(TARGET + 1, TARGET + 4);
    spawnShards(c, blockAt(...c), 3);
  }
  moveShards(dt);
  if (e[CHANGED]) {
    const i = e[CHANGED] - 1;
    const c = [i % SIZE, Math.floor(i / (SIZE * SIZE)), Math.floor(i / SIZE) % SIZE];
    swing = 1;
    if (!solid(...c)) spawnShards(c, e[CHANGED_KIND], 22);
    changes[i] = view(Uint8Array, world)[i];
    meshNear(i, e[CHANGED_KIND]);
    showHotbar();
  }
}

function frame(now) {
  const dt = Math.min((now - previous) / 1000, 0.05);
  previous = now;
  if (playing) {
    tick(dt);
    if (now - savedAt > 5000) { savedAt = now; save(); }
  }
  const e = stateView();
  const eye = [e[X], e[Y] + EYES, e[Z]];
  const kind = e[SELECTED];
  scene.draw({
    eye, shards, submerged: blockAt(...eye) === WATER ? 1 : 0,
    hand: playing && e[BAG + kind] ? { kind, swing, ...lightAt(...eye) } : null,
    yaw: e[YAW], pitch: e[PITCH], timeOfDay: e[TIME], time: now / 1000,
    target: playing && e[TARGET] ? e.slice(TARGET + 1, TARGET + 4) : null, progress: e[PROGRESS],
  });
  requestAnimationFrame(frame);
}

// ── Input ──────────────────────────────────────────────────────────────────────────────────

function press(key) {
  keys.add(key);
  taps.add(key);
}

function start() {
  playing = true;
  $('menu').hidden = true;
  document.activeElement?.blur();
  // Without pointer capture, you can still play by dragging or with the arrow keys.
  screen.requestPointerLock?.()?.catch?.(() => notify('Drag the mouse or use the arrow keys to look'));
}

function pause() {
  if (!playing) return;
  playing = false;
  keys.clear();
  taps.clear();
  save();
  document.exitPointerLock?.();
  $('play').textContent = 'Continue';
  $('new').hidden = false;
  $('menu').hidden = false;
}

$('play').addEventListener('click', start);
$('new').addEventListener('click', () => {
  if (!confirm('Creating a new world deletes this one. Continue?')) return;
  createWorld(null);
  save();
  start();
});

addEventListener('keydown', (ev) => {
  if (!playing) return;
  if (ev.code === 'Escape') return pause();
  if (ev.metaKey || ev.ctrlKey) return;
  ev.preventDefault();
  if (ev.repeat) return;
  if (ev.code === 'KeyC') return craft();
  const slot = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus'].indexOf(ev.code);
  if (slot >= 0) return choose(HOTBAR[slot]);
  press(ev.code);
});
addEventListener('keyup', (ev) => keys.delete(ev.code));

screen.addEventListener('mousedown', (ev) => { if (playing) press(`Mouse${ev.button}`); });
addEventListener('mouseup', (ev) => keys.delete(`Mouse${ev.button}`));
screen.addEventListener('contextmenu', (ev) => ev.preventDefault());
addEventListener('mousemove', (ev) => {
  const locked = document.pointerLockElement === screen;
  if (playing && (locked || ev.buttons)) look(ev.movementX * 0.0024, ev.movementY * 0.0024);
});
addEventListener('wheel', (ev) => {
  if (playing && ev.deltaY) choose(HOTBAR[(HOTBAR.indexOf(stateView()[SELECTED]) + Math.sign(ev.deltaY) + HOTBAR.length) % HOTBAR.length]);
}, { passive: true });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) pause(); });
addEventListener('blur', pause);
addEventListener('pagehide', () => { if (playing) save(); });

// ── Start ──────────────────────────────────────────────────────────────────────────────────

try {
  scene = new Scene(screen);
  wasm = (await WebAssembly.instantiateStreaming(fetch('game.wasm'))).instance.exports;
  wasm.__wasm_call_ctors?.();
  state = reserve(wasm.game_size(), 8);
  world = reserve(CELLS, 1);
  meshBuf = reserve(MAX_MESH, 4);
  const textures = reserve(wasm.game_texture_size(), 1);
  wasm.game_paint(textures.p, textures.n);
  scene.useTextures(view(Uint8Array, textures), TEXTURE_SIZE);
  makeHotbar(view(Uint8Array, textures));
  const saved = loadSave();
  createWorld(saved);
  $('play').textContent = saved ? 'Continue' : 'Play';
  $('new').hidden = !saved;
  $('play').disabled = false;
  requestAnimationFrame((t) => { previous = savedAt = t; frame(t); });
} catch (error) {
  $('text').textContent = `The game did not load: ${error.message}`;
  $('play').hidden = true;
}
