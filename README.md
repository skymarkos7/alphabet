# alphabet

Um teclado que fala. Aperte uma letra, no notebook ou na tela, e ouça o nome dela em inglês.

![Teclado em 3D com as teclas coloridas pelo som de cada letra, um visor de pontinhos mostrando a palavra HELLO e uma régua de madeira no lugar da barra de espaço](docs/tela.jpg)

## Por que ele existe

Enquanto estudava inglês, decidi entender a menor partícula da língua: a letra isolada, e qual o som que ela emite. Este teclado surgiu como parte desse estudo.

De tempos em tempos, quando surgem novas tecnologias, eu gosto de voltar aqui e tentar aplicar nele o que aprendi. A [versão 1.0](https://github.com/skymarkos7/alphabet/tree/1.0), de outubro de 2023, continua guardada.

Marcos Lourenço de Souza

## O que dá para fazer

- **Livre:** digita e ouve. O visor mostra a letra, como se fala e a palavra que está se formando. Enter fala a palavra inteira.
- **Soletrar:** aparece uma figura, você soletra ouvindo cada letra.
- **Ditado:** toca uma letra, você aperta a que ouviu. As que você erra voltam mais e, no fim da rodada, são as teclas que ficam levantadas.

As cores das teclas são os sons: letras da mesma cor rimam em inglês (A, H, J e K, por exemplo).

## Rodar

Não precisa instalar nada. Abra o `index.html` ou sirva a pasta:

```sh
python3 -m http.server 8000
```

Por `http` o som sai sem atraso. Aberto direto do disco também toca, com um atraso pequeno, porque o navegador não deixa ler o áudio antes.

## Mexer

O código fica em `src/`. O que a página carrega é `js/`, montado a partir dele:

```sh
npm install
npm run build
npm test
```

| Onde | O quê |
| --- | --- |
| `src/disposicao.js` | teclas do ABNT2, do US e do celular |
| `src/entrada.js` | teclado físico, mouse e dedos |
| `src/som.js`, `src/gravacao.js` | gravações, clique e corte do silêncio |
| `src/cena.js` | o aparelho em 3D (three.js) |
| `src/teclado-dom.js` | o mesmo aparelho em CSS, para quando não há WebGL |
| `src/visor.js`, `src/pontos.js` | o visor e a letra de pontinhos |
| `src/modos.js`, `src/treino.js` | livre, soletrar e ditado |

## Gravações

São os 26 arquivos de `song/`. O silêncio do começo e a diferença de volume são corrigidos só na hora de tocar. Para trocar uma letra, basta substituir o mp3 com o mesmo nome.

## Licenças

As fontes em `fontes/` são versões recortadas da Routed Gothic e da Andika, sob a SIL Open Font License (`fontes/OFL.txt`). O 3D usa three.js, sob licença MIT.
