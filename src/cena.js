// A cena em WebGL: o mesmo aparelho, com volume, luz e sombra. Só desenha quando algo muda.
import {
  BackSide, BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, DirectionalLight, DoubleSide, DynamicDrawUsage,
  ExtrudeGeometry, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, LatheGeometry, Mesh, MeshBasicMaterial,
  MeshDepthMaterial, MeshStandardMaterial, NeutralToneMapping, Path, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator,
  Scene, ShaderMaterial, ShadowMaterial, Shape, SphereGeometry, SRGBColorSpace, TubeGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { TECLA, FILEIRA, centro, naFace } from './aparelho.js';
import { corDaTecla, tintaSobre } from './cores.js';
import { LETRAS } from './letras.js';

const PX = 176; // px do atlas por u
const LADO = 2048;
const FRENTE = { w: 0.74, h: 0.4 }; // área impressa na frente da tecla, em u
const VAO = 10; // px entre desenhos do atlas, para um não vazar no outro de longe
const DURA_VIRADA = 0.11;

export class Cena {
  constructor(canvas, { cores, calmo, aoPerder }) {
    this.cores = cores;
    this.calmo = calmo;
    const r = this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    r.toneMapping = NeutralToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.perdida = true; aoPerder?.(); });
    this.camera = new PerspectiveCamera();
    this.camera.matrixAutoUpdate = false;
    this.cena = new Scene();
    this.cena.environment = estudio(r, cores);
    this.cena.environmentIntensity = 0.62;
    const luz = this.luz = new DirectionalLight('#fff4e0', 2.7);
    luz.position.set(-8, 15, -6.5);
    luz.castShadow = true;
    luz.shadow.mapSize.set(2048, 2048);
    luz.shadow.radius = 3.2;
    luz.shadow.bias = -0.0006;
    luz.shadow.normalBias = 0.018;
    const rebatedor = new DirectionalLight('#e6efff', 0.95); // clareia a frente das teclas e do corpo, sem sombra própria
    rebatedor.position.set(3, 5, 16);
    this.cena.add(luz, luz.target, rebatedor);
  }

  montar(d, m) {
    this.limpar();
    Object.assign(this, { d, m });
    const n = d.teclas.length;
    this.indice = new Map(d.teclas.map((t, i) => [t.id, i]));
    this.pos = new Float32Array(n); // 0 em cima, 1 no fundo
    this.vel = new Float32Array(n);
    this.alvo = new Float32Array(n);
    this.alta = new Float32Array(n); // quanto a tecla está levantada, em u
    this.altaAlvo = new Float32Array(n);
    this.curso = { value: new Float32Array(n) };
    const g = this.grupo = new Group();
    g.add(...this.teclas(), ...this.gabinete(), this.pontinhos(), ...this.mesa());
    if (m.cheio) g.add(this.cabo());
    this.cena.add(g);
    const c = this.luz.shadow.camera;
    const raio = Math.max(m.largura, m.frente - m.tras) / 2 + 1.6;
    const cabo = m.cheio ? 6.5 : 0; // a sombra acompanha o cabo para a direita
    Object.assign(c, { left: -raio - cabo, right: raio, top: raio + cabo, bottom: -raio, near: 2, far: 46 });
    c.updateProjectionMatrix();
    const meio = (m.frente + m.tras) / 2;
    this.luz.position.set(-8, 15, meio - 6.5);
    this.luz.target.position.set(0, 0, meio);
    this.sombrear = true;
  }

  limpar() {
    if (!this.grupo) return;
    this.cena.remove(this.grupo);
    this.grupo.traverse(o => {
      o.geometry?.dispose();
      for (const mat of [o.material, o.customDepthMaterial]) { mat?.map?.dispose(); mat?.dispose(); }
    });
    this.atlas?.dispose();
  }

  // ---------- peças ----------

  teclas() {
    const { d, cores } = this;
    const { textura, retangulos, frentes } = desenharAtlas(d, cores);
    textura.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.atlas = textura;
    const tampas = new Malha(), hastes = new Malha();
    d.teclas.forEach((t, i) => {
      tampas.tampa(t, i, centro(d, t), new Color(corDaTecla(t, cores, LETRAS)), retangulos[i], frentes[i]);
      hastes.haste(i, centro(d, t));
    });
    const uniformes = { uCurso: this.curso, uAtlas: { value: textura } };
    const plastico = new MeshStandardMaterial({ vertexColors: true, roughness: 0.56 });
    const cabecalho = `#include <common>\nattribute float aTecla;\nuniform float uCurso[${d.teclas.length}];`;
    const desce = '#include <begin_vertex>\ntransformed.y -= uCurso[int(aTecla + 0.5)];';
    plastico.onBeforeCompile = s => {
      Object.assign(s.uniforms, uniformes);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `${cabecalho}\nattribute vec4 aFace;\nattribute vec4 aFrente;\nattribute float aAlto;\nvarying vec4 vFace;\nvarying vec4 vFrente;\nvarying float vAlto;\nvarying float vFundo;\nvarying vec3 vLado;`)
        .replace('#include <begin_vertex>', `${desce}\nvFace = aFace; vFrente = aFrente; vAlto = aAlto; vLado = normal;\nvFundo = clamp(uCurso[int(aTecla + 0.5)] / ${TECLA.curso}, 0.0, 1.0);`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uAtlas;\nvarying vec4 vFace;\nvarying vec4 vFrente;\nvarying float vAlto;\nvarying float vFundo;\nvarying vec3 vLado;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.05;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec4 cima = texture2D(uAtlas, vFace.xy);
          cima *= vFrente.x < -0.5 ? 1.0 : smoothstep(0.45, 0.75, vLado.y);
          diffuseColor.rgb = diffuseColor.rgb * (1.0 - cima.a) + cima.rgb;
          vec2 dentro = smoothstep(0.0, 0.05, vFace.zw) * (1.0 - smoothstep(0.95, 1.0, vFace.zw));
          vec4 frente = texture2D(uAtlas, vFrente.xy + clamp(vFace.zw, 0.0, 1.0) * vec2(${(FRENTE.w * PX / LADO).toFixed(5)}, ${(FRENTE.h * PX / LADO).toFixed(5)}));
          frente *= step(0.0, vFrente.x) * dentro.x * dentro.y * smoothstep(0.5, 0.8, vLado.z);
          diffuseColor.rgb = diffuseColor.rgb * (1.0 - frente.a) + frente.rgb;
          diffuseColor.rgb *= mix(0.46, 1.0, smoothstep(-0.05, 0.62, vAlto)) * (1.0 - 0.17 * vFundo); // no fundo do poço chega menos luz`);
    };
    const sombra = new MeshDepthMaterial();
    sombra.onBeforeCompile = s => {
      s.uniforms.uCurso = this.curso;
      s.vertexShader = s.vertexShader.replace('#include <common>', cabecalho).replace('#include <begin_vertex>', desce);
    };
    plastico.customProgramCacheKey = () => `tampa${d.teclas.length}`;
    sombra.customProgramCacheKey = () => `sombra${d.teclas.length}`;
    const pecas = [tampas, hastes].map(malha => {
      const mesh = new Mesh(malha.geometria(), plastico);
      mesh.customDepthMaterial = sombra;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      return mesh;
    });
    this.hastes = pecas[1];
    return pecas;
  }

  gabinete() {
    const { d, m, cores } = this;
    const esmalte = new MeshStandardMaterial({ color: cores.corpo, roughness: 0.36, emissive: cores.corpo, emissiveIntensity: 0.2 });
    const pecas = [];
    const por = (geometria, material, { projeta = true, recebe = true } = {}) => {
      const mesh = new Mesh(geometria, material);
      mesh.castShadow = projeta;
      mesh.receiveShadow = recebe;
      pecas.push(mesh);
      return mesh;
    };

    // berço das teclas
    const chanfro = 0.09;
    const contorno = arredondado(new Shape(), -m.largura / 2, -m.frente, m.largura / 2, -m.tras, 0.46);
    contorno.holes.push(arredondado(new Path(), -d.largura / 2 - 0.06, -d.altura / 2 - 0.06, d.largura / 2 + 0.06, -m.divisa - 0.02, 0.12));
    const berco = new ExtrudeGeometry(contorno, { depth: m.borda - m.chao - chanfro * 2, bevelThickness: chanfro, bevelSize: chanfro, bevelOffset: -chanfro, bevelSegments: 4, curveSegments: 8 });
    berco.rotateX(-Math.PI / 2).translate(0, m.chao + chanfro, 0);
    por(berco, esmalte);
    const placa = new PlaneGeometry(d.largura + 0.3, d.altura + 0.5).rotateX(-Math.PI / 2);
    por(placa, new MeshStandardMaterial({ color: '#5d6a66', metalness: 0.85, roughness: 0.45 }), { projeta: false });

    // caixa do visor: um perfil em cunha, puxado de lado a lado
    const c = Math.cos(m.inclina), s = Math.sin(m.inclina);
    const perfil = [[-m.divisa, m.borda - 0.1], [-m.divisa, m.degrau], [-m.divisa + m.fundo * c, m.degrau + m.fundo * s], [-m.tras, m.borda - 0.1]];
    const largura = m.largura - 0.24;
    const caixa = new ExtrudeGeometry(poligono(perfil, [0, 0.12, 0.16, 0]), { depth: largura - 0.16, bevelThickness: 0.08, bevelSize: 0.08, bevelOffset: -0.08, bevelSegments: 4, curveSegments: 6 });
    caixa.translate(0, 0, -(largura - 0.16) / 2).rotateY(Math.PI / 2);
    por(caixa, esmalte);

    // tudo que mora na face inclinada usa as coordenadas dela
    const face = this.face = new Group();
    face.position.set(...naFace(m, 0, 0));
    face.rotation.x = -(Math.PI / 2 - m.inclina);
    const { tela, moldura } = m;
    const [w, h] = [tela.w / 2 + moldura, tela.h / 2 + moldura];
    const aro = arredondado(new Shape(), m.telaX - w, -h, m.telaX + w, h, 0.16);
    aro.holes.push(arredondado(new Path(), m.telaX - tela.w / 2 - 0.04, -tela.h / 2 - 0.04, m.telaX + tela.w / 2 + 0.04, tela.h / 2 + 0.04, 0.05));
    const escuro = new MeshStandardMaterial({ color: '#141b19', roughness: 0.42 });
    const moldurinha = new Mesh(new ExtrudeGeometry(aro, { depth: 0.07, bevelThickness: 0.025, bevelSize: 0.025, bevelOffset: -0.025, bevelSegments: 3, curveSegments: 6 }), escuro);
    moldurinha.castShadow = moldurinha.receiveShadow = true;
    const fundo = new Mesh(new PlaneGeometry(tela.w + 0.1, tela.h + 0.1).translate(m.telaX, 0, 0.012), new MeshBasicMaterial({ color: '#0b110f' }));
    face.add(moldurinha, fundo);

    this.giros = {};
    if (m.botoes.length) {
      const gravura = new Mesh(new PlaneGeometry(3, 2.4).translate(m.painelX, 0, 0.004), new MeshStandardMaterial({ map: gravar(m, cores), transparent: true, roughness: 0.5, depthWrite: false }));
      gravura.receiveShadow = true;
      face.add(gravura);
      for (const b of m.botoes) {
        const giro = this.giros[b.id] = new Group();
        giro.position.set(b.x, m.botaoB, 0);
        const corpo = new Mesh(botaoTorneado(), new MeshStandardMaterial({ color: cores.giz, roughness: 0.48 }));
        const marca = new Mesh(new ExtrudeGeometry(arredondado(new Shape(), -0.035, 0.08, 0.035, 0.33, 0.03), { depth: 0.03, bevelEnabled: false }).translate(0, 0, 0.29), new MeshStandardMaterial({ color: cores['f-eh'], roughness: 0.5 }));
        corpo.castShadow = corpo.receiveShadow = true;
        giro.add(corpo, marca);
        face.add(giro);
      }
    }
    pecas.push(face);
    return pecas;
  }

  /** Visor de discos: cada ponto é uma plaquinha preta de um lado e amarela do outro, que vira no próprio eixo. */
  pontinhos() {
    const { m, cores } = this;
    const total = m.colunas * m.linhas;
    const g = new InstancedBufferGeometry();
    const disco = new CircleGeometry(m.passo * 0.445, 14);
    g.setIndex(disco.index);
    g.setAttribute('position', disco.attributes.position);
    const lugar = new Float32Array(total * 2);
    for (let i = 0; i < total; i++) {
      const x = i % m.colunas, y = (i - x) / m.colunas;
      lugar[i * 2] = m.telaX + (x + 0.5 - m.colunas / 2) * m.passo;
      lugar[i * 2 + 1] = (m.linhas / 2 - y - 0.5) * m.passo;
    }
    g.setAttribute('aLugar', new InstancedBufferAttribute(lugar, 2));
    this.virada = new InstancedBufferAttribute(new Float32Array(total * 3), 3).setUsage(DynamicDrawUsage); // de, para, atraso
    g.setAttribute('aVirada', this.virada);
    g.instanceCount = total;
    this.relogio = { value: 9 };
    this.viradaEm = 0;
    const material = new ShaderMaterial({
      side: DoubleSide,
      uniforms: { uT: this.relogio, uAceso: { value: new Color(cores.ponto) }, uApagado: { value: new Color('#27332f') }, uTopo: { value: m.tela.h / 2 }, uPasso: { value: m.passo } },
      vertexShader: `
        attribute vec2 aLugar; attribute vec3 aVirada; uniform float uT; uniform float uTopo; uniform float uPasso;
        varying float vLuz; varying float vVao;
        void main() {
          float k = clamp((uT - aVirada.z) / ${DURA_VIRADA}, 0.0, 1.0);
          float a = mix(aVirada.x, aVirada.y, k * k * (3.0 - 2.0 * k)) * 3.14159265;
          vec3 eixo = vec3(0.70710678, 0.70710678, 0.0);
          vec3 p = position * cos(a) + cross(eixo, position) * sin(a) + eixo * dot(eixo, position) * (1.0 - cos(a));
          vec3 n = vec3(0.0, 0.0, 1.0) * cos(a) + cross(eixo, vec3(0.0, 0.0, 1.0)) * sin(a);
          vLuz = abs(dot(n, normalize(vec3(-0.32, 0.42, 0.85))));
          vVao = smoothstep(-0.5, 2.2, (uTopo - aLugar.y) / uPasso);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p + vec3(aLugar, 0.05), 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uAceso; uniform vec3 uApagado; varying float vLuz; varying float vVao;
        void main() {
          vec3 cor = gl_FrontFacing ? uApagado * (0.45 + 0.75 * vLuz) : uAceso * (0.25 + 0.92 * vLuz);
          gl_FragColor = vec4(cor * mix(0.62, 1.0, vVao), 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new Mesh(g, material);
    mesh.frustumCulled = false;
    this.face.add(mesh);
    return this.face;
  }

  mesa() {
    const { m } = this;
    const chao = new Mesh(new PlaneGeometry(90, 90).rotateX(-Math.PI / 2).translate(0, m.chao, 0), new ShadowMaterial({ color: '#5a2f00', opacity: 0.5, depthWrite: false }));
    chao.receiveShadow = true;
    // penumbra larga em volta do aparelho, calculada (a sombra dura vem da luz)
    const meio = (m.frente + m.tras) / 2;
    const contato = new Mesh(new PlaneGeometry(60, 60).rotateX(-Math.PI / 2).translate(0, m.chao + 0.004, meio), new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uMeio: { value: [m.largura / 2, (m.frente - m.tras) / 2] } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'.replace('position.xz', `vec2(position.x, position.z - ${meio.toFixed(4)})`),
      fragmentShader: `uniform float uMeio[2]; varying vec2 vP;
        float borra(float v, float h, float s) { return 0.5 * (tanh((v + h) / s) - tanh((v - h) / s)); }
        void main() {
          vec2 p = vP - vec2(0.35, 0.3);
          float perto = borra(vP.x, uMeio[0], 0.22) * borra(vP.y, uMeio[1], 0.22);
          float longe = borra(p.x, uMeio[0], 1.5) * borra(p.y, uMeio[1], 1.5);
          gl_FragColor = vec4(0.23, 0.11, 0.0, perto * 0.5 + longe * 0.34);
        }`,
    }));
    contato.renderOrder = -1;
    return [contato, chao];
  }

  /** Cabo espiral, saindo por trás e indo embora pela direita. */
  cabo() {
    const { m, cores } = this;
    const pontos = [];
    const x0 = m.largura / 2 - 3.2, y0 = m.chao + 0.24;
    for (let i = 0; i <= 14; i++) {
      const a = i / 14 * Math.PI / 2;
      pontos.push(new Vector3(x0 + 0.9 * (1 - Math.cos(a)), y0, m.tras + 0.1 - 1.15 * Math.sin(a)));
    }
    const voltas = 110, passos = 12, r = 0.17; // comprido o bastante para sair da tela em monitor largo
    for (let i = 0; i <= voltas * passos; i++) {
      const f = i / passos, a = f * Math.PI * 2;
      const abre = Math.min(1, f / 1.4);
      const s = f * 0.155; // quanto já andou para a direita, em u
      pontos.push(new Vector3(x0 + 0.95 + s, y0 + r * abre * (1 - Math.cos(a)) * 0.95 - 0.12 * abre, m.tras - 1.05 + r * abre * Math.sin(a) + Math.sin(f * 0.09) * 0.2 + s * 0.17 + s * s * 0.006)); // vem para a frente, longe do menu
    }
    const mesh = new Mesh(new TubeGeometry(new CatmullRomCurve3(pontos), pontos.length * 2, 0.062, 7), new MeshStandardMaterial({ color: cores['f-eh'], roughness: 0.5 }));
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  // ---------- movimento ----------

  tamanho(w, h) {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.pedir();
  }

  olhar({ vista, projecao }) {
    const c = this.camera;
    c.matrix.fromArray(vista).invert();
    c.projectionMatrix.fromArray(projecao);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    c.updateMatrixWorld(true);
    this.pedir();
  }

  apertar(id, sim) {
    const i = this.indice.get(id);
    if (i === undefined) return;
    this.alvo[i] = sim ? 1 : 0;
    if (this.calmo) { this.pos[i] = this.alvo[i]; this.vel[i] = 0; this.sombrear = true; }
    this.pedir();
  }

  levantar(alturas) {
    this.d.teclas.forEach((t, i) => { this.altaAlvo[i] = alturas[t.id] ?? 0; });
    if (this.calmo) { this.alta.set(this.altaAlvo); this.sombrear = true; }
    this.pedir();
  }

  girar(id, valor) {
    if (!this.giros[id]) return;
    this.giros[id].rotation.z = -(valor - 0.5) * 4.712;
    this.sombrear = true;
    this.pedir();
  }

  pontos(quadro) {
    const { array } = this.virada;
    const agora = performance.now();
    const t = (agora - this.viradaEm) / 1000;
    let mudaram = 0;
    for (let i = 0; i < quadro.pontos.length; i++) {
      const j = i * 3;
      const atual = t - array[j + 2] > DURA_VIRADA / 2 ? array[j + 1] : array[j];
      if (atual !== quadro.pontos[i]) mudaram++;
      array[j] = atual;
      array[j + 1] = quadro.pontos[i];
      array[j + 2] = (i % quadro.colunas) / quadro.colunas * 0.15 + Math.random() * 0.03;
    }
    this.virada.needsUpdate = true;
    this.viradaEm = this.calmo ? agora - 9000 : agora;
    this.pedir();
    return mudaram;
  }

  pedir() {
    if (!this.quadro && !this.perdida) this.quadro = requestAnimationFrame(t => this.desenhar(t));
  }

  desenhar(t) {
    this.quadro = 0;
    if (!this.grupo || this.perdida) return;
    const dt = this.antes ? Math.min(0.05, (t - this.antes) / 1000) : 1 / 60;
    const mexendo = this.mover(dt);
    if (mexendo || this.sombrear) this.renderer.shadowMap.needsUpdate = true;
    this.sombrear = false;
    const virando = (performance.now() - this.viradaEm) / 1000;
    this.relogio.value = virando;
    this.renderer.render(this.cena, this.camera);
    if (mexendo || virando < 0.32) { this.antes = t; this.pedir(); } else this.antes = 0;
  }

  /** Mola das teclas: desce seca até bater no fundo e volta passando um pouco do ponto. */
  mover(dt) {
    let mexendo = false;
    this.hastes.visible = this.alta.some(Boolean) || this.altaAlvo.some(Boolean); // só dá para ver com a tecla levantada
    const passos = Math.ceil(dt * 600), h = dt / passos;
    for (let i = 0; i < this.pos.length; i++) {
      const alvo = this.alvo[i];
      let p = this.pos[i], v = this.vel[i];
      if (p !== alvo || v) {
        mexendo = true;
        const [k, c] = alvo ? [9500, 95] : [2600, 41];
        for (let n = 0; n < passos; n++) {
          v += (k * (alvo - p) - c * v) * h;
          p += v * h;
          if (p > 1) { p = 1; v *= -0.18; }
        }
        if (Math.abs(alvo - p) < 0.004 && Math.abs(v) < 0.4) { p = alvo; v = 0; }
        this.pos[i] = p;
        this.vel[i] = v;
      }
      const falta = this.altaAlvo[i] - this.alta[i];
      if (falta) {
        mexendo = true;
        this.alta[i] = Math.abs(falta) < 0.003 ? this.altaAlvo[i] : this.alta[i] + falta * (1 - Math.exp(-dt * 9));
      }
      this.curso.value[i] = p * TECLA.curso - this.alta[i];
    }
    return mexendo;
  }
}

// ---------- ajuda para as formas ----------

function arredondado(f, x0, y0, x1, y1, r) {
  f.moveTo(x0 + r, y0);
  f.lineTo(x1 - r, y0); f.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0);
  f.lineTo(x1, y1 - r); f.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2);
  f.lineTo(x0 + r, y1); f.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI);
  f.lineTo(x0, y0 + r); f.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5);
  return f;
}

function poligono(pontos, raios) {
  const f = new Shape();
  const n = pontos.length;
  pontos.forEach((p, i) => {
    const a = pontos[(i + n - 1) % n], b = pontos[(i + 1) % n];
    const ate = (q, r) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + (q[0] - p[0]) * r / l, p[1] + (q[1] - p[1]) * r / l]; };
    const e = ate(a, raios[i]), s = ate(b, raios[i]);
    if (i) f.lineTo(...e); else f.moveTo(...e);
    if (raios[i]) f.quadraticCurveTo(...p, ...s);
  });
  f.closePath();
  return f;
}

/** Botão giratório torneado: saia serrilhada e topo levemente fundo. */
function botaoTorneado() {
  const perfil = [[0.4, 0], [0.396, 0.03], [0.37, 0.265], [0.36, 0.3], [0.336, 0.318], [0.308, 0.314], [0.272, 0.298], [0.18, 0.289], [0, 0.286]];
  const g = new LatheGeometry(perfil.map(p => new Vector2(...p)), 168);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
    if (r < 0.355) continue;
    const k = 1 + 0.036 * Math.cos(Math.atan2(z, x) * 28);
    p.setX(i, x * k);
    p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return g.rotateX(Math.PI / 2);
}

/** Contorno de um polígono de cantos retos, recuado por lado e com cantos redondos. Sempre o mesmo número de pontos. */
function contornar(poli, recuo, raio, seg, meios) {
  const n = poli.length;
  const dir = poli.map((p, i) => { const q = poli[(i + 1) % n]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; });
  const cantos = poli.map((p, i) => {
    const d0 = dir[(i + n - 1) % n], d1 = dir[i];
    const n0 = [-d0[1], d0[0]], n1 = [-d1[1], d1[0]];
    const r0 = recuo(n0), r1 = recuo(n1);
    const cx = p[0] + n0[0] * r0 + n1[0] * r1 + (d1[0] - d0[0]) * raio;
    const cz = p[1] + n0[1] * r0 + n1[1] * r1 + (d1[1] - d0[1]) * raio;
    return Array.from({ length: seg + 1 }, (_, k) => {
      const a = k / seg * Math.PI / 2;
      return [cx - d1[0] * raio * Math.cos(a) + d0[0] * raio * Math.sin(a), cz - d1[1] * raio * Math.cos(a) + d0[1] * raio * Math.sin(a)];
    });
  });
  return cantos.flatMap((c, i) => {
    const a = c.at(-1), b = cantos[(i + 1) % n][0];
    return [...c, ...Array.from({ length: meios }, (_, k) => { const f = (k + 1) / (meios + 1); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; })];
  });
}

const PERFIS = {
  comum: { topo: { lado: 0.125, tras: 0.075, frente: 0.175 }, canto: 0.13, quina: 0.065 },
  regua: { topo: { lado: 0.075, tras: 0.075, frente: 0.13 }, canto: 0.07, quina: 0.05 },
  borracha: { topo: { lado: 0.06, tras: 0.05, frente: 0.09 }, canto: 0.16, quina: 0.11 },
};

/** Junta todas as tampas numa malha só: um desenho por quadro, e o curso de cada tecla vai por uniforme. */
class Malha {
  constructor() { Object.assign(this, { pos: [], cor: [], tecla: [], face: [], frente: [], alto: [], idx: [] }); }

  ponto(x, y, z, cor, tecla, face, frente, alto) {
    this.pos.push(x, y, z);
    this.cor.push(cor.r, cor.g, cor.b);
    this.tecla.push(tecla);
    this.face.push(...face);
    this.frente.push(...frente);
    this.alto.push(alto);
    return this.tecla.length - 1;
  }

  tampa(t, i, [cx, cz], cor, ret, retFrente) {
    const fila = FILEIRA[t.fileira];
    const H = fila.topo - TECLA.base;
    const perfil = PERFIS[t.tipo] ?? PERFIS.comum;
    const [a, b] = [t.w / 2, t.h / 2];
    const poli = t.forma === 'iso' ? [[-a, -b], [a, -b], [a, b], [-a + 0.25, b], [-a + 0.25, 0], [-a, 0]] : [[-a, -b], [a, -b], [a, b], [-a, b]];
    const eixo = t.forma === 'iso' ? [0.12, -0.2] : [0, -0.04];
    const larga = t.w > 1.6;
    const cavado = t.tipo === 'regua' ? -0.03 : t.tipo === 'borracha' ? -0.035 : 0.05;
    const topo = (x, z) => H - fila.inclina * (z - eixo[1]) + cavado * ((larga ? 0 : ((x - eixo[0]) / 0.37) ** 2) + ((z - eixo[1]) / (t.h / 2 - 0.12)) ** 2) * 0.62;
    const { quina } = perfil;
    const lado = (f, extra = 0) => ([nx, nz]) => { const alvo = nx ? perfil.topo.lado : nz > 0 ? perfil.topo.tras : perfil.topo.frente; return 0.03 + (alvo - 0.03) * f + extra; };
    const aneis = [];
    for (const f of [0, 0.34, 0.68, 1]) aneis.push(contornar(poli, lado(f ** 1.12), 0.07 + (perfil.canto - 0.07) * f, 4, 3).map(([x, z]) => [x, f * (topo(x, z) - quina), z]));
    for (const g of [0.3, 0.62, 1]) {
      const an = g * Math.PI / 2;
      aneis.push(contornar(poli, lado(1, quina * (1 - Math.cos(an))), Math.max(0.03, perfil.canto - quina * (1 - Math.cos(an)) * 0.8), 4, 3).map(([x, z]) => [x, topo(x, z) - quina * (1 - Math.sin(an)), z]));
    }
    const borda = aneis.at(-1);
    for (const f of [0.14, 0.34, 0.56, 0.78]) aneis.push(borda.map(([x, , z]) => { const nx = x + (eixo[0] - x) * f, nz = z + (eixo[1] - z) * f; return [nx, topo(nx, nz), nz]; }));

    const face = (x, y, z) => [ret.x + (x / t.w + 0.5) * ret.w, ret.y + (z / t.h + 0.5) * ret.h, x / FRENTE.w + 0.5, (H - 0.05 - y) / FRENTE.h];
    const por = (x, y, z) => this.ponto(cx + x, TECLA.base + y, cz + z, cor, i, face(x, y, z), retFrente, y / H);
    const primeiro = aneis.map(anel => anel.map(p => por(...p))[0]);
    const n = borda.length;
    for (let j = 0; j < aneis.length - 1; j++) {
      for (let k = 0; k < n; k++) {
        const [p, q] = [primeiro[j] + k, primeiro[j] + (k + 1) % n];
        const [r, s] = [primeiro[j + 1] + k, primeiro[j + 1] + (k + 1) % n];
        this.idx.push(p, r, q, q, r, s);
      }
    }
    const meio = por(eixo[0], topo(...eixo), eixo[1]);
    const u = primeiro.at(-1);
    for (let k = 0; k < n; k++) this.idx.push(u + k, meio, u + (k + 1) % n);

    if (t.letra === 'F' || t.letra === 'J') this.bloco(cx, TECLA.base + topo(0, 0.2) + 0.012, cz + 0.2, 0.13, 0.03, 0.022, cor, i, 1); // marca de tato
  }

  haste(i, [cx, cz]) { this.bloco(cx, 0.02, cz, 0.19, 0.5, 0.19, new Color('#0e1312'), i, 1); }

  bloco(cx, cy, cz, a, b, c, cor, tecla, alto) {
    const lados = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]], [[0, 1, 0], [0, 0, -1], [-1, 0, 0]]];
    for (const [n, v, u] of lados) {
      const base = this.tecla.length;
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = [0, 1, 2].map(k => n[k] + u[k] * -su + v[k] * sv);
        this.ponto(cx + p[0] * a, cy + p[1] * b, cz + p[2] * c, cor, tecla, [0, 0, -1, -1], [-0.25, 0, 0, 0], alto);
      }
      this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  geometria() {
    const g = new BufferGeometry();
    const por = (nome, dados, n) => g.setAttribute(nome, new Float32BufferAttribute(dados, n));
    por('position', this.pos, 3); por('color', this.cor, 3); por('aTecla', this.tecla, 1);
    por('aFace', this.face, 4); por('aFrente', this.frente, 4); por('aAlto', this.alto, 1);
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}

// ---------- texturas ----------

function tela2d(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function texturaDe(canvas) {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.flipY = false;
  t.premultiplyAlpha = true;
  return t;
}

/** Tudo que vem impresso nas teclas, num atlas só. */
function desenharAtlas(d, cores) {
  const [canvas, g] = tela2d(LADO, LADO);
  let x = 8, y = 8, linha = 0;
  const lugar = (w, h) => {
    if (x + w > LADO - 4) { x = 8; y += linha + VAO; linha = 0; }
    const p = { x, y };
    x += w + VAO;
    linha = Math.max(linha, h);
    return p;
  };
  const retangulos = d.teclas.map(t => {
    const w = t.w * PX, h = t.h * PX;
    const p = lugar(w, h);
    g.save();
    g.translate(p.x, p.y);
    legendar(g, t, w, h, cores);
    g.restore();
    return { x: p.x / LADO, y: p.y / LADO, w: w / LADO, h: h / LADO };
  });
  const frentes = d.teclas.map(t => {
    if (t.tipo === 'regua' || t.tipo === 'borracha') return [-1, 0, 0, 0]; // a arte cobre a peça inteira
    if (!t.letra) return [-0.25, 0, 0, 0];
    const w = FRENTE.w * PX, h = FRENTE.h * PX;
    const p = lugar(w, h);
    g.fillStyle = tintaSobre(corDaTecla(t, cores, LETRAS), cores);
    g.globalAlpha = 0.86;
    g.font = `700 ${PX * 0.185}px Placa, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillText(LETRAS[t.letra].leitura, p.x + w / 2, p.y + h * 0.47);
    g.globalAlpha = 1;
    return [p.x / LADO, p.y / LADO, 0, 0];
  });
  return { textura: texturaDe(canvas), retangulos, frentes };
}

