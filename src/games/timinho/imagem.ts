import { TIMINHO, type Adversario } from "@/content/timinho";
import { photo } from "@/ui/svgPhoto";
import { A, L, ponto } from "./Gramado";

/**
 * A capa do jornal, 1080 × 1920: manchete, time em campo, os sete placares e a pior jogada.
 * Desenhada no próprio aparelho. Manchete e placares são grandes para dar para ler na miniatura.
 */
export const IMG_W = 1080;
export const IMG_H = 1920;
const TINTA = "#14241e";
const PAPEL = "#fff6df";

export interface Capa {
  manchete: string;
  pior: string;
  olho: boolean;
  time: { nome: string; u: number; v: number; el: HTMLElement }[];
  gramado: SVGSVGElement;
  /** Sete casas: nulo quando a campanha acabou antes. */
  jogos: { rotulo: string; adversario: Adversario; placar: string | null; penaltis: string | null; resultado: "vitoria" | "empate" | "derrota" | null }[];
  data: string;
  /** Endereço do convite da turma. Só vem se a pessoa escolher pôr. */
  link?: string;
}
type G = CanvasRenderingContext2D;

function quebra(g: G, texto: string, max: number): string[] {
  const linhas: string[] = [];
  let atual = "";
  for (const inteira of texto.split(/\s+/)) {
    let palavra = inteira;
    // Palavra maior que a linha ("kkkkkk…"): corta em pedaços.
    while (g.measureText(palavra).width > max && palavra.length > 1) {
      let n = palavra.length - 1;
      while (n > 1 && g.measureText(palavra.slice(0, n)).width > max) n--;
      if (atual) linhas.push(atual);
      atual = "";
      linhas.push(palavra.slice(0, n));
      palavra = palavra.slice(n);
    }
    if (atual && g.measureText(`${atual} ${palavra}`).width > max) {
      linhas.push(atual);
      atual = palavra;
    } else atual = atual ? `${atual} ${palavra}` : palavra;
  }
  if (atual) linhas.push(atual);
  return linhas;
}

/** A maior letra que cabe na caixa. Devolve onde o texto acabou. */
function bloco(g: G, texto: string, o: { x: number; y: number; w: number; h: number; max: number; min: number; fonte: (px: number) => string; cor: string; entre?: number; meio?: boolean }) {
  const entre = o.entre ?? 1.08;
  let t = o.max;
  let linhas: string[] = [];
  for (; t >= o.min; t -= 3) {
    g.font = o.fonte(t);
    linhas = quebra(g, texto, o.w);
    if (linhas.length * t * entre <= o.h) break;
  }
  g.fillStyle = o.cor;
  g.textBaseline = "middle";
  g.textAlign = o.meio ? "center" : "left";
  const alto = linhas.length * t * entre;
  const y0 = o.y + (o.h - alto) / 2;
  linhas.forEach((l, i) => g.fillText(l, o.meio ? o.x + o.w / 2 : o.x, y0 + (i + 0.5) * t * entre));
}
function caixa(g: G, x: number, y: number, w: number, h: number, r: number, cor: string, sombra?: string) {
  if (sombra) {
    g.fillStyle = sombra;
    g.beginPath();
    g.roundRect(x, y + 9, w, h, r);
    g.fill();
  }
  g.fillStyle = cor;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}

