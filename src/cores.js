// As cores moram no estilo.css; aqui só se lê e se faz conta com elas.
const NOMES = ['mesa', 'tinta', 'giz', 'corpo', 'mod', 'madeira', 'borracha-a', 'borracha-b', 'ponto',
  'f-ei', 'f-ii', 'f-eh', 'f-ai', 'f-ou', 'f-iu', 'f-ar'];

export function lerCores() {
  const estilo = getComputedStyle(document.documentElement);
  return Object.fromEntries(NOMES.map(n => [n, estilo.getPropertyValue(`--${n}`).trim()]));
}

const partes = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

/** Cor da legenda que se lê melhor sobre o plástico. */
export function tintaSobre(hex, cores) {
  const [r, g, b] = partes(hex).map(v => (v / 255) ** 2.2);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.32 ? cores.tinta : cores.giz;
}

export const escurecer = (hex, k) => `rgb(${partes(hex).map(v => Math.round(v * k)).join(' ')})`;

/** Cor da tampa de uma tecla. */
export function corDaTecla(t, cores, letras) {
  if (t.letra) return cores[`f-${letras[t.letra].familia}`];
  return t.tipo === 'regua' ? cores.madeira : t.tipo === 'borracha' ? cores['borracha-a'] : cores.mod;
}
