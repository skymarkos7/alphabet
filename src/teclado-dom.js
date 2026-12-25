// O teclado em HTML. Duas funções: é o aparelho completo em CSS 3D quando não há WebGL (e enquanto o 3D carrega)
// e é a camada de botões de verdade, invisível, encaixada em cima da cena: toque, foco e leitor de tela passam por aqui.
import { TECLA, FILEIRA, naFace } from './aparelho.js';
import { matrizCss, comoMatrix3d } from './camera.js';
import { corDaTecla, escurecer, tintaSobre } from './cores.js';
import { LETRAS } from './letras.js';

const S = 64; // px por u no plano, antes da câmera
const CAMADAS = 6;
const px = v => `${+(v * S).toFixed(2)}px`;

export function el(nome, atributos = {}, ...filhos) {
  const e = document.createElement(nome);
  for (const [k, v] of Object.entries(atributos)) {
    if (k === 'estilo') {
      for (const [p, valor] of Object.entries(v)) {
        if (p.startsWith('--')) e.style.setProperty(p, valor); // variáveis só entram por aqui
        else e.style[p] = valor;
      }
    } else if (k.startsWith('ao')) e.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...filhos);
  return e;
}

function caixa(classe, x, y, w, h, z, estilo) {
  return el('i', { class: classe, estilo: { left: px(x), top: px(y), width: px(w), height: px(h), transform: `translateZ(${px(z)})`, ...estilo } });
}

/** Parede em pé sobre o plano das teclas, do ponto p ao ponto q, entre as alturas z0 e z1. */
function parede(p, q, z0, z1, background, estilo) {
  const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
  const transform = `translate3d(${px(p[0])}, ${px(p[1])}, ${px(z1)}) rotateZ(${Math.atan2(dy, dx).toFixed(4)}rad) rotateX(-90deg)`;
  return el('i', { class: 'parede', estilo: { width: px(Math.hypot(dx, dy) + 0.01), height: px(z1 - z0), background, transform, ...estilo } });
}

export class TecladoDom {
  constructor(mundo, { cores, volumes, aoVolume }) {
    Object.assign(this, { mundo, cores, volumes, aoVolume });
    this.visivel = true;
  }

  montar(d, m) {
    Object.assign(this, { d, m });
    this.tampas = new Map();
    this.plano = el('div', { class: 'plano', role: 'group', 'aria-label': 'Teclado. Use as setas para passear pelas teclas.' });
    this.face = el('div', { class: 'face', estilo: { width: px(m.largura), height: px(m.fundo) } });
    if (this.visivel) this.construirVolume();
    for (const t of d.teclas) this.plano.append(this.alvo(t));
    for (const b of m.botoes) this.face.append(this.volume(b));
    this.plano.querySelector('.alvo[data-tecla^=Key]').tabIndex = 0;
    this.plano.addEventListener('keydown', e => this.passear(e));
    this.mundo.replaceChildren(this.plano, this.face);
  }

  alvo(t) {
    const letra = t.letra && LETRAS[t.letra];
    const nome = letra ? `${t.letra}, ${letra.leitura}` : t.rotulo ?? (t.tipo === 'mod' ? t.nome : `tecla ${t.nome}`);
    const f = FILEIRA[t.fileira];
    return el('button', {
      type: 'button', class: 'alvo', 'data-tecla': t.id, 'aria-label': nome, tabindex: -1,
      estilo: { left: px(t.x), top: px(t.y), width: px(t.w), height: px(t.h), transform: `translateZ(${px(f.topo)})` },
    });
  }

  volume({ id, x }) {
    const { m } = this;
    const [cx, cy, r] = [m.largura / 2 + x, m.fundo / 2 - m.botaoB, 0.62];
    const entrada = el('input', {
      type: 'range', min: 0, max: 100, value: Math.round(this.volumes[id] * 100), 'data-volume': id,
      'aria-label': id === 'voz' ? 'Volume da voz' : 'Volume do clique', title: id === 'voz' ? 'Volume da voz' : 'Volume do clique',
      aoInput: e => this.aoVolume(id, e.target.value / 100),
    });
    return el('span', { class: 'giro', estilo: { left: px(cx - r), top: px(cy - r), width: px(r * 2), height: px(r * 2) } }, entrada);
  }

