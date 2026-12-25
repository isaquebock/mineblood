// Liga a simulação em Blood ao navegador: entrada, relógio, mochila e mundo salvo.
import { Cena } from './cena.js';

// As mesmas posições de jogo/estado.blood.
const X = 0, Y = 1, Z = 2, GIRO = 6, INCLINACAO = 7, HORA = 9, MIRA = 10, PROGRESSO = 17, ESCOLHIDO = 18, MUDOU = 19, TIPO_MUDOU = 21, MOCHILA = 24;
const PULAR = 1, MINERAR = 2, CONSTRUIR = 4, CORRER = 8;
const LADO = 256, CELULAS = LADO * LADO * 64, PEDACO = 16, PEDACOS = LADO / PEDACO;
const OLHOS = 1.55, LANTERNA = 8, AGUA = 10, LADO_TEXTURA = 64;
const MAIOR_MALHA = 49152 * 4 * 8; // tabuleiro de xadrez: o pior pedaço possível
const NOMES = ['', 'Musgo', 'Argila', 'Basalto', 'Cristal', 'Tronco', 'Coral', 'Tijolo', 'Lanterna', 'Areia', 'Água', 'Neve', 'Tábua'];
const NA_BARRA = [1, 2, 3, 9, 11, 5, 6, 4, 12, 7, 8]; // a ordem das vagas; água não se carrega
const RECEITAS = { 7: '1 argila e 1 basalto', 8: '1 cristal e 1 tronco', 12: '1 tronco' };
const CHAVE = 'voxel-in-blood.mundo';

const $ = (id) => document.getElementById(id);
const canvas = $('tela');
const teclas = new Set();
const toques = new Set(); // o que foi apertado desde o último passo, mesmo que já solto
let blood, cena, st, mundo, malha;
let estilhacos = [], golpe = 0;
let semente = 0, mudancas = {};
let jogando = false, antes = 0, salvoEm = 0;

const memoria = (Tipo, b) => new Tipo(blood.memory.buffer, b.p, b.n);
const estado = () => memoria(Float64Array, st);

function reservar(n, bytes) {
  const p = blood.blood_alloc(n * bytes, 16) >>> 0;
  if (!p) throw new Error('sem memória para o mundo');
  return { p, n };
}

// ── Mundo ──────────────────────────────────────────────────────────────────────────────────

function malhar(px, pz) {
  const centro = [(px + 0.5) * PEDACO, (pz + 0.5) * PEDACO];
  for (const agua of [0, 1]) {
    const vertices = blood.jogo_malhar(mundo.p, mundo.n, px, pz, agua, malha.p, malha.n);
    const chave = (pz * PEDACOS + px) * 2 + agua;
    if (vertices || cena.malhas.has(chave)) cena.trocarMalha(chave, new Float32Array(blood.memory.buffer, malha.p, vertices * 8), vertices, centro, agua === 1);
  }
}

function malharTudo() {
  for (let z = 0; z < PEDACOS; z++) for (let x = 0; x < PEDACOS; x++) malhar(x, z);
}

/** Refaz os pedaços que enxergam a célula. Uma lanterna alcança mais longe que uma sombra. */
function malharPerto(i, tipo) {
  const x = i % LADO, z = Math.floor(i / LADO) % LADO, raio = tipo === LANTERNA ? 8 : 1;
  const faixa = (v) => [Math.max(0, Math.floor((v - raio) / PEDACO)), Math.min(PEDACOS - 1, Math.floor((v + raio) / PEDACO))];
  const [x0, x1] = faixa(x), [z0, z1] = faixa(z);
  for (let pz = z0; pz <= z1; pz++) for (let px = x0; px <= x1; px++) malhar(px, pz);
}

function criarMundo(salvo) {
  semente = salvo?.semente ?? crypto.getRandomValues(new Uint32Array(1))[0] >>> 8;
  mudancas = salvo?.mudancas ?? {};
  blood.jogo_gerar(mundo.p, mundo.n, semente);
  const blocos = memoria(Uint8Array, mundo);
  for (const [i, tipo] of Object.entries(mudancas)) blocos[i] = tipo;
  blood.jogo_novo_jogador(st.p, st.n, mundo.p, mundo.n);
  if (salvo) estado().set(salvo.estado);
  malharTudo();
  mostrarBarra();
}

