// Junta as peças: teclado físico e toque -> tecla que afunda -> som -> modo de estudo -> visor.
import { cantos, medir } from './aparelho.js';
import { enquadrar } from './camera.js';
import { lerCores } from './cores.js';
import { detectar, escolher, montar, pista } from './disposicao.js';
import { Entrada } from './entrada.js';
import { FAMILIAS, LETRAS } from './letras.js';
import { MODOS } from './modos.js';
import { Som } from './som.js';
import { TecladoDom, el } from './teclado-dom.js';
import { novoHistorico } from './treino.js';
import { compor } from './visor.js';

const $ = s => document.querySelector(s);
const mesa = $('.mesa'), palco = $('.palco');
const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.add('com-js');

// ---------- o que fica guardado no aparelho ----------
const CHAVE = 'alphabet';
const guardado = (() => { try { return JSON.parse(localStorage.getItem(CHAVE)) ?? {}; } catch { return {}; } })();
guardado.historico ??= novoHistorico();
const guardar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(guardado)); } catch { /* navegação privada: vale só agora */ } };

// ---------- peças ----------
const cores = lerCores();
const volumes = { voz: guardado.voz ?? 0.9, clique: guardado.clique ?? 0.5 };
const som = new Som(volumes);
const dom = new TecladoDom($('.mundo'), { cores, volumes: { ...volumes }, aoVolume: mudarVolume });
let cena = null, d, m, porId, fisico = guardado.fisico ?? (/^pt/i.test(navigator.language) ? 'abnt2' : 'us');
let estadoVisor = {}, modo, usou = false;

function mudarVolume(id, valor) {
  guardado[id] = valor;
  guardar();
  som.volume(id, valor);
  dom.girar(id, valor);
  cena?.girar(id, valor);
  for (const e of document.querySelectorAll(`.ajustes [data-volume=${id}]`)) e.value = Math.round(valor * 100);
}

// ---------- entrada ----------
const entrada = new Entrada({
  aoDescer(id, info) {
    if (info.fonte !== 'demo') usou = true;
    const t = porId.get(id);
    dom.apertar(id, true);
    cena?.apertar(id, true);
    som.clique(t.w >= 2 ? 'grave' : 'desce');
    if (!info.atalho && info.fonte !== 'demo') modo?.tecla({ id, letra: t.letra ?? '' });
  },
  aoSubir(id) {
    dom.apertar(id, false);
    cena?.apertar(id, false);
    som.clique('sobe');
  },
});
for (const tipo of ['keydown', 'pointerdown', 'pointerup', 'touchend', 'click']) addEventListener(tipo, () => som.acordar(), { capture: true, passive: true });
entrada.ligarTeclado(window, {
  conhece: id => porId.has(id),
  aoRepetir: id => { if (id === 'Backspace') modo?.tecla({ id, letra: '' }); },
  aoVer: e => { const p = !guardado.fisico && pista(e); if (p && p !== fisico) trocarFisico(p); },
});
entrada.ligarPonteiros($('.mundo'));

// ---------- aparelho na tela ----------
function encaixar() {
  const nome = escolher(innerWidth, innerHeight, fisico);
  if (nome !== d?.nome) {
    entrada.soltarTudo();
    d = montar(nome);
    m = medir(d);
    porId = new Map(d.teclas.map(t => [t.id, t]));
    dom.montar(d, m);
    cena?.montar(d, m);
    for (const v of ['voz', 'clique']) cena?.girar(v, dom.volumes[v]);
    document.documentElement.dataset.teclado = nome;
    mostrar(estadoVisor);
  }
  cena?.tamanho(mesa.clientWidth, mesa.clientHeight);
  enquadrarAgora();
}

function trocarFisico(qual) {
  fisico = qual;
  for (const r of document.querySelectorAll('[name=fisico]')) r.checked = r.value === qual;
  encaixar();
}

const POSE = { abnt2: [0.87, -0.12], us: [0.87, -0.12], letras: [1.11, 0], abc: [1.19, 0] };
const olho = { elevacao: 0.52, giro: -0.62 };
let mouse = [0, 0], quadro = 0, antes = 0;
if (calmo) [olho.elevacao, olho.giro] = POSE.us;

