// Desenha com WebGL 2 as malhas e as texturas que a Blood gera.
import { eixos, perspectiva, vezes, visao } from './matriz.js';

const CAMPO = 1.25;
const NUMEROS = 8; // por vértice, como POR_VERTICE em jogo/malha.blood
const LADO = 256, PEDACO = 16, MAR = 20, AGUA = 10;
const NEVOA = [70, 135];

const LUZ_DO_DIA = `
vec3 ceuEm(vec3 d, float sol) {
  float dia = smoothstep(-0.15, 0.3, sol);
  float poente = exp(-abs(sol) * 6.0);
  vec3 alto = mix(vec3(0.012, 0.012, 0.05), vec3(0.16, 0.30, 0.42), dia);
  vec3 baixo = mix(vec3(0.05, 0.025, 0.09), vec3(0.95, 0.66, 0.48), dia) + poente * vec3(0.45, 0.10, 0.02);
  return mix(baixo, alto, smoothstep(-0.1, 0.7, d.y));
}`;

const LUZ_DO_BLOCO = `
uniform mediump sampler2DArray texturas;
vec3 pele(int tipo, int face, vec2 uv) {
  int parte = face == 2 ? 1 : face == 3 ? 2 : 0;
  return pow(texture(texturas, vec3(uv, float(tipo * 3 + parte))).rgb, vec3(2.2));
}
vec3 iluminar(vec3 base, int tipo, int face, float ceu, float quente, float sol) {
  float dia = smoothstep(-0.15, 0.3, sol);
  float lado = face == 2 ? 1.0 : face == 3 ? 0.5 : face < 2 ? 0.8 : 0.68;
  vec3 ar = mix(vec3(0.12, 0.13, 0.27), vec3(1.25, 1.15, 1.05), dia);
  vec3 luz = ar * ceu * lado + vec3(1.25, 0.72, 0.30) * quente * quente * 1.1;
  vec3 c = base * luz;
  if (tipo == 4) c += base * smoothstep(0.25, 0.6, base.r) * 0.6;
  if (tipo == 8) c = max(c, base * smoothstep(0.3, 0.7, base.r) * 1.15);
  return c;
}`;

const BLOCO_VS = `#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec4 dados; // face, tipo, canto, céu
layout(location=2) in float lampada;
uniform mat4 camera;
out vec3 lugar; out float canto; out float ceu; out float quente;
flat out int face; flat out int tipo;
void main() {
  lugar = pos; face = int(dados.x); tipo = int(dados.y);
  if (tipo == ${AGUA} && face == 2) lugar.y -= 0.12;
  canto = dados.z / 3.0; ceu = dados.w; quente = lampada;
  gl_Position = camera * vec4(lugar, 1.0);
}`;

const BLOCO_FS = `#version 300 es
precision highp float;
in vec3 lugar; in float canto; in float ceu; in float quente;
flat in int face; flat in int tipo;
uniform vec3 olho; uniform float sol; uniform float tempo; uniform float submerso;
out vec4 cor;
${LUZ_DO_BLOCO}
${LUZ_DO_DIA}
void main() {
  int eixo = face / 2;
  vec2 uv = eixo == 0 ? lugar.zy : eixo == 1 ? lugar.xz : lugar.xy;
  vec3 d = lugar - olho;
  float longe = length(d);
  float alfa = 1.0;
  vec3 base;
  if (tipo == ${AGUA}) {
    // Duas camadas que deslizam em direções diferentes.
    vec2 q = uv * 0.35;
    base = (pele(tipo, 2, q + tempo * vec2(0.02, 0.013)) + pele(tipo, 2, q.yx * 1.7 - tempo * vec2(0.017, 0.024))) * 0.5;
    alfa = mix(0.93, 0.68, abs(d.y) / longe);
  } else {
    base = pele(tipo, face, uv);
  }
  vec3 final = iluminar(base, tipo, face, ceu, quente, sol) * (0.45 + 0.55 * canto);
  vec3 fundo = ceuEm(normalize(d), sol);
  float nevoa = smoothstep(${NEVOA[0]}.0, ${NEVOA[1]}.0, longe);
  if (submerso > 0.5) {
    fundo = vec3(0.02, 0.14, 0.20) * (0.15 + 0.85 * smoothstep(-0.15, 0.3, sol));
    nevoa = 1.0 - exp(-longe * 0.09);
  }
  final = mix(final, fundo, nevoa);
  cor = vec4(pow(final, vec3(1.0 / 2.2)), mix(alfa, 1.0, nevoa));
}`;

