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
    this.plano.append(caixa('sombra', xs - 0.1, zs(m.tras) + 0.3, m.largura + 0.5, m.frente - m.tras + 0.2, m.chao));
    for (let k = 0; k <= 14; k++) {
      const y = m.chao + (m.borda - m.chao) * k / 14;
      this.plano.append(caixa('chassi', xs, zs(m.tras), m.largura, m.frente - m.tras, y, { background: escurecer(cores.corpo, 0.55 + k * 0.03) }));
    }
    const poco = 0.05;
    this.plano.append(caixa('poco', -poco, zs(m.divisa) + 0.04, d.largura + poco * 2, d.altura / 2 - m.divisa + poco - 0.04, m.borda + 0.005));
    const degraus = 14;
    for (let k = 1; k <= degraus; k++) {
      const y = m.borda + (m.topoTras - m.borda) * k / degraus;
      const z = y <= m.degrau ? m.divisa : m.divisa - (y - m.degrau) / Math.tan(m.inclina);
      this.plano.append(caixa('degrau', xs + 0.12, zs(m.tras), m.largura - 0.24, Math.max(0.05, z - m.tras), y, { background: escurecer(cores.corpo, 0.62 + 0.3 * k / degraus) }));
    }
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