function enquadrarAgora() {
  const w = mesa.clientWidth, h = mesa.clientHeight;
  const r = palco.getBoundingClientRect(), base = mesa.getBoundingClientRect();
  const folga = w < 600 ? 2 : 20;
  const camera = enquadrar({
    w, h, pontos: cantos(m), ...olho, alvo: [0, 0, (m.frente + m.tras) / 2],
    area: { x: r.left - base.left + folga, y: r.top - base.top + folga * 0.4, w: r.width - folga * 2, h: r.height - folga * 2 },
  });
  dom.posicionar(camera.pv, w, h);
  cena?.olhar(camera);
}

/** A câmera chega de um ângulo baixo e acompanha o mouse de leve; parada, não gasta nada. */
function moverCamera(t = performance.now()) {
  quadro = 0;
  const dt = antes ? Math.min(0.05, (t - antes) / 1000) : 1 / 60;
  const [e, g] = POSE[d.nome];
  const alvo = [e - mouse[1] * 0.045, g + mouse[0] * 0.075];
  const k = calmo ? 1 : 1 - Math.exp(-dt * 4.2);
  olho.elevacao += (alvo[0] - olho.elevacao) * k;
  olho.giro += (alvo[1] - olho.giro) * k;
  enquadrarAgora();
  if (Math.abs(alvo[0] - olho.elevacao) + Math.abs(alvo[1] - olho.giro) > 0.0008) { antes = t; pedirCamera(); } else antes = 0;
}
const pedirCamera = () => { quadro ||= requestAnimationFrame(moverCamera); };

if (!calmo && matchMedia('(hover: hover) and (pointer: fine)').matches) {
  addEventListener('pointermove', e => {
    if (e.buttons) return; // não balança embaixo do dedo
    mouse = [e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1];
    pedirCamera();
  }, { passive: true });
}

function mostrar(estado) {
  estadoVisor = estado;
  if (!m) return;
  const q = compor(m.formato, estado);
  som.pontinhos(cena ? cena.pontos(q) : dom.pontos(q, calmo));
}

// ---------- modos ----------
let turno = 0;
const recado = $('.recado'), controles = $('.controles');
const ap = {
  som,
  historico: guardado.historico,
  guardar,
  largo: () => m.formato === 'larga',
  visor: mostrar,
  recado: (...partes) => recado.replaceChildren(...partes),
  levantar: alturas => { dom.levantar(alturas); cena?.levantar(alturas); },
  cancelar: () => { turno++; },
  /** Espera que morre junto com o modo: se a pessoa trocar, o resto da sequência não acontece. */
  espera: ms => new Promise(ok => { const meu = turno; setTimeout(() => { if (meu === turno) ok(); }, ms); }),
  demonstrar(letra) {
    som.letra(letra);
    entrada.toque(`Key${letra}`, 420, 'demo');
  },
  controles: lista => controles.replaceChildren(...lista.map(({ texto, resto = '', acao }) => el('button', {
    type: 'button', class: 'botao-texto', 'aria-label': texto + resto, aoClick: acao,
  }, texto, el('span', { class: 'resto' }, resto)))),
  familias() {
    controles.replaceChildren(el('p', { class: 'rotulo' }, 'Mesma cor, mesma rima:'), ...FAMILIAS.map(f => el('button', {
      type: 'button', class: `familia ${f.id}`, translate: 'no', 'aria-label': `Ouvir ${[...f.letras].join(', ')}, que rimam em ${f.leitura}`,
      aoClick: () => tocarFamilia(f),
    }, f.leitura)));
  },
};

async function tocarFamilia(f) {
  ap.cancelar();
  ap.recado(el('b', { translate: 'no' }, [...f.letras].join(' ')), f.letras.length > 1 ? ` rimam em ${f.leitura}. Por isso se confundem de ouvido.` : ` é a única que soa ${f.leitura}.`);
  for (const l of f.letras) {
    const { ipa, leitura } = LETRAS[l];
    mostrar({ grande: l, cima: ipa, leitura, baixo: f.letras });
    ap.demonstrar(l);
    await ap.espera(720);
  }
}

