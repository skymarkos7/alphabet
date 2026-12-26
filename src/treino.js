// Memória do ditado: o que você erra volta mais, junto com as letras que costuma confundir.
import { ALFABETO, FAMILIAS } from './letras.js';

const ENGANOSAS = 'AEIGJHRWYKQ'; // nomes que enganam quem fala português
const MAX_RODADAS = 20;

export function novoHistorico() {
  return { letras: {}, rodadas: [] };
}

/** Dificuldade de 0 (fácil) a 1 (errou sempre). Sem dados, começa maior para as enganosas. */
export function dificuldade(historico, letra) {
  return historico.letras[letra]?.d ?? (ENGANOSAS.includes(letra) ? 0.45 : 0.25);
}

export function registrar(historico, alvo, resposta) {
  const certo = alvo === resposta;
  const mexer = (letra, ruim) => {
    const f = historico.letras[letra] ?? { d: dificuldade(historico, letra), certas: 0, erradas: 0 };
    f.d = f.d * 0.65 + (ruim ? 0.35 : 0);
    f[ruim ? 'erradas' : 'certas']++;
    historico.letras[letra] = f;
  };
  mexer(alvo, !certo);
  if (!certo && ALFABETO.includes(resposta)) mexer(resposta, true); // trocou G por J: as duas precisam voltar
  return certo;
}

/** Sorteia a próxima letra. `recentes` não se repetem. */
export function sortear(historico, recentes = [], aleatorio = Math.random) {
  const doFim = historico.letras;
  const pesos = [...ALFABETO].map(letra => {
    if (recentes.includes(letra)) return 0;
    const d = dificuldade(historico, letra);
    const rima = FAMILIAS.find(f => f.letras.includes(letra)).letras;
    const vizinha = [...rima].some(l => l !== letra && (doFim[l]?.d ?? 0) > 0.5) ? 0.35 : 0;
    return 0.2 + d * d * 5 + vizinha;
  });
  let r = aleatorio() * pesos.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pesos.length; i++) {
    r -= pesos[i];
    if (r < 0 && pesos[i]) return ALFABETO[i];
  }
  return ALFABETO[pesos.findLastIndex(p => p > 0)];
}

/** Letras em que já houve erro e que ainda não firmaram, da pior para a melhor. */
export function dificeis(historico, quantas = 5) {
  return Object.entries(historico.letras)
    .filter(([, f]) => f.erradas && f.d > 0.2)
    .sort(([a, x], [b, y]) => y.d - x.d || a.localeCompare(b))
    .slice(0, quantas)
    .map(([letra]) => letra);
}

export function fecharRodada(historico, certas) {
  historico.rodadas = [...historico.rodadas, certas].slice(-MAX_RODADAS);
}
