/**
 * A física de brinquedo da partida: botões que levam peteleco, deslizam no feltro e se trombam.
 * Não conhece tela nem React. O resultado do jogo já vem pronto; aqui só se encena.
 *
 * Medidas em unidades do desenho (a largura do campo são 400): x vai de 0 a `LARGO` e y de 0
 * (gol deles, no fundo) a `COMPRIDO` (nosso gol, perto de quem olha). z é a altura do pulo.
 */
export const LARGO = 294;
export const COMPRIDO = 412;
const RAIO = 23;
/** O campo é visto inclinado: na vertical, as peças parecem mais perto do que estão. */
const ACHATA = 1.5;
/** Atrito do feltro: quanto maior, mais curto o deslize. */
const ATRITO = 4.4;

export interface Disco {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  /** Inclinação extra, em graus (empilhado, arrastando o pé). */
  torto: number;
  casa: { x: number; y: number };
  /** Preso: não bate em ninguém (empilhado, pulando). */
  preso: boolean;
  /** Fora do jogo: nem aparece. */
  fora: boolean;
}
interface Ida {
  de: { x: number; y: number; z: number };
  para: { x: number; y: number; z: number };
  t: number;
  dur: number;
  arco: number;
  fim?: () => void;
}
export const px = (u: number, v: number) => ({ x: u * LARGO, y: v * COMPRIDO });

export class Fisica {
  discos: Disco[];
  bola = { x: LARGO / 2, y: COMPRIDO / 2, z: 0, gira: 0, some: true };
  /** 1 é o tempo normal; menos que isso, câmera lenta. */
  lento = 1;
  camera = { zoom: 1, x: 0.5, y: 0.5 };
  private olhar = { zoom: 1, x: 0.5, y: 0.5 };
  /** Rede de cima e de baixo: quanto está esticada e onde a bola bateu (0 a 1). */
  redes = [
    { puxa: 0, v: 0, onde: 0.5 },
    { puxa: 0, v: 0, onde: 0.5 },
  ];
  private idaBola: Ida | null = null;
  private pulos = new Map<number, Ida>();
  private agenda: { t: number; f: () => void }[] = [];
  private t = 0;
  /** Avisa que duas peças se bateram (0 a 1 de força). */
  aoBater: (forca: number) => void = () => {};

  constructor(casas: readonly (readonly [number, number])[]) {
    this.discos = casas.map(([u, v]) => {
      const casa = px(u, v);
      return { ...casa, z: 0, vx: 0, vy: 0, torto: 0, casa, preso: false, fora: false };
    });
  }

  /** Marca algo para daqui a `s` segundos. */
  em(s: number, f: () => void) {
    this.agenda.push({ t: this.t + s, f });
  }
  limpa() {
    this.agenda = [];
    this.lento = 1;
    this.olhar = { zoom: 1, x: 0.5, y: 0.5 };
  }
  olha(zoom: number, u = 0.5, v = 0.5) {
    this.olhar = { zoom, x: u, y: v };
  }

  /** Peteleco: sai rápido e o feltro freia exatamente no alvo, se ninguém estiver no caminho. */
  peteleco(i: number, x: number, y: number) {
    const d = this.discos[i]!;
    d.vx = (x - d.x) * ATRITO;
    d.vy = (y - d.y) * ATRITO;
  }
  /** Pulo em arco até um lugar, que pode ser em cima dos outros. */
  pula(i: number, x: number, y: number, z: number, dur: number, arco = 40, torto = 0) {
    const d = this.discos[i]!;
    d.preso = true;
    d.vx = d.vy = 0;
    this.pulos.set(i, { de: { x: d.x, y: d.y, z: d.z }, para: { x, y, z }, t: 0, dur, arco, fim: () => (d.torto = torto) });
  }
  pulinho(i: number, alto = 18, dur = 0.34) {
    const d = this.discos[i]!;
    if (d.fora || this.pulos.has(i)) return;
    this.pula(i, d.x, d.y, d.z, dur, alto, d.torto);
  }
  /** Todo mundo volta para o seu lugar. */
  arruma(quais = this.discos.map((_, i) => i)) {
    for (const i of quais) {
      const d = this.discos[i]!;
      if (d.fora) continue;
      this.pulos.delete(i);
      if (d.z > 1) {
        this.pula(i, d.casa.x, d.casa.y, 0, 0.42, 26);
        this.em(0.43, () => (d.preso = false));
      } else {
        d.preso = false;
        d.z = 0;
        if (Math.hypot(d.x - d.casa.x, d.y - d.casa.y) > 7) this.peteleco(i, d.casa.x, d.casa.y);
      }
      d.torto = 0;
    }
  }
  chuta(x: number, y: number, dur: number, { arco = 0, z = 0, fim }: { arco?: number; z?: number; fim?: () => void } = {}) {
    this.bola.some = false;
    this.idaBola = { de: { x: this.bola.x, y: this.bola.y, z: this.bola.z }, para: { x, y, z }, t: 0, dur, arco, fim };
  }
  poeBola(x: number, y: number) {
    this.idaBola = null;
    Object.assign(this.bola, { x, y, z: 0, some: false });
  }
  estica(rede: 0 | 1, onde: number) {
    const r = this.redes[rede]!;
    r.onde = onde;
    r.v = 260;
  }