function legendar(g, t, w, h, cores) {
  const fonte = u => { g.font = `700 ${u * PX}px Placa, sans-serif`; };
  g.fillStyle = tintaSobre(corDaTecla(t, cores, LETRAS), cores);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const c = w / 2;
  if (t.letra) {
    fonte(0.55);
    g.scale(1, 1.1); // compensa o achatamento da perspectiva
    g.fillText(t.nome, c, h * 0.645 / 1.1);
  } else if (t.tipo === 'regua') {
    regua(g, w, h, cores);
  } else if (t.tipo === 'borracha') {
    borracha(g, w, h, t.w, cores);
  } else if (t.tipo === 'mod') {
    fonte(t.w < 1.2 ? 0.2 : 0.23);
    g.textAlign = 'left';
    if (t.id === 'Enter') {
      const topo = t.forma === 'iso' ? 0.26 * h : 0.44 * h;
      if (t.w > 1.2) seta(g, w * 0.5, topo, PX * 0.34);
      else { g.textAlign = 'center'; g.fillText('Enter', c, h * 0.53); }
    } else g.fillText(t.nome, PX * 0.22, h * 0.53);
  } else if (t.cima) {
    fonte(0.31);
    g.fillText(t.cima, c, h * 0.4);
    g.fillText(t.nome, c, h * 0.745);
  } else {
    fonte(0.46);
    g.fillText(t.nome, c, h * 0.6);
  }
}

