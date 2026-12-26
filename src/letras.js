// As 26 letras: como se fala em inglês, como um brasileiro leria isso e a palavra do alfabeto dos pilotos.
// A família é o som que a letra carrega. Letras da mesma família rimam, e por isso se confundem de ouvido.

export const FAMILIAS = [
  { id: 'ei', som: 'eɪ', leitura: 'êi', letras: 'AHJK' },
  { id: 'ii', som: 'iː', leitura: 'i', letras: 'BCDEGPTVZ' },
  { id: 'eh', som: 'ɛ', leitura: 'é', letras: 'FLMNSX' },
  { id: 'ai', som: 'aɪ', leitura: 'ai', letras: 'IY' },
  { id: 'ou', som: 'oʊ', leitura: 'ôu', letras: 'O' },
  { id: 'iu', som: 'uː', leitura: 'iu', letras: 'QUW' },
  { id: 'ar', som: 'ɑr', leitura: 'ar', letras: 'R' },
];

const TABELA = `
A|eɪ|êi|Alfa|álfa
B|biː|bi|Bravo|brávou
C|siː|ci|Charlie|tchárli
D|diː|di|Delta|délta
E|iː|i|Echo|ékou
F|ɛf|éf|Foxtrot|fókstrót
G|dʒiː|dji|Golf|gólf
H|eɪtʃ|êitch|Hotel|routél
I|aɪ|ai|India|índia
J|dʒeɪ|djêi|Juliett|djuliét
K|keɪ|kêi|Kilo|kílou
L|ɛl|él|Lima|líma
M|ɛm|ém|Mike|máik
N|ɛn|én|November|novêmbâr
O|oʊ|ôu|Oscar|óskâr
P|piː|pi|Papa|pápa
Q|kjuː|kiú|Quebec|kebék
R|ɑr|ar|Romeo|rôumiou
S|ɛs|és|Sierra|siéra
T|tiː|ti|Tango|tângou
U|juː|iú|Uniform|iúniform
V|viː|vi|Victor|víktâr
W|ˈdʌbəljuː|dâbliu|Whiskey|uíski
X|ɛks|éks|X-ray|éksrei
Y|waɪ|uái|Yankee|iânki
Z|ziː|zi|Zulu|zúlu`;

export const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export const LETRAS = Object.fromEntries(TABELA.trim().split('\n').map(linha => {
  const [letra, ipa, leitura, piloto, pilotoLeitura] = linha.split('|');
  const familia = FAMILIAS.find(f => f.letras.includes(letra)).id;
  return [letra, { letra, ipa: `/${ipa}/`, leitura, piloto, pilotoLeitura, familia }];
}));

// Complemento de "X se fala …": o que costuma derrubar quem fala português.
export const DICAS = {
  A: 'Quem soa “a” de verdade é o R.',
  B: 'Lábios fechados e depois soltos. No V, o dente toca o lábio.',
  C: 'Começa com um sss.',
  D: 'Seco, nunca “dji”: esse é o G.',
  E: 'É o nosso “i”.',
  G: 'O J é quase igual: djêi.',
  H: 'Termina com um tch curto.',
  I: 'Quem soa “i” é o E.',
  J: 'O G é quase igual: dji.',
  K: 'O Q soa kiú.',
  M: 'A boca fecha no fim.',
  N: 'A boca fica aberta no fim.',
  P: 'Solte um sopro. Sem o sopro, vira B.',
  Q: 'O K soa kêi.',
  R: 'Língua enrolada, sem encostar no céu da boca.',
  T: 'Com sopro, e nunca “tchi”.',
  U: 'Igual à palavra “you”.',
  V: 'Dente no lábio de baixo, vibrando.',
  W: 'Quer dizer “u dobrado”.',
  Y: 'Igual à palavra “why”.',
  Z: 'Assim nos Estados Unidos. Na Inglaterra se diz zéd.',
};

export const NUMEROS = {
  0: ['ˈzɪroʊ', 'zírou', 'zero'], 1: ['wʌn', 'uân', 'one'], 2: ['tuː', 'tu', 'two'], 3: ['θriː', 'thri', 'three'],
  4: ['fɔr', 'fór', 'four'], 5: ['faɪv', 'fáiv', 'five'], 6: ['sɪks', 'síks', 'six'], 7: ['ˈsɛvən', 'sévân', 'seven'],
  8: ['eɪt', 'êit', 'eight'], 9: ['naɪn', 'náin', 'nine'],
};

/** Tira acento e devolve só A–Z (o ç vira C): é assim que se soletra em inglês. */
export function soLetras(texto) {
  return texto.normalize('NFD').toUpperCase().replace(/[^A-Z]/g, '');
}

/** Letra de A a Z contida num caractere digitado, ou '' se não houver. */
export function letraDe(caractere) {
  return caractere && [...caractere].length === 1 ? soLetras(caractere) : '';
}
