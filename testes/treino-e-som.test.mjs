import test from 'node:test';
import assert from 'node:assert/strict';
import { amostrasDoClique, amostrasDosPontinhos } from '../src/clique.js';
import { analisar } from '../src/gravacao.js';
import { Som } from '../src/som.js';
import { dificeis, dificuldade, fecharRodada, novoHistorico, registrar, sortear } from '../src/treino.js';

const semente = (s = 7) => () => (s = (s * 16807) % 2147483647) / 2147483647;

test('ditado: a letra errada volta mais, e a que confundiu com ela também', () => {
  const h = novoHistorico();
  for (let i = 0; i < 4; i++) registrar(h, 'G', 'J');
  for (const l of 'BCDFHKLMNOPQRSTUVWXYZAEI') for (let i = 0; i < 4; i++) registrar(h, l, l);
  assert.deepEqual(dificeis(h), ['G', 'J']);
  const conta = {}, a = semente();
  for (let i = 0; i < 4000; i++) { const l = sortear(h, [], a); conta[l] = (conta[l] ?? 0) + 1; }
  assert.ok(conta.G > conta.F * 5 && conta.J > conta.F * 5, JSON.stringify(conta));
  assert.equal(Object.keys(conta).length, 26); // nenhuma some
  for (let i = 0; i < 6; i++) registrar(h, 'G', 'G');
  assert.ok(dificuldade(h, 'G') < 0.1);
});

test('ditado: não repete as recentes e guarda as últimas 20 rodadas', () => {
  const h = novoHistorico(), a = semente(3);
  for (let i = 0; i < 300; i++) assert.ok(!['A', 'B', 'C'].includes(sortear(h, ['A', 'B', 'C'], a)));
  for (let i = 0; i < 25; i++) fecharRodada(h, i % 11);
  assert.equal(h.rodadas.length, 20);
});

test('gravação: pula o silêncio e o clique solto do mouse, e iguala o volume', () => {
  const taxa = 48000;
  const grava = volume => {
    const x = new Float32Array(taxa).map(() => (Math.random() - 0.5) * 0.0006);
    for (let i = 0; i < 480; i++) x[2400 + i] += Math.sin(i) * 0.4 * volume; // clique aos 50 ms
    for (let i = 0; i < taxa * 0.35; i++) x[taxa * 0.3 + i] += Math.sin(2 * Math.PI * 220 * i / taxa) * volume; // voz de 300 a 650 ms
    return analisar(x, taxa);
  };
  const forte = grava(0.4), fraca = grava(0.1);
  for (const r of [forte, fraca]) {
    assert.ok(r.inicio > 0.27 && r.inicio <= 0.3, `início ${r.inicio}`);
    assert.ok(r.fim > 0.64 && r.fim < 0.76, `fim ${r.fim}`);
  }
  assert.ok(Math.abs(forte.ganho * 0.4 - fraca.ganho * 0.1) < 0.02);
});

test('cliques: curtos, sem estourar e nenhum igual ao outro', () => {
  const pico = x => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const a = amostrasDoClique(48000, 1), b = amostrasDoClique(48000, 2), sobe = amostrasDoClique(48000, 1, { sobe: true });
  assert.notDeepEqual(a, b);
  for (const x of [a, b, sobe, amostrasDoClique(48000, 3, { grave: true }), amostrasDosPontinhos(48000)]) {
    assert.ok(pico(x) > 0.05 && pico(x) <= 1, `pico ${pico(x)}`);
    assert.ok(x.length < 48000 * 0.25);
    assert.ok(Math.abs(x.at(-1)) < 0.01);
  }
  assert.ok(pico(sobe) < pico(a));
});

test('aberto do disco: cada tecla toca o seu mp3 uma vez, mesmo antes de o som ficar pronto', async () => {
  const tocados = [];
  globalThis.location = { protocol: 'file:' };
  globalThis.Audio = class {
    constructor(src) { this.src = src; }
    play() { tocados.push(this.src); return Promise.resolve(); }
    pause() {}
  };
  const som = new Som();
  const espera = ms => new Promise(ok => { setTimeout(ok, ms); });
  som.letra('A');
  await espera(20);
  som.letra('W');
  await espera(20);
  assert.deepEqual(tocados, ['song/a.mp3', 'song/w.mp3']);
  assert.ok(som.elemento.volume > 0 && som.elemento.volume <= 1 && som.elemento.currentTime > 0.1); // pula o silêncio do começo
});