const CEU_VS = `#version 300 es
out vec2 tela;
void main() {
  tela = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(tela, 1.0, 1.0);
}`;

const CEU_FS = `#version 300 es
precision highp float;
in vec2 tela;
uniform vec3 direita, cima, tras; uniform vec2 abertura; uniform float sol, hora, submerso;
out vec4 cor;
${LUZ_DO_DIA}
void main() {
  vec3 d = normalize(direita * tela.x * abertura.x + cima * tela.y * abertura.y - tras);
  vec3 c = ceuEm(d, sol);
  float a = hora * 6.28318;
  vec3 astro = normalize(vec3(cos(a), sin(a), 0.35));
  float s = dot(d, astro);
  c += vec3(1.0, 0.75, 0.5) * (smoothstep(0.9975, 0.998, s) + 0.35 * pow(max(s, 0.0), 60.0));
  // À noite sobe um planeta com anel.
  vec3 l = -astro; l.z = 0.3; l = normalize(l);
  vec3 u = normalize(cross(l, vec3(0.3, 1.0, 0.2))), v = cross(l, u);
  vec2 p = vec2(dot(d, u), dot(d, v)) / 0.09;
  if (dot(d, l) > 0.0) {
    float r = length(p), anel = length(p * vec2(1.0, 3.2));
    if (r < 1.0) c = mix(c, vec3(0.45, 0.62, 0.70) * (0.6 + 0.4 * p.x), 0.9);
    else if (anel > 1.45 && anel < 2.1) c = mix(c, vec3(0.75, 0.55, 0.45), 0.7);
  }
  // Estrelas: um ponto redondo no meio de algumas células do céu.
  vec3 g = floor(d * 60.0);
  float e = fract(sin(dot(g, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float ponto = 1.0 - smoothstep(0.05, 0.13, length(fract(d * 60.0) - 0.5));
  c += ponto * step(0.93, e) * (1.0 - smoothstep(-0.2, 0.1, sol)) * smoothstep(0.0, 0.25, d.y);
  if (submerso > 0.5) c = vec3(0.02, 0.14, 0.20) * (0.15 + 0.85 * smoothstep(-0.15, 0.3, sol));
  cor = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
}`;

const LINHA_VS = `#version 300 es
layout(location=0) in vec3 pos;
uniform mat4 camera; uniform vec3 celula;
out vec3 lugar;
void main() { lugar = pos; gl_Position = camera * vec4(celula + 0.5 + (pos - 0.5) * 1.004, 1.0); }`;

// Progresso negativo desenha a aresta; de 0 a 1, rachaduras que crescem do centro da face.
const LINHA_FS = `#version 300 es
precision highp float;
in vec3 lugar;
uniform float progresso;
out vec4 cor;
vec2 sorte(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
void main() {
  if (progresso < 0.0) { cor = vec4(0.08, 0.03, 0.06, 0.85); return; }
  vec3 b = abs(lugar - 0.5);
  vec2 uv = b.x > 0.499 ? lugar.zy : b.y > 0.499 ? lugar.xz : lugar.xy;
  vec2 p = uv * 4.0, i = floor(p), f = p - i;
  float a = 9.0, s = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(x, y);
    float d = length(o + sorte(i + o) - f);
    if (d < a) { s = a; a = d; } else if (d < s) s = d;
  }
  float alcance = progresso * 1.1 - length(uv - 0.5);
  float fenda = (1.0 - smoothstep(0.03, 0.05 + progresso * 0.09, s - a)) * smoothstep(0.0, 0.12, alcance);
  cor = vec4(0.05, 0.02, 0.05, fenda * 0.85);
}`;

