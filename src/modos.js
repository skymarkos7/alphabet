// Os modos de estudo. Cada um recebe `ap` (o aparelho: visor, som, teclas, recado) e devolve o que fazer ao entrar e a cada tecla.
import { DICAS, FAMILIAS, LETRAS, NUMEROS } from './letras.js';
import { PALAVRAS } from './palavras.js';
import { dificeis, dificuldade, fecharRodada, registrar, sortear } from './treino.js';
import { el } from './teclado-dom.js';

const forte = texto => el('b', { translate: 'no' }, texto);
const SEM_VOZ = 'Este navegador não tem voz em inglês, então a palavra fica só escrita.';
const RODADA = 10;

const ficha = letra => ({ grande: letra, cima: LETRAS[letra].ipa, leitura: LETRAS[letra].leitura });

function rima(letra) {
  const outras = [...FAMILIAS.find(f => f.letras.includes(letra)).letras].filter(l => l !== letra);
  return outras.length ? `Rima com ${outras.slice(0, -1).join(', ')}${outras.length > 1 ? ' e ' : ''}${outras.at(-1)}.` : 'Nenhuma outra letra rima com ela.';
}

function embaralhar(lista) {
  return lista.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
}

/** Digita e ouve. A palavra vai se formando no visor. */
function livre(ap) {
  let palavra = '', ultima = null, dita = false;
  return {
    entrar() {
      ap.recado('Digite no seu teclado ou toque na tela: cada letra diz o nome dela em inglês.');
      ap.familias();
      ap.visor(ap.largo() ? { ...ficha('A'), baixo: 'tecle e ouça' } : { aviso: ['Toque numa', 'letra'] });
    },
    tecla({ id, letra }) {
      const digito = /^Digit(\d)$/.exec(id)?.[1];
      if (dita && (letra || digito)) { palavra = ''; dita = false; }
      if (letra) {
        palavra = (palavra + letra).slice(-24);
        ultima = ficha(letra);
        ap.som.letra(letra);
        ap.recado(forte(letra), ' se fala ', forte(ultima.leitura), '. ', DICAS[letra] ?? rima(letra));
      } else if (digito) {
        const [ipa, leitura, ingles] = NUMEROS[digito];
        palavra = (palavra + digito).slice(-24);
        ultima = { grande: digito, cima: `/${ipa}/`, leitura };
        ap.recado(forte(digito), ' se fala ', forte(leitura), '.', ap.som.palavra(ingles) ? '' : ' As gravações são só das letras.');
      } else if (id === 'Backspace') palavra = palavra.slice(0, -1);
      else if (id === 'Space') palavra = palavra && `${palavra.trimEnd()} `;
      else if (id === 'Enter' && palavra.trim()) {
        dita = true;
        const falou = ap.som.palavra(palavra.trim().toLowerCase());
        ap.recado(falou ? 'A palavra inteira, na voz do navegador. ' : SEM_VOZ, falou ? 'Comece outra quando quiser.' : '');
      } else return;
      if (ultima) ap.visor({ ...ultima, baixo: palavra });
    },
  };
}

/** Mostra uma figura; você soletra ouvindo cada letra e no fim ouve a palavra. */
function soletrar(ap) {
  const curtas = PALAVRAS.filter(p => p.palavra.length < 5), longas = PALAVRAS.filter(p => p.palavra.length >= 5);
  const fila = [...embaralhar(curtas), ...embaralhar(longas)];
  let vez = 0, feitas = '', erros = 0, aVista = true, travado = false;
  const atual = () => fila[vez % fila.length];

  const pintar = extra => {
    const { palavra, figura } = atual();
    const casas = [...feitas.toUpperCase(), ...'_'.repeat(palavra.length - feitas.length)];
    ap.visor({ figura, cima: aVista ? palavra : '', baixo: casas.join(ap.largo() ? ' ' : ''), ...extra });
  };
  const ouvir = () => { if (!ap.som.palavra(atual().palavra)) ap.recado(SEM_VOZ); };
  const botoes = () => ap.controles([
    { texto: 'Ouvir a palavra', acao: ouvir },
    { texto: aVista ? 'Esconder a palavra' : 'Mostrar a palavra', acao: () => { aVista = !aVista; botoes(); pintar(); } },
    { texto: 'Outra palavra', acao: () => { vez++; nova(); } },
  ]);
  const pedir = () => ap.recado('Soletre ', aVista ? forte(atual().palavra) : 'em inglês', ` (${atual().traducao}). Aperte uma letra de cada vez.`);
  const nova = () => {
    feitas = ''; erros = 0; travado = false;
    ap.cancelar();
    ap.levantar({});
    botoes(); pedir(); pintar();
  };
  const concluir = async () => {
    travado = true;
    const p = atual();
    await ap.espera(700);
    const falou = ap.som.palavra(p.palavra);
    ap.visor({ figura: p.figura, cima: p.palavra, baixo: p.palavra.toUpperCase() });
    ap.recado(forte(p.palavra), ` ${p.ipa} é ${p.traducao}. `, falou ? '' : SEM_VOZ);
    await ap.espera(2600);
    vez++;
    nova();
  };
  return {
    entrar: nova,
    tecla({ id, letra }) {
      if (travado) return;
      if (id === 'Space') { ouvir(); return; }
      if (id === 'Backspace' && feitas) { feitas = feitas.slice(0, -1); erros = 0; ap.levantar({}); pintar(); return; }
      if (!letra) return;
      ap.som.letra(letra);
      const certa = atual().palavra[feitas.length].toUpperCase();
      if (letra === certa) {
        feitas += letra.toLowerCase();
        erros = 0;
        ap.levantar({});
        pintar();
        if (feitas.length === atual().palavra.length) concluir();
        else ap.recado(forte(letra), `, ${LETRAS[letra].leitura}. `, `Faltam ${atual().palavra.length - feitas.length}.`.replace('Faltam 1', 'Falta 1'));
      } else {
        erros++;
        if (erros > 1) ap.levantar({ [`Key${certa}`]: 0.34 });
        ap.recado('Essa foi ', forte(letra), `, ${LETRAS[letra].leitura}. `, erros > 1 ? 'A certa é a que levantou.' : 'Tente outra.');
      }
    },
  };
}