  passear(e) {
    const passo = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (!passo || !e.target.dataset.tecla) return;
    e.preventDefault();
    const de = this.d.teclas.find(t => t.id === e.target.dataset.tecla);
    const cx = de.x + de.w / 2, cy = de.y + 0.5;
    let melhor, menor = Infinity;
    for (const t of this.d.teclas) {
      const dx = t.x + t.w / 2 - cx, dy = t.y + 0.5 - cy;
      const frente = dx * passo[0] + dy * passo[1];
      const lado = Math.abs(passo[0] ? dy : dx);
      if (frente < 0.4 || (passo[0] && lado > 0.4)) continue;
      const custo = frente + lado * 2;
      if (custo < menor) { menor = custo; melhor = t; }
    }
    if (!melhor) return;
    e.target.tabIndex = -1;
    const b = this.plano.querySelector(`[data-tecla="${melhor.id}"]`);
    b.tabIndex = 0;
    b.focus();
  }

  /** Encaixa os planos na câmera. */
  posicionar(pv, w, h) {
    const { d, m } = this;
    const c = Math.cos(m.inclina), s = Math.sin(m.inclina);
    this.plano.style.transform = comoMatrix3d(matrizCss(pv, { w, h, s: S, origem: [-d.largura / 2, 0, -d.altura / 2], base: [[1, 0, 0], [0, 0, 1], [0, 1, 0]] }));
    this.face.style.transform = comoMatrix3d(matrizCss(pv, { w, h, s: S, origem: naFace(m, -m.largura / 2, m.fundo / 2), base: [[1, 0, 0], [0, -s, c], [0, c, s]] }));
  }

  /** Liga ou desliga o desenho em CSS (o WebGL assume quando está pronto). */
  mostrar(visivel) {
    if (visivel === this.visivel) return;
    this.visivel = visivel;
    this.mundo.classList.toggle('so-alvos', !visivel);
    if (this.d) this.montar(this.d, this.m);
  }

  construirVolume() {
    const { d, m, cores } = this;
    const zs = v => v + d.altura / 2; // z do mundo -> y do plano
    const xs = -m.lado;
    this.plano.append(caixa('sombra', xs + 0.3, zs(m.tras) + 0.7, m.largura - 0.1, m.frente - m.tras - 0.6, m.chao));
    this.plano.append(...this.corpo(xs, zs));
    const poco = 0.05;
    this.plano.append(caixa('poco', -poco, zs(m.divisa) + 0.04, d.largura + poco * 2, d.altura / 2 - m.divisa + poco - 0.04, m.borda + 0.005));
    for (const t of d.teclas) this.plano.append(this.tampa(t));

    // face inclinada: visor, nome e botões
    this.face.append(el('i', { class: 'chapa' }));
    const { tela, moldura } = m;
    const tx = m.largura / 2 + m.telaX - tela.w / 2, ty = m.fundo / 2 - tela.h / 2;
    this.face.append(el('i', { class: 'moldura', estilo: { left: px(tx - moldura), top: px(ty - moldura), width: px(tela.w + moldura * 2), height: px(tela.h + moldura * 2) } }));
    this.visor = el('canvas', { width: m.colunas * 9, height: m.linhas * 9, class: 'visor', estilo: { left: px(tx), top: px(ty), width: px(tela.w), height: px(tela.h) } });
    this.face.append(this.visor);
    for (const b of m.botoes) {
      const grau = (this.volumes[b.id] - 0.5) * 270;
      this.face.append(
        el('i', { class: 'botao', 'data-giro': b.id, estilo: { left: px(m.largura / 2 + b.x - 0.42), top: px(m.fundo / 2 - m.botaoB - 0.42), width: px(0.84), height: px(0.84), '--giro': `${grau}deg` } }),
        el('i', { class: 'gravado', estilo: { left: px(m.largura / 2 + b.x - 0.7), top: px(m.fundo / 2 - m.botaoB + 0.52), width: px(1.4) } }, b.id),
      );
    }
    if (m.botoes.length) this.face.append(el('i', { class: 'gravado marca', estilo: { left: px(m.largura / 2 + m.painelX - 1.4), top: px(m.fundo / 2 + 0.68), width: px(2.8) } }, 'alphabet'));
    this.mostrados = null;
  }

