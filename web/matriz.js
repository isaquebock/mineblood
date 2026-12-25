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