function salvar() {
  try {
    localStorage.setItem(CHAVE, JSON.stringify({ semente, mudancas, estado: [...estado()] }));
  } catch {
    avisar('Não deu para salvar o mundo neste navegador');
  }
}

function lerSalvo() {
  try {
    const s = JSON.parse(localStorage.getItem(CHAVE));
    return Number.isInteger(s?.semente) && s.estado?.length === st.n && s.estado.every(Number.isFinite) ? s : null;
  } catch {
    return null;
  }
}

// ── Mochila ────────────────────────────────────────────────────────────────────────────────

/** Pinta a lateral do bloco num ícone. A textura começa de baixo, e a imagem, de cima. */
function icone(texturas, tipo) {
  const c = document.createElement('canvas');
  c.width = c.height = LADO_TEXTURA;
  const linha = LADO_TEXTURA * 4, inicio = tipo * 3 * LADO_TEXTURA * linha;
  const imagem = new ImageData(LADO_TEXTURA, LADO_TEXTURA);
  for (let y = 0; y < LADO_TEXTURA; y++) imagem.data.set(texturas.subarray(inicio + y * linha, inicio + (y + 1) * linha), (LADO_TEXTURA - 1 - y) * linha);
  c.getContext('2d').putImageData(imagem, 0, 0);
  return c;
}

let vagas = [];
function criarBarra(texturas) {
  vagas = NA_BARRA.map((tipo) => {
    const b = document.createElement('button');
    b.className = 'vaga';
    b.title = NOMES[tipo];
    b.append(icone(texturas, tipo), document.createElement('span'));
    b.addEventListener('click', () => { escolher(tipo); b.blur(); });
    $('barra').append(b);
    return b;
  });
}

function mostrarBarra() {
  const e = estado();
  vagas.forEach((b, i) => {
    const n = e[MOCHILA + NA_BARRA[i]];
    b.lastChild.textContent = n;
    b.classList.toggle('vazia', n === 0);
    b.setAttribute('aria-pressed', e[ESCOLHIDO] === NA_BARRA[i]);
    b.setAttribute('aria-label', `${NOMES[NA_BARRA[i]]}: ${n}`);
  });
}

let apagar;
function avisar(texto) {
  $('aviso').textContent = texto;
  clearTimeout(apagar);
  apagar = setTimeout(() => { $('aviso').textContent = ''; }, 2200);
}

function escolher(tipo) {
  estado()[ESCOLHIDO] = tipo;
  mostrarBarra();
  avisar(RECEITAS[tipo] ? `${NOMES[tipo]}: C fabrica com ${RECEITAS[tipo]}` : NOMES[tipo]);
}

function fabricar() {
  const tipo = estado()[ESCOLHIDO];
  if (!RECEITAS[tipo]) return avisar(`${NOMES[tipo]} não se fabrica. Escolha tábua, tijolo ou lanterna.`);
  const deu = blood.jogo_fabricar(st.p, st.n);
  mostrarBarra();
  avisar(deu ? `Você fabricou ${tipo === 12 ? 4 : 2} de ${NOMES[tipo].toLowerCase()}` : `Falta material: ${RECEITAS[tipo]}`);
}

// ── Efeitos ────────────────────────────────────────────────────────────────────────────────

const blocoEm = (x, y, z) => (y < 0 || y >= 64 || x < 0 || x >= LADO || z < 0 || z >= LADO ? 0
  : memoria(Uint8Array, mundo)[Math.floor(x) + Math.floor(z) * LADO + Math.floor(y) * LADO * LADO]);
const solido = (x, y, z) => { const t = blocoEm(x, y, z); return t !== 0 && t !== AGUA; };

