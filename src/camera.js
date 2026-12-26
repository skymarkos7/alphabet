// Câmera própria, em números puros. A mesma matriz vai para o WebGL e para o matrix3d do CSS.
// Matrizes 4x4 em ordem de coluna, como no WebGL e no CSS.

export function multiplicar(a, b) {
  const r = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) for (let k = 0; k < 4; k++) r[c * 4 + l] += a[k * 4 + l] * b[c * 4 + k];
  return r;
}

export function projetar(m, [x, y, z]) {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w];
}

function olhar(alvo, elevacao, giro, distancia) {
  const ce = Math.cos(elevacao), se = Math.sin(elevacao), cg = Math.cos(giro), sg = Math.sin(giro);
  const f = [sg * ce, se, cg * ce]; // do alvo para a câmera
  const olho = alvo.map((v, i) => v + f[i] * distancia);
  const d = [cg, 0, -sg]; // direita
  const c = [-sg * se, ce, -cg * se]; // cima
  const p = v => -(v[0] * olho[0] + v[1] * olho[1] + v[2] * olho[2]);
  return { olho, vista: [d[0], c[0], f[0], 0, d[1], c[1], f[1], 0, d[2], c[2], f[2], 0, p(d), p(c), p(f), 1] };
}

/**
 * Enquadra os pontos dentro de `area` (px) numa tela de `w`×`h` px.
 * @returns {{vista:number[], projecao:number[], pv:number[], olho:number[], escala:number}} escala = px por u no centro
 */
export function enquadrar({ w, h, area, pontos, elevacao, giro = 0, abertura = 0.46, alvo = [0, 0, 0] }) {
  const f = 1 / Math.tan(abertura / 2);
  const lente = (perto, longe, ox = 0, oy = 0) => [
    (f * h) / w, 0, 0, 0, 0, f, 0, 0,
    -ox, -oy, (longe + perto) / (perto - longe), -1, 0, 0, (2 * longe * perto) / (perto - longe), 0,
  ];
  const limites = dist => {
    const { vista } = olhar(alvo, elevacao, giro, dist);
    const pv = multiplicar(lente(0.1, 1000), vista);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of pontos) {
      const [x, y] = projetar(pv, p);
      const px = (x * 0.5 + 0.5) * w, py = (0.5 - y * 0.5) * h;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    return { x0, x1, y0, y1 };
  };
  let a = 8, b = 400;
  for (let i = 0; i < 40; i++) {
    const m = (a + b) / 2;
    const l = limites(m);
    if (l.x1 - l.x0 > area.w || l.y1 - l.y0 > area.h) a = m; else b = m;
  }
  const l = limites(b);
  const ox = ((area.x + area.w / 2 - (l.x0 + l.x1) / 2) / w) * 2;
  const oy = (-(area.y + area.h / 2 - (l.y0 + l.y1) / 2) / h) * 2;
  const { vista, olho } = olhar(alvo, elevacao, giro, b);
  const projecao = lente(b * 0.4, b * 2.2, ox, oy);
  return { vista, projecao, olho, pv: multiplicar(projecao, vista), escala: (f * h) / 2 / b, distancia: b };
}

/** matrix3d que leva um plano em px (origem no canto, `s` px por u, z para cima) até a tela, vista pela câmera. */
export function matrizCss(pv, { w, h, s, origem, base }) {
  // elemento -> mundo; `base` = três eixos do plano no mundo (x do elemento, y do elemento, normal)
  const [ex, ey, ez] = base;
  const k = 1 / s;
  const mundo = [ex[0] * k, ex[1] * k, ex[2] * k, 0, ey[0] * k, ey[1] * k, ey[2] * k, 0, ez[0] * k, ez[1] * k, ez[2] * k, 0, ...origem, 1];
  const tela = [w / 2, 0, 0, 0, 0, -h / 2, 0, 0, 0, 0, -1000, 0, w / 2, h / 2, 0, 1];
  return multiplicar(tela, multiplicar(pv, mundo));
}

export const comoMatrix3d = m => `matrix3d(${m.map(v => +v.toFixed(9)).join(',')})`;
