// O que aparece no visor de pontinhos. Aqui só se decide quais pontos ficam virados; quem desenha é a cena (3D ou CSS).
import { letraGrande, textoMiudo } from './pontos.js';

export const FORMATOS = {
  larga: { colunas: 108, linhas: 20 },
  alta: { colunas: 64, linhas: 30 },
};

export class Quadro {
  constructor({ colunas, linhas }) {
    this.colunas = colunas;
    this.linhas = linhas;
    this.pontos = new Uint8Array(colunas * linhas);
  }

  acender(x, y) {
    if (x >= 0 && y >= 0 && x < this.colunas && y < this.linhas) this.pontos[y * this.colunas + x] = 1;
  }

  /** Mapa de bits (linhas de 0/1). Devolve a largura usada. */
  bitmap(linhas, x, y) {
    linhas.forEach((l, j) => l.forEach((p, i) => { if (p) this.acender(x + i, y + j); }));
    return linhas[0].length;
  }

  /** Texto miúdo; `fim` alinha pela direita, `limite` corta pela esquerda e mostra só o final. */
  texto(texto, x, y, { fim, limite } = {}) {
    let t = textoMiudo(texto);
    while (limite && t.largura > limite) { texto = [...texto].slice(1).join(''); t = textoMiudo(texto); }
    const x0 = fim ? x - t.largura : x;
    for (const [px, py] of t.pontos) this.acender(x0 + px, y + py);
    return t.largura;
  }

  comoTexto() {
    const saida = [];
    for (let y = 0; y < this.linhas; y++) saida.push([...this.pontos.subarray(y * this.colunas, (y + 1) * this.colunas)].map(p => (p ? '#' : '.')).join(''));
    return saida.join('\n');
  }
}

/**
 * Estado do visor:
 *  grande  letra em destaque      figura  desenho 16x16 no lugar da letra
 *  cima    primeira linha (como se fala)      leitura  leitura para brasileiro
 *  baixo   linha de baixo (palavra em formação)      canto  texto curto à direita, em cima
 *  aviso   duas linhas de texto, sem letra grande
 */
export function compor(formato, e) {
  const q = new Quadro(FORMATOS[formato]);
  return formato === 'larga' ? comporLarga(q, e) : comporAlta(q, e);
}

function destaque(q, e) {
  if (e.figura) return q.bitmap(e.figura, 2, 2);
  const g = e.grande && letraGrande(e.grande);
  return g ? q.bitmap(g, 2, 2) : 0;
}

function comporLarga(q, e) {
  if (e.aviso) {
    const [a = '', b = ''] = e.aviso;
    const meio = t => Math.round((q.colunas - textoMiudo(t).largura) / 2);
    q.texto(a, meio(a), b ? 1 : 6);
    if (b) q.texto(b, meio(b), 10);
    return q;
  }
  const x = destaque(q, e) ? 22 : 2;
  const fim = q.colunas - 2;
  let usado = 0;
  if (e.cima) usado = q.texto(e.cima, x, 1, { limite: fim - x });
  if (e.leitura) {
    const vao = Math.min(6, fim - x - usado - textoMiudo(e.leitura).largura); // no W os dois quase não cabem lado a lado
    q.texto(e.leitura, x + (usado ? usado + vao : 0), 1);
  }
  if (e.canto) q.texto(e.canto, fim, 1, { fim: true });
  if (e.baixo) q.texto(e.baixo, x, 10, { limite: fim - x });
  return q;
}

function comporAlta(q, e) {
  const fim = q.colunas - 2;
  if (e.aviso) {
    const linhas = e.aviso.flatMap(t => quebrar(t, fim - 2));
    const y0 = Math.max(1, Math.round((q.linhas - linhas.length * 9) / 2));
    linhas.slice(0, 3).forEach((t, i) => q.texto(t, Math.round((q.colunas - textoMiudo(t).largura) / 2), y0 + i * 9));
    return q;
  }
  const x = destaque(q, e) ? (e.grande === 'W' ? 19 : 20) : 2;
  if (e.cima) {
    // o /ˈdʌbəljuː/ é o único que não cabe com as barras
    const cabe = textoMiudo(e.cima).largura <= fim - x;
    q.texto(cabe ? e.cima : e.cima.replaceAll('/', ''), x, 1, { limite: fim - x + 1 });
  }
  if (e.leitura) q.texto(e.leitura, x, 10);
  if (e.canto) q.texto(e.canto, fim, 10, { fim: true });
  if (e.baixo) q.texto(e.baixo, 2, 20, { limite: fim - 2 });
  return q;
}

function quebrar(texto, limite) {
  const linhas = [''];
  for (const palavra of texto.split(' ')) {
    const junto = `${linhas.at(-1)} ${palavra}`.trim();
    if (textoMiudo(junto).largura <= limite) linhas[linhas.length - 1] = junto;
    else linhas.push(palavra);
  }
  return linhas;
}
