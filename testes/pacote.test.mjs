import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { montar } from '../montar.mjs';

test('js/ está em dia com src/ (se falhar, rode npm run build)', async () => {
  const arquivos = await montar({ write: false });
  assert.equal(arquivos.length, 2);
  for (const a of arquivos) assert.ok(readFileSync(new URL(`../js/${basename(a.path)}`, import.meta.url), 'utf8') === a.text, basename(a.path));
});
