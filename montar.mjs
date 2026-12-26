// Empacota src/ em dois arquivos: js/teclado.js (tudo que precisa para funcionar) e js/cena.js (three.js + 3D, carregado depois).
import { build } from 'esbuild';

const comum = { bundle: true, minify: true, format: 'iife', target: 'es2021', legalComments: 'eof', outdir: 'js', logLevel: 'warning' };

export async function montar(opcoes = {}) {
  const partes = await Promise.all([
    build({ ...comum, ...opcoes, entryPoints: { teclado: 'src/app.js' } }),
    build({ ...comum, ...opcoes, entryPoints: { cena: 'src/cena.js' }, globalName: 'CenaDoAlfabeto' }),
  ]);
  return partes.flatMap(p => p.outputFiles ?? []);
}

if (import.meta.url === `file://${process.argv[1]}`) await montar();