// Cubos soltos: os estilhaços e o bloco na mão.
const SOLTO_VS = `#version 300 es
layout(location=0) in vec3 pos;
uniform mat4 camera; uniform vec3 centro; uniform float tamanho; uniform vec2 recorte; uniform mat3 giro;
out vec2 uv; flat out int face;
void main() {
  face = (gl_VertexID - 24) / 6; // as faces vêm depois das 24 pontas de aresta
  uv = recorte + (face < 2 ? pos.zy : face < 4 ? pos.xz : pos.xy) * (recorte.x < 0.0 ? 1.0 : 0.2);
  gl_Position = camera * vec4(centro + giro * (pos - 0.5) * tamanho, 1.0);
}`;

const SOLTO_FS = `#version 300 es
precision highp float;
in vec2 uv; flat in int face;
uniform int tipo; uniform float ceu, quente, sol;
out vec4 cor;
${LUZ_DO_BLOCO}
void main() { cor = vec4(pow(iluminar(pele(tipo, face, uv), tipo, face, ceu, quente, sol), vec3(1.0 / 2.2)), 1.0); }`;

/** Gira em torno do eixo y e depois do x. */
function girar(y, x) {
  const sy = Math.sin(y), cy = Math.cos(y), sx = Math.sin(x), cx = Math.cos(x);
  return [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy];
}

/** Se um pedaço pode aparecer: antes da névoa fechar e não inteiro atrás da câmera. */
function aVista([x, z], olho, tras, inclinacao) {
  const dx = x - olho[0], dz = z - olho[2];
  if (Math.hypot(dx, dz) > NEVOA[1] + PEDACO) return false;
  return Math.abs(inclinacao) > 0.6 || dx * tras[0] + dz * tras[2] < PEDACO;
}