/** Quanto o ponto vê do céu e das lanternas, para iluminar o que se mexe. */
function luzEm(x, y, z) {
  let ceu = 1;
  for (let a = y; a < 64 && ceu > 0.25; a++) if (solido(x, a, z)) ceu -= 0.15;
  let quente = 0;
  for (let dy = -4; dy <= 4; dy++) for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
    if (blocoEm(x + dx, y + dy, z + dz) === LANTERNA) quente = Math.max(quente, 1 - Math.hypot(dx, dy, dz) / 8);
  }
  return { ceu: Math.max(ceu, 0.25), quente };
}

function soltarEstilhacos([x, y, z], tipo, quantos) {
  const luz = luzEm(x + 0.5, y + 1, z + 0.5);
  for (let i = 0; i < quantos; i++) {
    const s = () => Math.random();
    const centro = [x + 0.15 + s() * 0.7, y + 0.15 + s() * 0.7, z + 0.15 + s() * 0.7];
    const v = [(s() - 0.5) * 3, 1 + s() * 3, (s() - 0.5) * 3];
    estilhacos.push({ tipo, centro, v, tamanho: 0.07 + s() * 0.09, recorte: [s() * 0.8, s() * 0.8], angulo: s() * 6, resta: 0.5 + s() * 0.5, ...luz });
  }
}

function moverEstilhacos(dt) {
  for (const e of estilhacos) {
    e.resta -= dt;
    e.v[1] -= 16 * dt;
    const [x, y, z] = e.centro.map((c, i) => c + e.v[i] * dt);
    if (solido(x, y, z)) e.v = [0, 0, 0];
    else { e.centro = [x, y, z]; e.angulo += dt * 6; }
  }
  estilhacos = estilhacos.filter((e) => e.resta > 0);
}

// ── Laço principal ─────────────────────────────────────────────────────────────────────────

const apertada = (tecla) => teclas.has(tecla) || toques.has(tecla);
const eixo = (menos, mais) => apertada(mais) - apertada(menos);

function olhar(dx, dy) {
  const e = estado();
  e[GIRO] = (e[GIRO] - dx) % (Math.PI * 2);
  e[INCLINACAO] = Math.max(-1.55, Math.min(1.55, e[INCLINACAO] - dy));
}

function passo(dt) {
  olhar(eixo('ArrowLeft', 'ArrowRight') * dt * 2.2, eixo('ArrowUp', 'ArrowDown') * dt * 1.8);
  const botoes = (apertada('Space') && PULAR) | (apertada('ShiftLeft') && CORRER)
    | ((apertada('Mouse0') || apertada('KeyF')) && MINERAR) | ((apertada('Mouse2') || apertada('KeyG')) && CONSTRUIR);
  blood.jogo_passo(st.p, st.n, mundo.p, mundo.n, eixo('KeyS', 'KeyW'), eixo('KeyA', 'KeyD'), botoes, dt);
  toques.clear();
  const e = estado();
  const batendo = e[PROGRESSO] > 0;
  golpe = Math.max(0, golpe - dt * 4);
  if (batendo && golpe === 0) {
    golpe = 1;
    const c = e.slice(MIRA + 1, MIRA + 4);
    soltarEstilhacos(c, blocoEm(...c), 3);
  }
  moverEstilhacos(dt);
  if (e[MUDOU]) {
    const i = e[MUDOU] - 1;
    const c = [i % LADO, Math.floor(i / (LADO * LADO)), Math.floor(i / LADO) % LADO];
    golpe = 1;
    if (!solido(...c)) soltarEstilhacos(c, e[TIPO_MUDOU], 22);
    mudancas[i] = memoria(Uint8Array, mundo)[i];
    malharPerto(i, e[TIPO_MUDOU]);
    mostrarBarra();
  }
}

