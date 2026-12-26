// Quem está apertando o quê. O teclado do notebook, cada dedo na tela, o mouse e os modos de estudo são fontes diferentes:
// a tecla só sobe quando a última fonte solta.

const EDITAVEL = 'input:not([type=range],[type=radio],[type=checkbox]), textarea, select, [contenteditable=true]';
const CONTROLE = 'a, button, summary, input, select';

const NUMERICO = { NumpadEnter: 'Enter', NumpadDecimal: 'Period', NumpadComma: 'Comma', NumpadSubtract: 'Minus', NumpadDivide: 'Slash' };

/** Qual tecla do desenho corresponde ao evento. A letra digitada manda, então Dvorak e AZERTY também acertam. */
export function teclaDoEvento({ code = '', key = '' }) {
  if (/^[a-z]$/i.test(key)) return `Key${key.toUpperCase()}`;
  if (/^Numpad\d$/.test(code)) return code.replace('Numpad', 'Digit');
  return NUMERICO[code] ?? code;
}

export class Entrada {
  constructor({ aoDescer, aoSubir }) {
    this.aoDescer = aoDescer;
    this.aoSubir = aoSubir;
    this.presas = new Map(); // id -> fontes que a seguram
    this.fisicas = new Map(); // code -> id, para soltar a mesma que desceu
  }

  descer(id, fonte, info = {}) {
    const fontes = this.presas.get(id);
    if (fontes) { fontes.add(fonte); return false; }
    this.presas.set(id, new Set([fonte]));
    this.aoDescer(id, { fonte, ...info });
    return true;
  }

  subir(id, fonte) {
    const fontes = this.presas.get(id);
    if (!fontes?.delete(fonte) || fontes.size) return;
    this.presas.delete(id);
    this.aoSubir(id);
  }

  soltarTudo(qual = () => true) {
    for (const [id, fontes] of [...this.presas]) for (const f of [...fontes]) if (qual(f)) this.subir(id, f);
    this.fisicas.clear();
  }

  /** Liga o teclado físico. `conhece(id)` diz se a tecla está no desenho; `aoRepetir(id)` recebe o auto-repeat. */
  ligarTeclado(janela, { conhece, aoRepetir, aoVer }) {
    janela.addEventListener('keydown', e => {
      if (e.target.closest?.(EDITAVEL)) return;
      const id = teclaDoEvento(e);
      const atalho = e.ctrlKey || e.metaKey || (e.altKey && !e.getModifierState?.('AltGraph'));
      const ativaControle = (id === 'Enter' || id === 'Space') && e.target.closest?.(CONTROLE);
      if (ativaControle) return; // Enter e espaço continuam apertando o botão que está com o foco
      if (!atalho && (id === 'Space' || id === 'Backspace' || /^['"/]$/.test(e.key))) e.preventDefault();
      if (e.repeat) { aoRepetir?.(id); return; }
      aoVer?.(e);
      if (!conhece(id)) return;
      this.fisicas.set(e.code, id);
      this.descer(id, 'fisico', { atalho, caractere: e.key });
      if (id === 'CapsLock') janela.setTimeout(() => this.subir(id, 'fisico'), 130); // no Mac o keyup só vem ao desligar
    });
    janela.addEventListener('keyup', e => {
      const id = this.fisicas.get(e.code);
      this.fisicas.delete(e.code);
      if (id) this.subir(id, 'fisico');
      if (e.key === 'Meta') this.soltarTudo(f => f === 'fisico'); // com Cmd preso o Mac engole os outros keyup
    });
    janela.addEventListener('blur', () => this.soltarTudo());
    janela.document.addEventListener('visibilitychange', () => { if (janela.document.hidden) this.soltarTudo(); });
  }

  /** Liga mouse, caneta e quantos dedos vierem sobre os elementos com data-tecla. */
  ligarPonteiros(area) {
    const alvo = e => e.target.closest?.('[data-tecla]')?.dataset.tecla;
    const ativos = new Map();
    let ultimo = 0;
    area.addEventListener('pointerdown', e => {
      const id = alvo(e);
      if (!id || e.button > 0) return;
      e.preventDefault(); // não rouba o foco nem seleciona texto
      ultimo = e.timeStamp;
      e.target.setPointerCapture?.(e.pointerId);
      ativos.set(e.pointerId, id);
      this.descer(id, `dedo${e.pointerId}`);
    });
    const solta = e => {
      const id = ativos.get(e.pointerId);
      ativos.delete(e.pointerId);
      if (id) this.subir(id, `dedo${e.pointerId}`);
    };
    for (const tipo of ['pointerup', 'pointercancel', 'lostpointercapture']) area.addEventListener(tipo, solta);
    area.addEventListener('contextmenu', e => { if (alvo(e)) e.preventDefault(); });
    // leitor de tela e Enter no botão chegam como clique sem ponteiro
    area.addEventListener('click', e => {
      const id = alvo(e);
      if (id && e.timeStamp - ultimo > 700) this.toque(id);
    });
  }

  /** Aperta e solta sozinha. */
  toque(id, ms = 140, fonte = 'auto', info) {
    this.descer(id, fonte, info);
    setTimeout(() => this.subir(id, fonte), ms);
  }
}
