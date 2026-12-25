// O clique do interruptor, calculado: um estalo seco da lâmina e o corpo da tecla batendo na placa.

function semeado(semente) {
  let s = semente * 2654435761 >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 * 2 - 1; };
}

// [frequência, volume, duração em ms] de cada parte que ressoa
const CORPO = [[205, 0.8, 15], [430, 0.42, 9], [1180, 0.2, 5], [2650, 0.16, 2.6]];
const RETORNO = [[640, 0.2, 5], [1720, 0.17, 3], [3500, 0.1, 1.8]];

/** Amostras de um clique. `sobe` = tecla voltando; `grave` = tecla larga (espaço, Enter). */
export function amostrasDoClique(taxa, semente, { sobe = false, grave = false } = {}) {
  const ruido = semeado(semente + 1);
  const varia = 1 + ruido() * 0.06;
  const tom = varia * (grave ? 0.72 : 1);
  const saida = new Float32Array(Math.round(taxa * (grave ? 0.09 : 0.06)));
  const batida = sobe ? 0 : 0.005; // a lâmina estala antes de a tecla chegar ao fundo
  let suave = 0;
  for (let i = 0; i < saida.length; i++) {
    const t = i / taxa;
    let v = ruido() * Math.exp(-t / 0.0007) * (sobe ? 0.14 : 0.24);
    const b = t - batida;
    if (b >= 0) {
      suave += (ruido() - suave) * 0.32;
      v += suave * Math.exp(-b / 0.004) * (sobe ? 0.12 : 0.5);
      for (const [f, a, ms] of sobe ? RETORNO : CORPO) v += Math.sin(2 * Math.PI * f * tom * b) * a * Math.exp(-b / (ms / 1000));
    }
    saida[i] = v * 0.62 * Math.min(1, (saida.length - i) / 90);
  }
  return saida;
}

/** Os pontinhos do visor virando: uma chuva curta de tiques. */
export function amostrasDosPontinhos(taxa) {
  const ruido = semeado(77);
  const saida = new Float32Array(Math.round(taxa * 0.24));
  for (let n = 0; n < 90; n++) {
    const onde = Math.floor((0.5 + ruido() / 2) * (saida.length - 400));
    const forca = (0.4 + Math.abs(ruido()) * 0.6) * (1 - onde / saida.length);
    const f = 3200 + ruido() * 1300;
    for (let i = 0; i < 300; i++) saida[onde + i] += Math.sin(2 * Math.PI * f * i / taxa) * Math.exp(-i / taxa / 0.0008) * forca * 0.16;
  }
  return saida;
}