function seta(g, x, y, l) {
  g.strokeStyle = g.fillStyle;
  g.lineWidth = PX * 0.055;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(x + l * 0.7, y - l * 0.55); g.lineTo(x + l * 0.7, y + l * 0.3); g.lineTo(x - l * 0.7, y + l * 0.3);
  g.moveTo(x - l * 0.3, y - l * 0.08); g.lineTo(x - l * 0.7, y + l * 0.3); g.lineTo(x - l * 0.3, y + l * 0.68);
  g.stroke();
}

/** A barra de espaço é uma régua de madeira. Um centímetro dela é um centímetro num teclado de verdade (1 u = 19,05 mm). */
function regua(g, w, h, cores) {
  g.fillStyle = cores.madeira;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 46; i++) {
    const y = (i * 61.8) % h;
    g.strokeStyle = i % 3 ? 'rgba(120,70,20,.10)' : 'rgba(255,240,205,.16)';
    g.lineWidth = 1 + (i * 7) % 3;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(w * 0.3, y + Math.sin(i) * 9, w * 0.6, y - Math.cos(i * 2) * 11, w, y + Math.sin(i * 3) * 6);
    g.stroke();
  }
  g.fillStyle = g.strokeStyle = cores.tinta;
  const cm = PX / 1.905;
  const margem = PX * 0.16;
  const total = Math.floor((w - margem * 2) / cm);
  const x0 = (w - total * cm) / 2;
  g.font = `700 ${PX * 0.2}px Placa, sans-serif`;
  g.textAlign = 'center';
  for (let mm = 0; mm <= total * 10; mm++) {
    const x = x0 + mm * cm / 10;
    const cheio = mm % 10 === 0, meio = mm % 5 === 0;
    g.lineWidth = cheio ? 3.4 : 2;
    g.beginPath();
    g.moveTo(x, h * 0.115);
    g.lineTo(x, h * (cheio ? 0.36 : meio ? 0.3 : 0.23));
    g.stroke();
    if (cheio) g.fillText(mm / 10, x, h * 0.58);
  }
}

