import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { ALFABETO, FAMILIAS, LETRAS, letraDe, soLetras } from '../src/letras.js';
import { PALAVRAS } from '../src/palavras.js';
import { FORMATOS, compor } from '../src/visor.js';

test('as 26 letras têm gravação, leitura e uma família só', () => {
  assert.equal(ALFABETO.length, 26);
  assert.equal(FAMILIAS.map(f => f.letras).join('').split('').sort().join(''), ALFABETO);
  for (const l of ALFABETO) {
    assert.ok(existsSync(new URL(`../song/${l.toLowerCase()}.mp3`, import.meta.url)), `falta song/${l}.mp3`);
    assert.ok(LETRAS[l].ipa && LETRAS[l].leitura);
  }
});

test('acento não atrapalha soletrar', () => {
  assert.equal(soLetras('João Conceição'), 'JOAOCONCEICAO');
  assert.equal(letraDe('é'), 'E');
  assert.equal(letraDe('Enter'), '');
});

test('palavras: desenho de 16x16 e as 26 letras cobertas', () => {
  for (const p of PALAVRAS) {
    assert.equal(p.figura.length, 16, p.palavra);
    assert.ok(p.figura.every(l => l.length === 16), p.palavra);
  }
  assert.equal(new Set(PALAVRAS.flatMap(p => [...p.palavra])).size, 26);
});

test('visor: toda letra cabe nos dois formatos e nada encosta na borda da direita', () => {
  for (const formato of Object.keys(FORMATOS)) {
    for (const l of ALFABETO) {
      const q = compor(formato, { grande: l, cima: LETRAS[l].ipa, leitura: LETRAS[l].leitura, baixo: 'UMBRELLA' });
      assert.ok(q.pontos.some(Boolean));
      for (let y = 0; y < q.linhas; y++) assert.equal(q.pontos[y * q.colunas + q.colunas - 1], 0, `${formato} ${l}`);
    }
  }
});