/** Toca uma letra gravada; você aperta a que ouviu. As que confunde voltam mais. */
function ditado(ap) {
  const h = ap.historico;
  let alvo = '', vez = 0, certas = 0, recentes = [], travado = false;
  const placar = () => `${vez}/${RODADA}`;
  const repetir = () => { if (alvo) ap.som.letra(alvo); };

  const proxima = async () => {
    ap.levantar({});
    if (vez === RODADA) { fim(); return; }
    vez++;
    alvo = sortear(h, recentes);
    recentes = [alvo, ...recentes].slice(0, 3);
    ap.visor({ grande: '?', cima: 'que letra?', canto: placar(), baixo: '' });
    ap.recado('Ouça e aperte a letra. Espaço repete.');
    ap.controles([{ texto: 'Ouvir de novo', acao: repetir }]);
    travado = false;
    await ap.espera(260);
    repetir();
  };

  const fim = () => {
    travado = true;
    alvo = '';
    fecharRodada(h, certas);
    ap.guardar();
    const piores = dificeis(h);
    const anteriores = h.rodadas.slice(-6, -1);
    ap.visor({ grande: String(certas % 10 === 0 && certas ? 1 : certas), ...(certas === 10 ? { aviso: ['10 de 10'] } : { cima: `de ${RODADA} certas` }), baixo: piores.join(' ') });
    // o teclado vira o gráfico: quanto mais alta a tecla, mais você erra a letra
    ap.levantar(Object.fromEntries(piores.map(l => [`Key${l}`, 0.16 + 0.42 * dificuldade(h, l)])));
    ap.recado(`Você acertou ${certas} de ${RODADA}. `,
      piores.length ? 'As teclas levantadas são as suas mais difíceis e vão voltar mais. ' : 'Nenhuma letra difícil no momento. ',
      anteriores.length ? `Rodadas anteriores: ${anteriores.join(', ')}.` : '');
    ap.controles([{ texto: 'Nova rodada', acao: comecar }]);
  };

  const comecar = () => { vez = certas = 0; recentes = []; ap.cancelar(); proxima(); };

  return {
    entrar: comecar,
    async tecla({ id, letra }) {
      if (travado) { if (!alvo && id === 'Enter') comecar(); return; }
      if (id === 'Space') { repetir(); return; }
      if (!letra) return;
      travado = true;
      const certo = registrar(h, alvo, letra);
      ap.guardar();
      if (certo) {
        certas++;
        ap.som.letra(alvo);
        ap.visor({ ...ficha(alvo), canto: placar(), baixo: 'certo ✓' });
        ap.recado('Isso, ', forte(alvo), ' é ', forte(LETRAS[alvo].leitura), '.');
        await ap.espera(1250);
      } else {
        const era = alvo;
        ap.visor({ ...ficha(era), canto: placar(), baixo: `não ${letra}` });
        ap.recado('Você apertou ', forte(letra), `, ${LETRAS[letra].leitura}. Era `, forte(era), `, ${LETRAS[era].leitura}. Compare as duas.`);
        ap.levantar({ [`Key${era}`]: 0.34 });
        ap.som.letra(letra);
        await ap.espera(1000);
        ap.demonstrar(era);
        await ap.espera(1900);
      }
      proxima();
    },
  };
}

export const MODOS = { livre, soletrar, ditado };