/** A tecla de apagar é a borracha de duas cores do estojo. */
function borracha(g, w, h, largura, cores) {
  g.fillStyle = cores['borracha-b'];
  g.fillRect(0, 0, w, h);
  const corte = w * (largura < 1.5 ? 0.6 : 0.64);
  g.fillStyle = cores['borracha-a'];
  g.beginPath();
  g.moveTo(0, 0); g.lineTo(corte + h * 0.12, 0); g.lineTo(corte - h * 0.12, h); g.lineTo(0, h);
  g.fill();
  g.fillStyle = cores.giz;
  g.font = `700 ${PX * 0.27}px Placa, sans-serif`;
  g.textAlign = 'center';
  if (largura > 1.5) {
    g.fillText('apagar', corte / 2 + PX * 0.03, h * 0.555);
    g.fillText('←', (corte + w) / 2, h * 0.555);
  } else g.fillText('←', corte / 2 + PX * 0.02, h * 0.56);
}

function gravar(m, cores) {
  const k = 160;
  const [c, g] = tela2d(3 * k, 2.4 * k);
  g.fillStyle = cores.giz;
  g.textAlign = 'center';
  g.font = `700 ${0.26 * k}px Placa, sans-serif`;
  g.strokeStyle = cores.giz;
  g.lineCap = 'round';
  for (const b of m.botoes) {
    const x = (b.x - m.painelX + 1.5) * k, y = (1.2 - m.botaoB) * k;
    g.fillText(b.id, x, y + 0.8 * k);
    for (let i = 0; i <= 10; i++) { // escala de 0 a 10
      const a = (i / 10 - 0.5) * 4.712, ate = i % 5 ? 0.53 : 0.565;
      g.lineWidth = (i % 5 ? 0.02 : 0.03) * k;
      g.beginPath();
      g.moveTo(x + Math.sin(a) * 0.49 * k, y - Math.cos(a) * 0.49 * k);
      g.lineTo(x + Math.sin(a) * ate * k, y - Math.cos(a) * ate * k);
      g.stroke();
    }
  }
  g.font = `700 ${0.42 * k}px Placa, sans-serif`;
  g.fillText('alphabet', 1.5 * k, 2.12 * k);
  const t = texturaDe(c);
  t.flipY = true;
  t.premultiplyAlpha = false;
  return t;
}

/** Estúdio que aparece nos reflexos: janela grande atrás, rebatedor quente e a mesa colorindo por baixo. */
function estudio(renderer, cores) {
  const cena = new Scene();
  const placa = (cor, forca, w, h, x, y, z) => {
    const p = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(cor).multiplyScalar(forca), side: DoubleSide }));
    p.position.set(x, y, z);
    p.lookAt(0, 0, 0);
    cena.add(p);
  };
  cena.add(new Mesh(new SphereGeometry(50, 24, 12), new MeshBasicMaterial({ color: '#a9a498', side: BackSide })));
  placa('#f3cf86', 0.6, 90, 90, 0, -9, 0.01); // a mesa, menos amarela que a de verdade para não sujar o verde
  placa('#ffffff', 7, 24, 13, -13, 19, -13);
  placa('#ffeccd', 2.4, 10, 16, 21, 11, 4);
  placa('#e6efff', 1.5, 30, 7, 0, 17, 19);
  const gerador = new PMREMGenerator(renderer);
  const { texture } = gerador.fromScene(cena, 0.035);
  gerador.dispose();
  return texture;
}
