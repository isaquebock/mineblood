// Matrizes 4 x 4 em ordem de coluna, como o WebGL espera.

export function perspectiva(campo, proporcao, perto, longe) {
  const f = 1 / Math.tan(campo / 2), d = 1 / (perto - longe);
  return [f / proporcao, 0, 0, 0, 0, f, 0, 0, 0, 0, (longe + perto) * d, -1, 0, 0, 2 * longe * perto * d, 0];
}

/** Os eixos da câmera: direita, cima e para trás. */
export function eixos(giro, inclinacao) {
  const sg = Math.sin(giro), cg = Math.cos(giro), si = Math.sin(inclinacao), ci = Math.cos(inclinacao);
  return { direita: [cg, 0, -sg], cima: [sg * si, ci, cg * si], tras: [sg * ci, -si, cg * ci] };
}

export function visao([x, y, z], { direita: d, cima: c, tras: t }) {
  const p = (v) => -(v[0] * x + v[1] * y + v[2] * z);
  return [d[0], c[0], t[0], 0, d[1], c[1], t[1], 0, d[2], c[2], t[2], 0, p(d), p(c), p(t), 1];
}

export function vezes(a, b) {
  const r = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) for (let k = 0; k < 4; k++) r[c * 4 + l] += a[k * 4 + l] * b[c * 4 + k];
  return r;
}
