// Desenha com WebGL 2 as malhas que a Blood gera. Nenhuma textura: as cores saem do shader.
import { eixos, perspectiva, vezes, visao } from './matriz.js';

const CAMPO = 1.25;
const NUMEROS = 8; // por vértice, como POR_VERTICE em jogo/malha.blood

export const CORES = ['#000000', '#3fae9a', '#b5482f', '#4b3a5e', '#ffb638', '#ead9bd', '#ff6f7d', '#8a2436', '#fff0a8'];
const paleta = new Float32Array(CORES.flatMap((c) => [1, 3, 5].map((i) => (parseInt(c.slice(i, i + 2), 16) / 255) ** 2.2)));

const LUZ_DO_DIA = `
vec3 ceuEm(vec3 d, float sol) {
  float dia = smoothstep(-0.15, 0.3, sol);
  float poente = exp(-abs(sol) * 6.0);
  vec3 alto = mix(vec3(0.012, 0.012, 0.05), vec3(0.16, 0.30, 0.42), dia);
  vec3 baixo = mix(vec3(0.05, 0.025, 0.09), vec3(0.95, 0.66, 0.48), dia) + poente * vec3(0.45, 0.10, 0.02);
  return mix(baixo, alto, smoothstep(-0.1, 0.7, d.y));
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
  canto = dados.z / 3.0; ceu = dados.w; quente = lampada;
  gl_Position = camera * vec4(pos, 1.0);
}`;

const BLOCO_FS = `#version 300 es
precision highp float;
in vec3 lugar; in float canto; in float ceu; in float quente;
flat in int face; flat in int tipo;
uniform vec3 paleta[9]; uniform vec3 olho; uniform float sol; uniform float tempo;
out vec4 cor;
${LUZ_DO_DIA}
void main() {
  int eixo = face / 2;
  vec2 q = eixo == 0 ? lugar.zy : eixo == 1 ? lugar.xz : lugar.xy;
  vec2 f = fract(q);
  vec3 base = paleta[tipo];
  // O musgo é mais fechado embaixo, onde encosta na argila.
  if (tipo == 1 && eixo != 1) base *= 0.55 + 0.45 * f.y;
  // Pedra lapidada: cada face tem quatro facetas em volta de um centro.
  vec2 c = f - 0.5;
  float faceta = abs(c.x) > abs(c.y) ? (c.x > 0.0 ? 1.06 : 0.94) : (c.y > 0.0 ? 1.12 : 0.9);
  float borda = max(abs(c.x), abs(c.y));
  float tom = borda < 0.3 ? 1.0 : faceta;
  if (tipo == 7) tom *= step(0.06, abs(fract(q.y * 2.0) - 0.5) ) * 0.25 + 0.8;
  base *= tom * (1.0 - 0.18 * smoothstep(0.46, 0.5, borda));

  float dia = smoothstep(-0.15, 0.3, sol);
  float lado = face == 2 ? 1.0 : face == 3 ? 0.5 : eixo == 0 ? 0.8 : 0.68;
  vec3 ar = mix(vec3(0.10, 0.10, 0.22), vec3(1.05, 0.95, 0.85), dia);
  vec3 luz = ar * ceu * lado + vec3(1.25, 0.72, 0.30) * quente * quente * 1.6;
  luz *= 0.45 + 0.55 * canto;
  vec3 final = base * luz;
  if (tipo == 4) final += base * (0.45 + 0.15 * sin(tempo * 2.0 + lugar.x + lugar.z));
  if (tipo == 8) final = base * 1.1;

  vec3 d = lugar - olho;
  float nevoa = smoothstep(45.0, 105.0, length(d));
  final = mix(final, ceuEm(normalize(d), sol), nevoa);
  cor = vec4(pow(final, vec3(1.0 / 2.2)), 1.0);
}`;

const CEU_VS = `#version 300 es
out vec2 tela;
void main() {
  tela = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(tela, 1.0, 1.0);
}`;
