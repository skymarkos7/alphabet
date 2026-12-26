// Medidas do aparelho (em u). A cena 3D e a versão em CSS usam os mesmos números, por isso uma encaixa sobre a outra.
import { FORMATOS } from './visor.js';

export const TECLA = { base: 0.24, curso: 0.23, folga: 0.05 };
// altura do topo e inclinação de cada fileira: a mão encontra um vale na fileira do meio
export const FILEIRA = [
  { topo: 0.94, inclina: 0.17 },
  { topo: 0.85, inclina: 0.1 },
  { topo: 0.78, inclina: 0 },
  { topo: 0.8, inclina: -0.09 },
  { topo: 0.8, inclina: -0.1 },
];

export function medir(disposicao) {
  const { nome, largura, altura } = disposicao;
  const abc = nome === 'abc';
  const cheio = nome === 'abnt2' || nome === 'us';
  const formato = abc ? 'alta' : 'larga';
  const { colunas, linhas } = FORMATOS[formato];
  const lado = abc ? 0.3 : 0.45;
  const l = largura + lado * 2;
  // área dos pontinhos
  const passo = (cheio ? 12.1 : abc ? 6 : 9.7) / colunas;
  const tela = { w: colunas * passo, h: linhas * passo };
  const moldura = abc ? 0.14 : 0.2;
  const caixa = { fundo: tela.h + moldura * 2 + (abc ? 0.26 : 0.42), inclina: abc ? 0.28 : 0.42 };
  const frente = altura / 2 + (abc ? 0.32 : 0.45); // z da borda da frente
  const divisa = -altura / 2 - (abc ? 0.12 : 0.16); // z onde começa a caixa do visor
  const profundidade = caixa.fundo * Math.cos(caixa.inclina);
  const tras = divisa - profundidade;
  const degrau = 0.42; // altura da caixa do visor na divisa
  const telaX = cheio ? -l / 2 + 0.36 + moldura + tela.w / 2 : 0;
  const painelX = (telaX + tela.w / 2 + moldura + l / 2 - 0.12) / 2;
  return {
    formato, colunas, linhas, passo, tela, moldura, lado, largura: l, frente, divisa, tras, degrau,
    inclina: caixa.inclina, fundo: caixa.fundo, borda: 0.3, chao: -0.62,
    topoTras: degrau + caixa.fundo * Math.sin(caixa.inclina),
    // painel à direita do visor: nome do aparelho e dois botões de volume
    botoes: cheio ? [{ id: 'voz', x: painelX - 0.68 }, { id: 'clique', x: painelX + 0.68 }] : [],
    botaoB: 0.42, painelX, cheio, telaX,
  };
}

/** Ponto na face inclinada do visor: (a, b) = distância do centro da caixa, b para cima (para trás). Devolve [x, y, z]. */
export function naFace(m, a, b, acima = 0) {
  const s = Math.sin(m.inclina), c = Math.cos(m.inclina);
  const d = m.fundo / 2 + b;
  return [a, m.degrau + d * s + acima * c, m.divisa - d * c + acima * s];
}

/** Cantos do aparelho, para enquadrar a câmera. */
export function cantos(m) {
  const x = m.largura / 2;
  return [
    [-x, m.chao, m.frente], [x, m.chao, m.frente], [-x, m.borda + 0.4, m.frente], [x, m.borda + 0.4, m.frente],
    [-x, m.topoTras, m.tras], [x, m.topoTras, m.tras], [-x, m.chao, m.tras], [x, m.chao, m.tras],
  ];
}

/** Centro de uma tecla no plano: [x, z]. */
export function centro(disposicao, t) {
  return [t.x + t.w / 2 - disposicao.largura / 2, t.y + t.h / 2 - disposicao.altura / 2];
}
