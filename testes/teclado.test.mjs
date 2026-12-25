import test from 'node:test';
import assert from 'node:assert/strict';
import { centro, medir, cantos } from '../src/aparelho.js';
import { enquadrar, matrizCss, projetar } from '../src/camera.js';
import { detectar, escolher, montar, pista } from '../src/disposicao.js';
import { Entrada, teclaDoEvento } from '../src/entrada.js';

const ids = nome => montar(nome).teclas.map(t => t.id);

test('ABNT2 e US: 15 u por fileira, 26 letras, sem tecla em cima de tecla', () => {
  for (const nome of ['abnt2', 'us']) {
    const d = montar(nome);
    assert.equal(d.largura, 15);
    assert.equal(d.teclas.filter(t => t.letra).length, 26);
    const casas = new Set();
    for (const t of d.teclas) {
      for (let x = t.x; x < t.x + t.w; x += 0.25) {
        for (let y = 0; y < t.h; y++) {
          if (t.forma === 'iso' && y === 1 && x < t.x + 0.25) continue; // o recorte do Enter
          const casa = `${x},${t.y + y}`;
          assert.ok(!casas.has(casa), `${nome}: ${t.id} em ${casa}`);
          casas.add(casa);
        }
      }
    }
    assert.equal(casas.size, 15 * 4 * 5);
  }
  assert.ok(ids('abnt2').includes('IntlRo') && !ids('us').includes('IntlRo'));
  assert.equal(montar('abnt2').teclas.find(t => t.id === 'Semicolon').nome, 'Ç');
});

test('descobre o teclado pelo sistema e pelo que a pessoa digita', async () => {
  const nav = (mapa, language = 'en-US') => ({ language, keyboard: { getLayoutMap: async () => new Map(mapa) } });
  assert.equal(await detectar(nav([['Semicolon', 'ç']])), 'abnt2');
  assert.equal(await detectar(nav([['Semicolon', ';']], 'pt-BR')), 'us');
  assert.equal(await detectar({ language: 'pt-BR' }), 'abnt2');
  assert.equal(pista({ code: 'IntlRo', key: '/' }), 'abnt2');
  assert.equal(pista({ code: 'Semicolon', key: ';' }), 'us');
  assert.equal(pista({ code: 'KeyA', key: 'a' }), null);
});

test('cada evento acha a sua tecla', () => {
  assert.equal(teclaDoEvento({ code: 'KeyA', key: 'a' }), 'KeyA');
  assert.equal(teclaDoEvento({ code: 'KeyQ', key: 'a' }), 'KeyA'); // AZERTY
  assert.equal(teclaDoEvento({ code: 'KeyA', key: 'ã' }), 'KeyA');
  assert.equal(teclaDoEvento({ code: 'Semicolon', key: 'ç' }), 'Semicolon'); // Ç não é C
  assert.equal(teclaDoEvento({ code: 'Numpad7', key: '7' }), 'Digit7');
});

function comJanela() {
  const diario = [];
  const janela = Object.assign(new EventTarget(), { document: Object.assign(new EventTarget(), { hidden: false }), setTimeout });
  const e = new Entrada({ aoDescer: id => diario.push(`+${id}`), aoSubir: id => diario.push(`-${id}`) });
  e.ligarTeclado(janela, { conhece: () => true });
  const manda = (tipo, dados) => janela.dispatchEvent(Object.assign(new Event(tipo), { key: '', code: '', ...dados }));
  return { diario, janela, e, manda };
}

test('segurar não repete, várias juntas, e tudo solta quando a janela perde o foco', () => {
  const { diario, janela, manda, e } = comJanela();
  manda('keydown', { code: 'KeyA', key: 'a' });
  manda('keydown', { code: 'KeyA', key: 'a', repeat: true });
  manda('keydown', { code: 'KeyS', key: 's' });
  assert.deepEqual(diario, ['+KeyA', '+KeyS']);
  manda('keyup', { code: 'KeyA', key: 'a' });
  manda('keydown', { code: 'KeyD', key: 'd' });
  janela.dispatchEvent(new Event('blur'));
  assert.deepEqual(diario.slice(2), ['-KeyA', '+KeyD', '-KeyS', '-KeyD']);
  assert.equal(e.presas.size, 0);
});

test('dedo e teclado na mesma tecla: só sobe quando os dois soltam', () => {
  const { diario, manda, e } = comJanela();
  manda('keydown', { code: 'KeyA', key: 'a' });
  e.descer('KeyA', 'dedo1');
  manda('keyup', { code: 'KeyA', key: 'a' });
  assert.deepEqual(diario, ['+KeyA']);
  e.subir('KeyA', 'dedo1');
  assert.deepEqual(diario, ['+KeyA', '-KeyA']);
});

test('câmera: o aparelho cabe na área e o CSS cai no mesmo lugar que o WebGL', () => {
  for (const [w, h] of [[360, 640], [390, 844], [844, 390], [768, 1024], [1440, 900], [1920, 1080]]) {
    const d = montar(escolher(w, h, 'abnt2')), m = medir(d);
    const area = { x: 8, y: 90, w: w - 16, h: h - 190 };
    const cam = enquadrar({ w, h, area, pontos: cantos(m), elevacao: 1, giro: -0.1 });
    for (const p of cantos(m)) {
      const [x, y] = projetar(cam.pv, p);
      const [px, py] = [(x / 2 + 0.5) * w, (0.5 - y / 2) * h];
      assert.ok(px >= area.x - 1 && px <= area.x + area.w + 1 && py >= area.y - 1 && py <= area.y + area.h + 1, `${w}x${h}`);
    }
    const [cx, cz] = centro(d, d.teclas[0]);
    const css = matrizCss(cam.pv, { w, h, s: 64, origem: [-d.largura / 2, 0, -d.altura / 2], base: [[1, 0, 0], [0, 0, 1], [0, 1, 0]] });
    const [x, y] = projetar(cam.pv, [cx, 0.8, cz]);
    const [ex, ey] = projetar(css, [(cx + d.largura / 2) * 64, (cz + d.altura / 2) * 64, 0.8 * 64]);
    assert.ok(Math.abs(ex - (x / 2 + 0.5) * w) < 1e-6 && Math.abs(ey - (0.5 - y / 2) * h) < 1e-6);
  }
});