function quadro(agora) {
  const dt = Math.min((agora - antes) / 1000, 0.05);
  antes = agora;
  if (jogando) {
    passo(dt);
    if (agora - salvoEm > 5000) { salvoEm = agora; salvar(); }
  }
  const e = estado();
  const olho = [e[X], e[Y] + OLHOS, e[Z]];
  const tipo = e[ESCOLHIDO];
  cena.desenhar({
    olho, estilhacos, submerso: blocoEm(...olho) === AGUA ? 1 : 0,
    mao: jogando && e[MOCHILA + tipo] ? { tipo, golpe, ...luzEm(...olho) } : null,
    giro: e[GIRO], inclinacao: e[INCLINACAO], hora: e[HORA], tempo: agora / 1000,
    mira: jogando && e[MIRA] ? e.slice(MIRA + 1, MIRA + 4) : null, progresso: e[PROGRESSO],
  });
  requestAnimationFrame(quadro);
}

// ── Entrada ────────────────────────────────────────────────────────────────────────────────

function apertar(tecla) {
  teclas.add(tecla);
  toques.add(tecla);
}

function comecar() {
  jogando = true;
  $('menu').hidden = true;
  document.activeElement?.blur();
  // Sem a captura do mouse, dá para jogar arrastando ou com as setas.
  canvas.requestPointerLock?.()?.catch?.(() => avisar('Arraste o mouse ou use as setas para olhar'));
}

function pausar() {
  if (!jogando) return;
  jogando = false;
  teclas.clear();
  toques.clear();
  salvar();
  document.exitPointerLock?.();
  $('jogar').textContent = 'Continuar';
  $('novo').hidden = false;
  $('menu').hidden = false;
}

$('jogar').addEventListener('click', comecar);
$('novo').addEventListener('click', () => {
  if (!confirm('Criar outro mundo apaga este. Continuar?')) return;
  criarMundo(null);
  salvar();
  comecar();
});

addEventListener('keydown', (ev) => {
  if (!jogando) return;
  if (ev.code === 'Escape') return pausar();
  if (ev.metaKey || ev.ctrlKey) return;
  ev.preventDefault();
  if (ev.repeat) return;
  if (ev.code === 'KeyC') return fabricar();
  const vaga = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus'].indexOf(ev.code);
  if (vaga >= 0) return escolher(NA_BARRA[vaga]);
  apertar(ev.code);
});
addEventListener('keyup', (ev) => teclas.delete(ev.code));

canvas.addEventListener('mousedown', (ev) => { if (jogando) apertar(`Mouse${ev.button}`); });
addEventListener('mouseup', (ev) => teclas.delete(`Mouse${ev.button}`));
canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
addEventListener('mousemove', (ev) => {
  const preso = document.pointerLockElement === canvas;
  if (jogando && (preso || ev.buttons)) olhar(ev.movementX * 0.0024, ev.movementY * 0.0024);
});
addEventListener('wheel', (ev) => {
  if (jogando && ev.deltaY) escolher(NA_BARRA[(NA_BARRA.indexOf(estado()[ESCOLHIDO]) + Math.sign(ev.deltaY) + NA_BARRA.length) % NA_BARRA.length]);
}, { passive: true });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) pausar(); });
addEventListener('blur', pausar);
addEventListener('pagehide', () => { if (jogando) salvar(); });

// ── Início ─────────────────────────────────────────────────────────────────────────────────

try {
  cena = new Cena(canvas);
  blood = (await WebAssembly.instantiateStreaming(fetch('jogo.wasm'))).instance.exports;
  blood.__wasm_call_ctors?.();
  st = reservar(blood.jogo_tamanho(), 8);
  mundo = reservar(CELULAS, 1);
  malha = reservar(MAIOR_MALHA, 4);
  const texturas = reservar(blood.jogo_tamanho_das_texturas(), 1);
  blood.jogo_pintar(texturas.p, texturas.n);
  cena.usarTexturas(memoria(Uint8Array, texturas), LADO_TEXTURA);
  criarBarra(memoria(Uint8Array, texturas));
  const salvo = lerSalvo();
  criarMundo(salvo);
  $('jogar').textContent = salvo ? 'Continuar' : 'Jogar';
  $('novo').hidden = !salvo;
  $('jogar').disabled = false;
  requestAnimationFrame((t) => { antes = salvoEm = t; quadro(t); });
} catch (erro) {
  $('texto').textContent = `O jogo não carregou: ${erro.message}`;
  $('jogar').hidden = true;
}
