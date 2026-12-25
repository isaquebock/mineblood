// Matrizes 4 x 4 em ordem de coluna, como o WebGL espera.

export function perspectiva(campo, proporcao, perto, longe) {
  const f = 1 / Math.tan(campo / 2), d = 1 / (perto - longe);
  return [f / proporcao, 0, 0, 0, 0, f, 0, 0, 0, 0, (longe + perto) * d, -1, 0, 0, 2 * longe * perto * d, 0];
}
