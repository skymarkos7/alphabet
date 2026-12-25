// Ouve cada gravação antes de usar: onde a voz começa, onde acaba e quão alta está.
// Os arquivos em song/ não são alterados; o corte e o volume são aplicados só na hora de tocar.

const QUADRO = 0.01; // 10 ms
const ALVO = 0.12; // volume médio desejado da parte falada (≈ −18 dB)
export const CORTE_GRAVE = 90; // A, B e C têm um tranco grave antes da voz; abaixo disto não há fala

/** @returns {{inicio:number, fim:number, ganho:number}} tempos em segundos */
export function analisar(original, taxa) {
  const amostras = semGrave(original, taxa);
  const db = energia(amostras, taxa);
  const pico = Math.max(...db);
  const vivos = db.filter(v => v > -90).sort((a, b) => a - b);
  const piso = vivos[Math.floor(vivos.length * 0.08)] ?? -90;
  const alto = Math.max(pico - 26, piso + 8);
  const baixo = Math.max(pico - 34, piso + 7);

  // trechos audíveis; pausas curtas (o "k-s" do X, o "tch" do H) continuam sendo a mesma palavra
  const trechos = [];
  for (let i = 0; i < db.length; i++) {
    if (db[i] <= alto) continue;
    const ultimo = trechos.at(-1);
    const estalo = ultimo && ultimo.b - ultimo.a < 3 && i - ultimo.b > 3; // clique solto, não é fala
    if (ultimo && i - ultimo.b <= 12 && !estalo) ultimo.b = i;
    else trechos.push({ a: i, b: i });
  }
  if (!trechos.length) return { inicio: 0, fim: amostras.length / taxa, ganho: 1 };
  const peso = t => db.slice(t.a, t.b + 1).reduce((s, v) => s + 10 ** (v / 10), 0);
  const fala = trechos.reduce((m, t) => (peso(t) > peso(m) ? t : m));

  let { a, b } = fala;
  // consoante fraca antes da vogal, sem voltar até o clique do mouse que ficou no começo de algumas gravações
  while (a > 0 && fala.a - a < 16 && Math.max(db[a - 1], db[a - 2] ?? -120) > baixo) a--;
  while (b < db.length - 1 && Math.max(...db.slice(b + 1, b + 11)) > baixo) b++;

  const inicio = Math.max(0, a * QUADRO - 0.008);
  const fim = Math.min(amostras.length / taxa, (b + 1) * QUADRO + 0.05);
  let soma = 0, n = 0, maior = 0;
  const i1 = Math.round(fala.b * QUADRO * taxa);
  for (let i = Math.round(fala.a * QUADRO * taxa); i < i1; i++) {
    soma += amostras[i] ** 2; n++;
    maior = Math.max(maior, Math.abs(amostras[i]));
  }
  const media = Math.sqrt(soma / Math.max(1, n));
  const ganho = Math.min(ALVO / (media || ALVO), 0.98 / (maior || 1), 4);
  return { inicio, fim, ganho };
}

function semGrave(x, taxa) {
  const k = Math.exp((-2 * Math.PI * CORTE_GRAVE) / taxa);
  let y = x;
  for (let volta = 0; volta < 2; volta++) {
    const saida = new Float32Array(y.length);
    let ant = 0, fil = 0;
    for (let i = 0; i < y.length; i++) {
      fil = k * (fil + y[i] - ant);
      ant = y[i];
      saida[i] = fil;
    }
    y = saida;
  }
  return y;
}

function energia(amostras, taxa) {
  const n = Math.round(QUADRO * taxa);
  const db = [];
  for (let i = 0; i + n <= amostras.length; i += n) {
    let s = 0;
    for (let j = i; j < i + n; j++) s += amostras[j] ** 2;
    db.push(10 * Math.log10(s / n + 1e-12));
  }
  return db;
}
