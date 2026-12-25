// Desenho das teclas: posição, tamanho, fileira e o que vem impresso. Medida em "u" (1 u = uma tecla de letra).
// `id` é o KeyboardEvent.code, então a tecla da tela e a do notebook são a mesma coisa.

const L = letra => ({ id: `Key${letra}`, nome: letra, letra });
const S = (id, nome, cima) => ({ id, nome, cima });
const M = (id, nome, w, rotulo) => ({ id, nome, w, tipo: 'mod', rotulo });

const digitos = cima => [...'1234567890'].map((d, i) => S(`Digit${d}`, d, cima[i]));
const letras = texto => [...texto].map(L);
const pe = [
  M('ControlLeft', 'Ctrl', 1.25), M('MetaLeft', 'Win', 1.25, 'Super'), M('AltLeft', 'Alt', 1.25),
  { id: 'Space', nome: '', w: 6.25, tipo: 'regua', rotulo: 'Espaço' },
];
const borracha = w => ({ id: 'Backspace', nome: 'apagar', w, tipo: 'borracha', rotulo: 'Apagar' });

const FILEIRAS = {
  abnt2: [
    [S('Backquote', "'", '"'), ...digitos('!@#$%¨&*()'), S('Minus', '-', '_'), S('Equal', '=', '+'), borracha(2)],
    [M('Tab', 'Tab', 1.5), ...letras('QWERTYUIOP'), S('BracketLeft', '´', '`'), S('BracketRight', '[', '{'),
      { id: 'Enter', nome: 'Enter', w: 1.5, tipo: 'mod', forma: 'iso' }],
    [M('CapsLock', 'Caps', 1.75), ...letras('ASDFGHJKL'), S('Semicolon', 'Ç'), S('Quote', '~', '^'), S('Backslash', ']', '}')],
    [M('ShiftLeft', 'Shift', 1.25), S('IntlBackslash', '\\', '|'), ...letras('ZXCVBNM'), S('Comma', ',', '<'), S('Period', '.', '>'),
      S('Slash', ';', ':'), S('IntlRo', '/', '?'), M('ShiftRight', 'Shift', 1.75)],
    [...pe, M('AltRight', 'Alt Gr', 1.25), M('MetaRight', 'Win', 1.25, 'Super'), M('ContextMenu', 'Menu', 1.25), M('ControlRight', 'Ctrl', 1.25)],
  ],
  us: [
    [S('Backquote', '`', '~'), ...digitos('!@#$%^&*()'), S('Minus', '-', '_'), S('Equal', '=', '+'), borracha(2)],
    [M('Tab', 'Tab', 1.5), ...letras('QWERTYUIOP'), S('BracketLeft', '[', '{'), S('BracketRight', ']', '}'), { ...S('Backslash', '\\', '|'), w: 1.5 }],
    [M('CapsLock', 'Caps', 1.75), ...letras('ASDFGHJKL'), S('Semicolon', ';', ':'), S('Quote', "'", '"'), M('Enter', 'Enter', 2.25)],
    [M('ShiftLeft', 'Shift', 2.25), ...letras('ZXCVBNM'), S('Comma', ',', '<'), S('Period', '.', '>'), S('Slash', '/', '?'), M('ShiftRight', 'Shift', 2.75)],
    [...pe, M('AltRight', 'Alt', 1.25), M('MetaRight', 'Win', 1.25, 'Super'), M('ContextMenu', 'Menu', 1.25), M('ControlRight', 'Ctrl', 1.25)],
  ],
  // Tela baixa e larga (celular deitado): só o bloco de letras.
  letras: [
    letras('QWERTYUIOP'),
    [{ recuo: 0.25 }, ...letras('ASDFGHJKL')],
    [{ recuo: 0.75 }, ...letras('ZXCVBNM'), borracha(2.25)],
  ],
  // Celular em pé: de A a Z, seis por fileira, tecla do tamanho do dedo.
  abc: [
    letras('ABCDEF'), letras('GHIJKL'), letras('MNOPQR'), letras('STUVWX'),
    [...letras('YZ'), { id: 'Space', nome: '', w: 2, tipo: 'regua', rotulo: 'Espaço' }, { id: 'Enter', nome: 'Enter', tipo: 'mod', w: 1 }, borracha(1)],
  ],
};

// Fileira de perfil: 0 é a dos números (mais alta e inclinada para quem digita), 4 é a do espaço.
const PERFIL = { abnt2: [0, 1, 2, 3, 4], us: [0, 1, 2, 3, 4], letras: [1, 2, 3], abc: [2, 2, 2, 2, 2] };

/** Monta uma disposição: { nome, largura, altura, teclas:[{id,nome,cima,letra,tipo,x,y,w,h,fileira}] }, x e y no canto de cima. */
export function montar(nome) {
  const teclas = [];
  let largura = 0;
  FILEIRAS[nome].forEach((fileira, y) => {
    let x = 0;
    for (const t of fileira) {
      if (t.recuo) { x += t.recuo; continue; }
      const w = t.w ?? 1;
      teclas.push({ tipo: t.letra ? 'letra' : 'simbolo', ...t, x, y, w, h: t.forma === 'iso' ? 2 : 1, fileira: PERFIL[nome][y] });
      x += w;
    }
    largura = Math.max(largura, x);
  });
  return { nome, largura, altura: FILEIRAS[nome].length, teclas };
}

/** Qual disposição cabe nesta tela. `fisico` é 'abnt2' ou 'us'. */
export function escolher(largura, altura, fisico) {
  if (largura < 600 || (largura < 900 && altura > largura * 1.15)) return 'abc'; // em pé, teclas grandes para o dedo
  if (altura < 540 || largura < 760) return 'letras';
  return fisico;
}

/** Lê o mapa do teclado do sistema (quando o navegador deixa) e diz se é ABNT2 ou US. */
export async function detectar(nav = globalThis.navigator) {
  try {
    const mapa = await nav.keyboard.getLayoutMap();
    if (mapa.get('Semicolon') === 'ç' || mapa.has('IntlRo')) return 'abnt2';
    if (mapa.get('Semicolon') === ';') return 'us';
  } catch { /* sem suporte: decide pelo idioma */ }
  return /^pt/i.test(nav?.language ?? '') ? 'abnt2' : 'us';
}

/** O que uma tecla apertada revela sobre o teclado físico: 'abnt2', 'us' ou null. */
export function pista({ code, key }) {
  if (code === 'IntlRo' || (code === 'Semicolon' && /^ç$/i.test(key))) return 'abnt2';
  if (code === 'Semicolon' && /^[;:]$/.test(key)) return 'us';
  if (code === 'BracketLeft' && /^[[{]$/.test(key)) return 'us';
  return null;
}