export class Cena {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true });
    if (!gl) throw new Error('este navegador não tem WebGL 2');
    this.blocos = this.programa(BLOCO_VS, BLOCO_FS, ['camera', 'olho', 'sol', 'tempo', 'submerso']);
    this.ceu = this.programa(CEU_VS, CEU_FS, ['direita', 'cima', 'tras', 'abertura', 'sol', 'hora', 'submerso']);
    this.linha = this.programa(LINHA_VS, LINHA_FS, ['camera', 'celula', 'progresso']);
    this.solto = this.programa(SOLTO_VS, SOLTO_FS, ['camera', 'centro', 'tamanho', 'recorte', 'giro', 'tipo', 'ceu', 'quente', 'sol']);
    this.vazio = gl.createVertexArray();
    this.malhas = new Map();
    this.indices = gl.createBuffer();
    this.quadrados = 0;
    this.criarCubo();
    this.criarMar();
    gl.enable(gl.CULL_FACE);
  }

  programa(vs, fs, nomes) {
    const { gl } = this;
    const p = gl.createProgram();
    for (const [tipo, fonte] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(tipo);
      gl.shaderSource(s, fonte);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return { p, ...Object.fromEntries(nomes.map((n) => [n, gl.getUniformLocation(p, n)])) };
  }

  /** As 12 arestas e as 6 faces de um cubo, com as faces na mesma ordem da malha. */
  criarCubo() {
    const { gl } = this;
    const c = (i) => [i & 1, i >> 1 & 1, i >> 2 & 1];
    const arestas = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
    // Duas diagonais por face: +x, -x, +y, -y, +z, -z.
    const faces = [1, 3, 7, 1, 7, 5, 0, 4, 6, 0, 6, 2, 2, 6, 7, 2, 7, 3, 0, 1, 5, 0, 5, 4, 4, 5, 7, 4, 7, 6, 0, 2, 3, 0, 3, 1];
    this.cubo = gl.createVertexArray();
    gl.bindVertexArray(this.cubo);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...arestas, ...faces].flatMap(c)), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  /** O mar em volta do mundo, até sumir na névoa. */
  criarMar() {
    const a = -NEVOA[1] - 8, b = LADO - a, y = MAR + 1, dados = [];
    for (const [x0, z0, x1, z1] of [[a, a, b, 0], [a, LADO, b, b], [a, 0, 0, LADO], [LADO, 0, b, LADO]]) {
      for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x1, z0]]) dados.push(x, y, z, 2, AGUA, 3, 1, 0);
    }
    this.trocarMalha('mar', new Float32Array(dados), 16, [LADO / 2, LADO / 2], true);
  }

  /** Recebe as texturas da Blood: três camadas de `lado` x `lado` por tipo de bloco. */
  usarTexturas(bytes, lado) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, lado, lado, bytes.length / (lado * lado * 4), 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const nitidez = gl.getExtension('EXT_texture_filter_anisotropic');
    if (nitidez) gl.texParameterf(gl.TEXTURE_2D_ARRAY, nitidez.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }

  /** Garante índices para `n` quadrados; todas as malhas usam o mesmo buffer. */
  garantirIndices(n) {
    if (n <= this.quadrados) return;
    const { gl } = this;
    this.quadrados = Math.max(n, this.quadrados * 2, 4096);
    const dados = new Uint32Array(this.quadrados * 6);
    for (let i = 0; i < this.quadrados; i++) dados.set([0, 1, 2, 0, 2, 3].map((k) => i * 4 + k), i * 6);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, dados, gl.STATIC_DRAW);
  }

  /** Troca a malha de um pedaço, com centro em (x, z). `dados` é copiado para a placa de vídeo. */
  trocarMalha(chave, dados, vertices, centro, agua = false) {
    const { gl } = this;
    this.garantirIndices(vertices / 4);
    let m = this.malhas.get(chave);
    if (!m) {
      m = { vao: gl.createVertexArray(), vbo: gl.createBuffer(), centro, agua };
      this.malhas.set(chave, m);
      gl.bindVertexArray(m.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
      [[3, 0], [4, 12], [1, 28]].forEach(([tamanho, inicio], i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, tamanho, gl.FLOAT, false, NUMEROS * 4, inicio);
      });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indices);
      gl.bindVertexArray(null);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, dados, gl.DYNAMIC_DRAW);
    m.n = vertices / 4 * 6;
  }

  ajustarTamanho() {
    const { canvas, gl } = this;
    const escala = Math.min(devicePixelRatio, 2);
    const l = Math.round(canvas.clientWidth * escala), a = Math.round(canvas.clientHeight * escala);
    if (canvas.width !== l || canvas.height !== a) { canvas.width = l; canvas.height = a; }
    gl.viewport(0, 0, l, a);
    return l / Math.max(a, 1);
  }

  /**
   * `mira` é a célula mirada, ou null; `progresso` vai de 0 a 1 enquanto ela quebra.
   * `mao` é { tipo, golpe, ceu, quente }, e `estilhacos` uma lista de cubinhos.
   */
  desenhar({ olho, giro, inclinacao, hora, tempo, mira, progresso, submerso, mao, estilhacos }) {
    const { gl } = this;
    const proporcao = this.ajustarTamanho();
    const e = eixos(giro, inclinacao);
    const lente = perspectiva(CAMPO, proporcao, 0.05, 260);
    const camera = vezes(lente, visao(olho, e));
    const sol = Math.sin(hora * Math.PI * 2);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.ceu.p);
    gl.uniform3fv(this.ceu.direita, e.direita);
    gl.uniform3fv(this.ceu.cima, e.cima);
    gl.uniform3fv(this.ceu.tras, e.tras);
    const t = Math.tan(CAMPO / 2);
    gl.uniform2f(this.ceu.abertura, t * proporcao, t);
    gl.uniform1f(this.ceu.sol, sol);
    gl.uniform1f(this.ceu.hora, hora);
    gl.uniform1f(this.ceu.submerso, submerso);
    gl.bindVertexArray(this.vazio);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(this.blocos.p);
    gl.uniformMatrix4fv(this.blocos.camera, false, camera);
    gl.uniform3fv(this.blocos.olho, olho);
    gl.uniform1f(this.blocos.sol, sol);
    gl.uniform1f(this.blocos.tempo, tempo);
    gl.uniform1f(this.blocos.submerso, submerso);
    const visiveis = [...this.malhas].filter(([chave, m]) => m.n && (chave === 'mar' || aVista(m.centro, olho, e.tras, inclinacao))).map(([, m]) => m);
    this.desenharMalhas(visiveis.filter((m) => !m.agua));
    if (mira) this.marcar(camera, mira, progresso);
    this.desenharEstilhacos(camera, estilhacos, sol);

    gl.useProgram(this.blocos.p);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.CULL_FACE);
    this.desenharMalhas(visiveis.filter((m) => m.agua));
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    if (mao) this.desenharMao(lente, mao, sol);
  }

  desenharMalhas(malhas) {
    const { gl } = this;
    for (const m of malhas) {
      gl.bindVertexArray(m.vao);
      gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0);
    }
  }

  desenharSolto({ tipo, centro, tamanho, recorte, giro, ceu, quente }) {
    const { gl, solto } = this;
    gl.uniform3fv(solto.centro, centro);
    gl.uniform1f(solto.tamanho, tamanho);
    gl.uniform2fv(solto.recorte, recorte);
    gl.uniformMatrix3fv(solto.giro, false, giro);
    gl.uniform1i(solto.tipo, tipo);
    gl.uniform1f(solto.ceu, ceu);
    gl.uniform1f(solto.quente, quente);
    gl.drawArrays(gl.TRIANGLES, 24, 36);
  }

  prepararSoltos(camera, sol) {
    const { gl, solto } = this;
    gl.useProgram(solto.p);
    gl.uniformMatrix4fv(solto.camera, false, camera);
    gl.uniform1f(solto.sol, sol);
    gl.bindVertexArray(this.cubo);
  }

  desenharEstilhacos(camera, estilhacos, sol) {
    this.prepararSoltos(camera, sol);
    for (const e of estilhacos) this.desenharSolto({ ...e, giro: girar(e.angulo, 0.6) });
  }

  /** O bloco escolhido, no canto da tela. `golpe` vai de 1 a 0 a cada batida. */
  desenharMao(lente, { tipo, golpe, ceu, quente }, sol) {
    const { gl } = this;
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.prepararSoltos(lente, sol);
    const arco = Math.sin(golpe * Math.PI);
    this.desenharSolto({ tipo, centro: [0.62 - arco * 0.25, -0.52 + arco * 0.12, -1.05 - arco * 0.25], tamanho: 0.4, recorte: [-1, -1], giro: girar(0.15 + arco * 0.5, 0.35 - arco * 0.5), ceu, quente });
  }

  marcar(camera, mira, progresso) {
    const { gl, linha } = this;
    gl.useProgram(linha.p);
    gl.uniformMatrix4fv(linha.camera, false, camera);
    gl.uniform3fv(linha.celula, mira);
    gl.bindVertexArray(this.cubo);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(linha.progresso, -1);
    gl.drawArrays(gl.LINES, 0, 24);
    if (progresso > 0) {
      gl.uniform1f(linha.progresso, progresso);
      gl.drawArrays(gl.TRIANGLES, 24, 36);
    }
    gl.disable(gl.BLEND);
  }
}