function entrarEm(nome) {
  ap.cancelar();
  ap.levantar({});
  som.calar();
  for (const b of document.querySelectorAll('[data-modo]')) b.setAttribute('aria-pressed', b.dataset.modo === nome);
  document.documentElement.dataset.modo = nome;
  recado.setAttribute('aria-live', nome === 'livre' ? 'off' : 'polite'); // no modo livre quem fala é a gravação
  modo = MODOS[nome](ap);
  modo.entrar();
}
for (const b of document.querySelectorAll('[data-modo]')) b.addEventListener('click', () => entrarEm(b.dataset.modo));
// depois de um clique de mouse o foco sai do botão, senão o espaço apertaria o botão de novo em vez da barra
document.addEventListener('click', e => { if (e.detail) e.target.closest?.('button, summary')?.blur(); });

// ---------- ajustes ----------
const ajustes = $('.ajustes');
for (const r of document.querySelectorAll('[name=fisico]')) {
  r.checked = r.value === fisico;
  r.addEventListener('change', () => { guardado.fisico = r.value; guardar(); trocarFisico(r.value); });
}
for (const e of ajustes.querySelectorAll('[data-volume]')) {
  e.value = Math.round(volumes[e.dataset.volume] * 100);
  e.addEventListener('input', () => mudarVolume(e.dataset.volume, e.value / 100));
  e.addEventListener('change', () => (e.dataset.volume === 'voz' ? som.letra('A') : som.clique('desce')));
}
document.addEventListener('pointerdown', e => { if (!ajustes.contains(e.target)) ajustes.open = false; });
ajustes.addEventListener('keydown', e => { if (e.key === 'Escape') { ajustes.open = false; ajustes.querySelector('summary').focus(); } });

// ---------- partida ----------
encaixar();
entrarEm('livre');
pedirCamera();
addEventListener('resize', encaixar);
new ResizeObserver(() => { cena?.tamanho(mesa.clientWidth, mesa.clientHeight); enquadrarAgora(); }).observe(palco);
if (!guardado.fisico) detectar().then(qual => { if (qual !== fisico) trocarFisico(qual); });

// O 3D vem depois, por cima do teclado em CSS que já está funcionando. Se não vier, nada se perde.
addEventListener('load', () => {
  // 3D feito pelo processador se arrasta: nesse caso o CSS é melhor
  const gl = globalThis.WebGL2RenderingContext && document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!gl) { setTimeout(ola, 500); return; }
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  const s = el('script', { src: 'js/cena.js' });
  s.onload = async () => {
    try {
      await Promise.race([document.fonts.load('700 40px Placa', 'Aç'), new Promise(ok => { setTimeout(ok, 3000); })]);
      const nova = new globalThis.CenaDoAlfabeto.Cena($('.cena'), { cores, calmo, aoPerder: semCena });
      nova.montar(d, m);
      nova.tamanho(mesa.clientWidth, mesa.clientHeight);
      cena = nova;
      for (const v of ['voz', 'clique']) cena.girar(v, dom.volumes[v]);
      for (const id of entrada.presas.keys()) cena.apertar(id, true);
      dom.mostrar(false);
      document.documentElement.dataset.cena = 'webgl';
      mostrar(estadoVisor);
      enquadrarAgora();
      pedirCamera();
      setTimeout(ola, 450);
    } catch (erro) {
      console.warn('Sem 3D, seguindo com o teclado em CSS:', erro.message);
      semCena();
    }
  };
  document.body.append(s);
});

/** Na chegada, uma ola calada passa pelas teclas: dá para ver que elas se mexem antes de tocar em qualquer uma. */
function ola() {
  if (calmo || usou) return;
  const mexer = (id, sim) => {
    if (entrada.presas.has(id)) return; // quem manda é o dedo
    dom.apertar(id, sim);
    cena?.apertar(id, sim);
  };
  for (const t of d.teclas) {
    const quando = (t.x + t.w / 2) / d.largura * 620 + (d.altura - t.y) * 55;
    setTimeout(mexer, quando, t.id, true);
    setTimeout(mexer, quando + 130, t.id, false);
  }
}

function semCena() {
  cena = null;
  delete document.documentElement.dataset.cena;
  dom.mostrar(true);
  mostrar(estadoVisor);
  enquadrarAgora();
}
