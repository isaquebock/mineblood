// Desenha com WebGL 2 as malhas que a Blood gera. Nenhuma textura: as cores saem do shader.
import { eixos, perspectiva, vezes, visao } from './matriz.js';

const CAMPO = 1.25;
const NUMEROS = 8; // por vértice, como POR_VERTICE em jogo/malha.blood

export const CORES = ['#000000', '#3fae9a', '#b5482f', '#4b3a5e', '#ffb638', '#ead9bd', '#ff6f7d', '#8a2436', '#fff0a8'];
const paleta = new Float32Array(CORES.flatMap((c) => [1, 3, 5].map((i) => (parseInt(c.slice(i, i + 2), 16) / 255) ** 2.2)));