  /** Tampo, paredes e a cunha do visor. Os cantos da frente são três faces cada, que já passam por redondos. */
  corpo(xs, zs) {
    const { m, cores } = this;
    const cor = k => escurecer(cores.corpo, k);
    const [x0, x1, y0, y1, r] = [xs, xs + m.largura, zs(m.tras), zs(m.frente), 0.46];
    const quina = (cx, de) => [0, 1, 2, 3].map(k => [cx + Math.cos(de - k * Math.PI / 6) * r, y1 - r + Math.sin(de - k * Math.PI / 6) * r]);
    const contorno = [[x0, y0], ...quina(x0 + r, Math.PI), ...quina(x1 - r, Math.PI / 2), [x1, y0]];
    const lados = contorno.slice(1).map((q, i) => {
      const p = contorno[i];
      const paraDireita = (p[1] - q[1]) / Math.hypot(q[0] - p[0], q[1] - p[1]); // a luz vem da esquerda
      return parede(p, q, m.chao, m.borda, cor(0.68 - 0.17 * paraDireita));
    });
    const [e, f, divisa] = [x0 + 0.12, x1 - 0.12, zs(m.divisa)];
    const corte = (m.topoTras - m.degrau) / (m.topoTras - m.borda) * 100;
    const cunha = { clipPath: `polygon(0 0, 100% ${corte.toFixed(1)}%, 100% 100%, 0 100%)` };
    return [
      ...lados,
      caixa('chassi', x0, y0, m.largura, y1 - y0, m.borda, { background: cor(0.97) }),
      parede([e, y0], [e, divisa], m.borda, m.topoTras, cor(0.85), cunha),
      parede([f, y0], [f, divisa], m.borda, m.topoTras, cor(0.5), cunha),
      parede([e, divisa], [f, divisa], m.borda, m.degrau, cor(0.7)),
    ];
  }

  tampa(t) {
    const { cores } = this;
    const cor = corDaTecla(t, cores, LETRAS);
    const alto = FILEIRA[t.fileira].topo - TECLA.base;
    const e = el('div', { class: `tampa ${t.tipo}${t.forma === 'iso' ? ' iso' : ''}`, 'aria-hidden': true, estilo: { left: px(t.x), top: px(t.y), width: px(t.w), height: px(t.h), color: tintaSobre(cor, cores), '--z': px(TECLA.base), '--curso': px(TECLA.curso) } });
    for (let k = 0; k < CAMADAS; k++) {
      const f = k / (CAMADAS - 1);
      const r = 0.03 + 0.1 * f ** 1.3;
      const topo = k === CAMADAS - 1;
      const camada = el(topo ? 'b' : 'i', { estilo: { inset: `${px(r - f * 0.05)} ${px(r)} ${px(r + f * 0.05)}`, transform: `translateZ(${px(alto * f)})`, backgroundColor: topo ? cor : escurecer(cor, 0.5 + f * 0.3), borderRadius: px(0.07 + f * 0.05) } });
      if (topo && t.tipo !== 'regua') {
        if (t.cima) camada.append(el('small', {}, t.cima));
        camada.append(t.tipo === 'borracha' && t.w < 2 ? '←' : t.nome);
        if (t.letra) camada.append(el('em', {}, LETRAS[t.letra].leitura));
      }
      e.append(camada);
    }
    this.tampas.set(t.id, e);
    return e;
  }

  apertar(id, sim) { this.tampas.get(id)?.classList.toggle('apertada', sim); }

  levantar(alturas) {
    for (const [id, e] of this.tampas) e.style.setProperty('--alta', px(alturas[id] ?? 0));
  }

  girar(id, valor) {
    this.volumes[id] = valor;
    this.face.querySelector(`[data-giro=${id}]`)?.style.setProperty('--giro', `${(valor - 0.5) * 270}deg`);
    const entrada = this.face.querySelector(`[data-volume=${id}]`);
    if (entrada) entrada.value = Math.round(valor * 100);
  }

  /** Vira os pontinhos no canvas; devolve quantos mudaram. */
  pontos(quadro, calmo) {
    if (!this.visor) return 0;
    const antes = this.mostrados?.length === quadro.pontos.length ? this.mostrados : new Uint8Array(quadro.pontos.length);
    const depois = quadro.pontos.slice();
    this.mostrados = depois;
    const g = this.visor.getContext('2d');
    const inicio = performance.now();
    const pintar = agora => {
      if (this.mostrados !== depois) return;
      const t = calmo ? 9 : (agora - inicio) / 1000;
      g.fillStyle = '#0d1412';
      g.fillRect(0, 0, this.visor.width, this.visor.height);
      for (let i = 0; i < depois.length; i++) {
        const x = i % quadro.colunas, y = (i - x) / quadro.colunas;
        const k = antes[i] === depois[i] ? 1 : Math.min(1, Math.max(0, (t - x / quadro.colunas * 0.14) / 0.1));
        g.fillStyle = (k < 0.5 ? antes[i] : depois[i]) ? this.cores.ponto : '#1f2a26';
        g.beginPath();
        g.ellipse(x * 9 + 4.5, y * 9 + 4.5, 3.9 * Math.max(0.08, Math.abs(Math.cos(k * Math.PI))), 3.9, Math.PI / 4, 0, 7);
        g.fill();
      }
      if (t < 0.26) requestAnimationFrame(pintar);
    };
    pintar(inicio);
    return depois.reduce((n, p, i) => n + (p !== antes[i]), 0);
  }
}