  passo(dt: number) {
    this.t += dt;
    // Pode marcar coisa nova enquanto roda: por isso uma de cada vez, na ordem.
    for (;;) {
      let k = -1;
      this.agenda.forEach((a, i) => a.t <= this.t && (k < 0 || a.t < this.agenda[k]!.t) && (k = i));
      if (k < 0) break;
      this.agenda.splice(k, 1)[0]!.f();
    }
    const d = dt * this.lento;
    const freia = Math.exp(-ATRITO * d);
    const anda = (1 - freia) / ATRITO;
    for (const p of this.discos) {
      p.x += p.vx * anda;
      p.y += p.vy * anda;
      p.vx *= freia;
      p.vy *= freia;
    }
    this.trombadas();
    for (const [i, p] of this.pulos) {
      const disco = this.discos[i]!;
      if (this.voa(p, dt, disco)) {
        this.pulos.delete(i);
        if (disco.z === 0) disco.preso = false;
        p.fim?.();
      }
    }
    const antes = this.bola.x + this.bola.y;
    const ida = this.idaBola;
    if (ida && this.voa(ida, dt, this.bola)) {
      if (this.idaBola === ida) this.idaBola = null;
      ida.fim?.();
    }
    this.bola.gira += (this.bola.x + this.bola.y - antes) * 5;
    for (const r of this.redes) {
      // Mola: estica, volta e balança um pouco.
      r.v += (-240 * r.puxa - 9 * r.v) * dt;
      r.puxa += r.v * dt;
    }
    const segue = 1 - Math.exp(-7 * dt);
    this.camera.zoom += (this.olhar.zoom - this.camera.zoom) * segue;
    this.camera.x += (this.olhar.x - this.camera.x) * segue;
    this.camera.y += (this.olhar.y - this.camera.y) * segue;
  }

  private voa(p: Ida, dt: number, alvo: { x: number; y: number; z: number }) {
    p.t += dt;
    const k = Math.min(1, p.t / p.dur);
    alvo.x = p.de.x + (p.para.x - p.de.x) * k;
    alvo.y = p.de.y + (p.para.y - p.de.y) * k;
    alvo.z = p.de.z + (p.para.z - p.de.z) * k + 4 * p.arco * k * (1 - k);
    return k >= 1;
  }

  private trombadas() {
    const n = this.discos.length;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const [a, b] = [this.discos[i]!, this.discos[j]!];
        if (a.fora || b.fora || a.preso || b.preso) continue;
        const dx = b.x - a.x;
        const dy = (b.y - a.y) * ACHATA;
        const dist = Math.hypot(dx, dy);
        if (dist >= RAIO * 2) continue;
        // Uma em cima da outra: separa para o lado.
        const [nx, ny] = dist < 0.01 ? [1, 0] : [dx / dist, dy / dist];
        const entra = (RAIO * 2 - dist) / 2;
        a.x -= nx * entra;
        a.y -= (ny * entra) / ACHATA;
        b.x += nx * entra;
        b.y += (ny * entra) / ACHATA;
        const vem = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (vem <= 0) continue;
        const troca = vem * 0.9;
        a.vx -= troca * nx;
        a.vy -= troca * ny;
        b.vx += troca * nx;
        b.vy += troca * ny;
        if (vem > 90) this.aoBater(Math.min(1, vem / 700));
      }
  }
}
