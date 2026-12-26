// Tudo que se ouve. As gravações em song/ são decodificadas antes do primeiro toque, para a letra sair junto com a tecla.
import { ALFABETO } from './letras.js';
import { analisar, CORTE_GRAVE } from './gravacao.js';
import { amostrasDoClique, amostrasDosPontinhos } from './clique.js';
import { MEDIDAS } from './medidas.js';

const arquivo = letra => `song/${letra.toLowerCase()}.mp3`;

const TAXA = 48000;
const pronto = amostras => {
  const b = new AudioBuffer({ length: amostras.length, numberOfChannels: 1, sampleRate: TAXA });
  b.copyToChannel(amostras, 0);
  return b;
};

export class Som {
  constructor({ voz = 0.9, clique = 0.5 } = {}) {
    this.volumes = { voz, clique };
    this.vozes = new Map(); // letra -> { buffer, inicio, fim, ganho }
    this.elementos = new Map(); // plano B: <audio>, para file:// e navegador sem WebAudio
    this.contexto = null;
    // o null vem num then: aberto do disco, preparar() termina antes de esta linha guardar a promessa
    this.preparando = this.preparar().then(() => { this.preparando = null; });
    globalThis.speechSynthesis?.getVoices(); // o Chrome só carrega a lista depois do primeiro pedido
  }

  async preparar() {
    const Decodificador = globalThis.OfflineAudioContext;
    if (globalThis.AudioBuffer) { // fabricados antes, para não atrasar a primeira tecla
      const varios = opcoes => [1, 2, 3, 4, 5].map(n => pronto(amostrasDoClique(TAXA, n, opcoes)));
      this.cliques = { desce: varios({}), sobe: varios({ sobe: true }), grave: varios({ grave: true }) };
      this.chuva = pronto(amostrasDosPontinhos(TAXA));
    }
    if (Decodificador && location.protocol !== 'file:') {
      const mesa = new Decodificador(1, 1, TAXA);
      await Promise.allSettled([...ALFABETO].map(async letra => {
        const resposta = await fetch(arquivo(letra));
        if (!resposta.ok) throw new Error(`${letra}: ${resposta.status}`);
        const buffer = await mesa.decodeAudioData(await resposta.arrayBuffer());
        this.vozes.set(letra, { buffer, ...analisar(buffer.getChannelData(0), buffer.sampleRate) });
      }));
    }
    for (const letra of ALFABETO) if (!this.vozes.has(letra)) this.elementos.set(letra, criarElemento(letra));
  }

  /** Precisa ser chamado dentro de um gesto (tecla, clique ou toque): é quando o navegador libera o som. */
  acordar() {
    const Contexto = globalThis.AudioContext;
    if (!Contexto) return;
    if (!this.contexto) {
      if (navigator.audioSession) navigator.audioSession.type = 'playback'; // iPhone no silencioso também fala
      const c = this.contexto = new Contexto({ latencyHint: 'interactive' });
      const canal = nome => {
        const g = c.createGain();
        g.gain.value = this.volumes[nome];
        return g;
      };
      this.canais = { voz: canal('voz'), clique: canal('clique') };
      const limpa = c.createBiquadFilter();
      limpa.type = 'highpass';
      limpa.frequency.value = CORTE_GRAVE;
      this.entradaDaVoz = limpa;
      limpa.connect(this.canais.voz).connect(c.destination);
      this.canais.clique.connect(c.destination);
    }
    if (this.contexto.state !== 'running') this.contexto.resume();
  }

  volume(canal, valor) {
    this.volumes[canal] = valor;
    this.canais?.[canal].gain.setTargetAtTime(valor, this.contexto.currentTime, 0.02);
  }

  /** Toca a gravação da letra. Quem estava falando abaixa e sai. Devolve a duração em segundos. */
  letra(letra) {
    const v = this.vozes.get(letra);
    if (!v || !this.contexto) {
      if (this.preparando) {
        const pedido = performance.now();
        this.preparando.then(() => { if (performance.now() - pedido < 700) this.letra(letra); });
        return 0.6;
      }
      return this.peloElemento(letra);
    }
    const c = this.contexto, t = c.currentTime;
    this.calar(t);
    const fonte = c.createBufferSource();
    const ganho = c.createGain();
    const dura = v.fim - v.inicio;
    fonte.buffer = v.buffer;
    ganho.gain.setValueAtTime(0, t);
    ganho.gain.linearRampToValueAtTime(v.ganho, t + 0.004);
    ganho.gain.setValueAtTime(v.ganho, t + dura - 0.04);
    ganho.gain.linearRampToValueAtTime(0, t + dura);
    fonte.connect(ganho).connect(this.entradaDaVoz);
    fonte.start(t, v.inicio, dura);
    this.falando = { fonte, ganho };
    return dura;
  }

  calar(t = this.contexto?.currentTime) {
    if (!this.falando) return;
    const { fonte, ganho } = this.falando;
    const g = ganho.gain;
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t);
    else { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); }
    g.setTargetAtTime(0, t, 0.03);
    try { fonte.stop(t + 0.2); } catch { /* já tinha acabado */ }
    this.falando = null;
  }

  peloElemento(letra) {
    const e = this.elementos.get(letra);
    if (!e) return 0.6;
    this.elemento?.pause();
    this.elemento = e;
    e.volume = Math.min(1, this.volumes.voz * MEDIDAS[letra][1]);
    try { e.currentTime = MEDIDAS[letra][0]; } catch { /* ainda sem metadados: toca do começo */ }
    e.play().catch(() => {});
    return 0.6;
  }

  clique(tipo) {
    if (this.contexto && this.cliques && this.volumes.clique) this.tocar(this.cliques[tipo][Math.floor(Math.random() * 5)], tipo === 'sobe' ? 0.5 : 0.8);
  }

  pontinhos(quantos) {
    if (this.contexto && this.chuva && this.volumes.clique && quantos > 4) this.tocar(this.chuva, Math.min(1, quantos / 260) * 0.32);
  }

  tocar(buffer, volume) {
    const c = this.contexto;
    const fonte = c.createBufferSource();
    const g = c.createGain();
    fonte.buffer = buffer;
    g.gain.value = volume;
    fonte.connect(g).connect(this.canais.clique);
    fonte.start();
  }

  /** Fala uma palavra em inglês com a voz do navegador. Devolve false quando não existe voz em inglês. */
  palavra(texto) {
    const fala = globalThis.speechSynthesis;
    const vozes = fala?.getVoices() ?? [];
    const voz = vozes.find(v => /^en[-_]US/i.test(v.lang)) ?? vozes.find(v => /^en/i.test(v.lang));
    if (!voz) return false;
    const u = new SpeechSynthesisUtterance(texto);
    u.voice = voz;
    u.lang = voz.lang;
    u.rate = 0.85;
    u.volume = this.volumes.voz;
    fala.cancel();
    fala.speak(u);
    return true;
  }
}

function criarElemento(letra) {
  const e = new Audio(arquivo(letra));
  e.preload = 'auto';
  return e;
}
