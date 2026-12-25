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