export async function desenharCapa(c: Capa): Promise<HTMLCanvasElement> {
  const css = getComputedStyle(document.documentElement);
  const display = css.getPropertyValue("--font-rounded").trim() || "sans-serif";
  const ui = css.getPropertyValue("--font-onest").trim() || "sans-serif";
  // O canvas não espera a fonte carregar.
  await Promise.all([...[800, 900].map((p) => document.fonts.load(`${p} 40px ${display}`, "Aá")), ...[600, 700].map((p) => document.fonts.load(`${p} 40px ${ui}`, "Aá"))]).catch(() => {});
  const forte = (px: number) => `900 ${px}px ${display}`;
  const texto = (px: number) => `600 ${px}px ${ui}`;

  const tela = document.createElement("canvas");
  tela.width = IMG_W;
  tela.height = IMG_H;
  const g = tela.getContext("2d")!;
  g.fillStyle = PAPEL;
  g.fillRect(0, 0, IMG_W, IMG_H);
  const M = 60;

  // Cabeçalho do jornal.
  g.fillStyle = TINTA;
  g.textBaseline = "middle";
  g.textAlign = "center";
  g.font = forte(58);
  g.fillText("Diário do Feltro", IMG_W / 2, 84);
  g.fillRect(M, 134, IMG_W - 2 * M, 6);
  g.font = texto(30);
  g.textAlign = "left";
  g.fillText(c.data, M, 168);
  g.textAlign = "right";
  g.fillText(c.olho ? "★ Time montado no olho" : TIMINHO.tagline, IMG_W - M, 168);
  g.fillRect(M, 194, IMG_W - 2 * M, 3);

  bloco(g, c.manchete, { x: M, y: 214, w: IMG_W - 2 * M, h: 412, max: 132, min: 56, fonte: forte, cor: TINTA, entre: 1.02 });

  // A foto: a mesma mesa da montagem.
  const [fx, fy, fw] = [M + 6, 648, IMG_W - 2 * M - 12];
  const e = fw / L;
  const campo = await photo(c.gramado, `-14 -4 ${L + 28} ${A + 18}`, e);
  if (campo) g.drawImage(campo, fx - 14 * e, fy - 4 * e, (L + 28) * e, (A + 18) * e);
  for (const p of [...c.time].sort((a, b) => a.v - b.v)) {
    const [x, y] = ponto(p.u, p.v);
    const s = 74 * (0.84 + p.v * 0.2) * e;
    const [cx, cy] = [fx + x * e, fy + y * e];
    const topo = cy - s * 0.78;
    const [tampo, ...camadas] = [...p.el.querySelectorAll("svg")];
    const base = tampo && (await photo(tampo, "0 0 100 42", 6));
    if (base) g.drawImage(base, cx - s * 0.64, topo + s * 1.17 - s * 0.512, s * 1.28, s * 0.5376);
    for (const svg of camadas) {
      const img = await photo(svg, "-16 -26 96 96", 6);
      if (img) g.drawImage(img, cx - s * 0.75, topo - (26 / 64) * s, s * 1.5, s * 1.5);
    }
    g.font = forte(34);
    g.textAlign = "center";
    const nome = p.nome.length > 14 ? `${p.nome.slice(0, 13)}…` : p.nome;
    const w = g.measureText(nome).width + 36;
    caixa(g, cx - w / 2, topo + s * 1.1, w, 48, 24, TINTA);
    g.fillStyle = "#fff";
    g.fillText(nome, cx, topo + s * 1.1 + 25);
  }

  // Os sete placares.
  const n = c.jogos.length;
  const vao = 12;
  const cw = (IMG_W - 2 * M - vao * (n - 1)) / n;
  const COR = { vitoria: "#43c59e", empate: "#ffc23d", derrota: "#ff6f91" } as const;
  const LETRA = { vitoria: "Vitória", empate: "Empate", derrota: "Derrota" } as const;
  c.jogos.forEach((j, i) => {
    const x = M + i * (cw + vao);
    const y = 1546;
    caixa(g, x, y, cw, 150, 22, j.resultado ? COR[j.resultado] : "#eadfc3", j.resultado ? "rgba(20,36,30,.28)" : undefined);
    g.fillStyle = TINTA;
    g.textAlign = "center";
    g.globalAlpha = j.resultado ? 1 : 0.5;
    g.font = `700 24px ${ui}`;
    g.fillText(j.rotulo, x + cw / 2, y + 28, cw - 10);
    g.font = forte(j.placar && j.placar.length > 3 ? 46 : 60);
    g.fillText(j.placar ?? "–", x + cw / 2, y + 78, cw - 8);
    g.font = `700 24px ${ui}`;
    g.fillText(j.penaltis ? `pên. ${j.penaltis}` : j.resultado ? LETRA[j.resultado] : "", x + cw / 2, y + 126, cw - 10);
    g.globalAlpha = 1;
  });

  // A pior jogada.
  g.font = forte(34);
  g.textAlign = "left";
  g.fillStyle = "#b3372f";
  g.fillText("A pior jogada", M, 1742);
  bloco(g, `“${c.pior}”`, { x: M, y: 1764, w: IMG_W - 2 * M, h: 96, max: 40, min: 26, fonte: texto, cor: TINTA, entre: 1.16 });
  g.font = `700 26px ${ui}`;
  g.textAlign = "center";
  g.fillStyle = "#6b5a35";
  if (c.link) {
    g.font = `700 30px ${ui}`;
    g.fillStyle = TINTA;
    g.fillText(`Entre na turma: ${c.link}`, IMG_W / 2, 1888, IMG_W - 2 * M);
  } else g.fillText(`${TIMINHO.name}, no DeResenha`, IMG_W / 2, 1890);
  return tela;
}
