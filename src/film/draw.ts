import { joinNames } from "@/engine/core";
import { DRAW_H, DRAW_W, PALETTE, WIDTHS, type Stroke } from "@/engine/draw";
import type { FilmPerson } from "./moments";
import type { FilmScene, FilmTimeline } from "./script";

/** Desenha o Filme da noite num canvas vertical, quadro a quadro, a partir do tempo em segundos. */
export const FILM_W = 720;
export const FILM_H = 1280;

export interface FilmAssets {
  logo: HTMLImageElement | null;
  faces: Map<string, HTMLImageElement>;
  display: string;
  ui: string;
}
export const faceKey = (p: Pick<FilmPerson, "piece" | "accessory">) => `${p.piece}:${p.accessory ?? ""}`;

const INK = "#14241e";
const GEMA = "#ffc23d";
/** Fundo e cor do texto de cada cena, em rodízio. */
const SKINS = [
  { bg: "#ff6f91", fg: INK },
  { bg: "#ffc23d", fg: INK },
  { bg: "#6ec1ff", fg: INK },
  { bg: "#b7a4ff", fg: INK },
  { bg: "#43c59e", fg: INK },
];
/** Fundo que não pode aparecer atrás de cada boneco, porque é da cor dele. */
const OWN: Partial<Record<FilmPerson["piece"], string>> = { bolota: "#ff6f91", tijolo: "#ffc23d", meialua: "#6ec1ff", pino: "#b7a4ff", capsula: "#43c59e" };

/** Cor de cada cena: em rodízio, sem repetir a anterior nem esconder o boneco. */
export function skinsFor(scenes: readonly FilmScene[]) {
  let k = -1;
  return scenes.map((s) => {
    if (s.kind === "intro" || s.kind === "podium" || s.kind === "outro") return NIGHT;
    k = (k + 1) % SKINS.length;
    if ("who" in s && SKINS[k]!.bg === OWN[s.who.piece]) k = (k + 1) % SKINS.length;
    return SKINS[k]!;
  });
}

const NIGHT = { bg: "#0b3b2e", fg: "#ffffff" };
const CONFETTI = ["#ffc23d", "#ff6f91", "#6ec1ff", "#43c59e", "#b7a4ff"];

type G = CanvasRenderingContext2D;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const out = (v: number) => 1 - (1 - clamp(v)) ** 3;
/** Entra passando um pouco do tamanho e volta. */
const pop = (v: number) => {
  const x = clamp(v);
  return x === 0 ? 0 : 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;
};

function lines(g: G, text: string, max: number): string[] {
  const res: string[] = [];
  let cur = "";
  const push = (w: string) => {
    if (cur && g.measureText(`${cur} ${w}`).width > max) {
      res.push(cur);
      cur = w;
    } else cur = cur ? `${cur} ${w}` : w;
  };
  for (const word of text.split(/\s+/)) {
    // Palavra que sozinha não cabe ("kkkkkkkk…"): quebra em pedaços.
    let rest = word;
    while (g.measureText(rest).width > max && rest.length > 1) {
      let n = rest.length - 1;
      while (n > 1 && g.measureText(rest.slice(0, n)).width > max) n--;
      if (cur) res.push(cur);
      cur = "";
      res.push(rest.slice(0, n));
      rest = rest.slice(n);
    }
    push(rest);
  }
  if (cur) res.push(cur);
  return res;
}

/** Texto centralizado que diminui até caber em `h`. `y` é o meio do bloco. */
function block(g: G, a: FilmAssets, text: string, y: number, o: { size: number; h: number; w?: number; x?: number; color: string; weight?: number; ui?: boolean }) {
  const w = o.w ?? FILM_W - 120;
  let size = o.size;
  let ls: string[] = [];
  for (; size >= 24; size -= 3) {
    g.font = `${o.weight ?? 900} ${size}px ${o.ui ? a.ui : a.display}`;
    ls = lines(g, text, w);
    if (ls.length * size * 1.14 <= o.h) break;
  }
  const lh = size * 1.14;
  g.fillStyle = o.color;
  g.textAlign = "center";
  g.textBaseline = "middle";
  ls.forEach((l, i) => g.fillText(l, o.x ?? FILM_W / 2, y + (i - (ls.length - 1) / 2) * lh));
}

/** Boneco com os pés em (x, y). `s` é o tamanho do corpo. */
function face(g: G, a: FilmAssets, p: Pick<FilmPerson, "piece" | "accessory">, x: number, y: number, s: number, t: number, scale = 1) {
  const img = a.faces.get(faceKey(p));
  if (!img || scale <= 0) return;
  const hop = Math.abs(Math.sin(t * Math.PI * 2)) * s * 0.07;
  g.save();
  g.translate(x, y - hop);
  g.scale(scale, scale);
  g.rotate(Math.sin(t * Math.PI) * 0.05);
  // A foto do boneco tem folga em volta para chapéu e coroa (ver FACE_BOX no Filme.tsx).
  const k = s / 64;
  g.drawImage(img, -40 * k, -84 * k, 80 * k, 92 * k);
  g.restore();
}

function card(g: G, x: number, y: number, w: number, h: number, r: number, color = "#ffffff") {
  g.fillStyle = "rgba(20,36,30,.2)";
  g.beginPath();
  g.roundRect(x, y + 12, w, h, r);
  g.fill();
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}

/** Desenho da turma sendo refeito: `k` vai de 0 (vazio) a 1 (completo). */
function drawing(g: G, strokes: readonly Stroke[], x: number, y: number, w: number, k: number) {
  const h = (w * DRAW_H) / DRAW_W;
  card(g, x, y, w, h, 34);
  g.save();
  g.beginPath();
  g.roundRect(x, y, w, h, 34);
  g.clip();
  g.translate(x, y);
  g.scale(w / DRAW_W, w / DRAW_W);
  g.lineCap = "round";
  g.lineJoin = "round";
  const total = strokes.reduce((n, s) => n + s.p.length / 2, 0);
  let left = Math.ceil(total * clamp(k));
  for (const s of strokes) {
    if (left <= 0) break;
    const n = Math.min(left, s.p.length / 2);
    left -= n;
    g.strokeStyle = PALETTE[s.c] ?? INK;
    g.lineWidth = WIDTHS[s.w] ?? 6;
    g.beginPath();
    g.moveTo(s.p[0]!, s.p[1]!);
    if (n === 1) g.lineTo(s.p[0]! + 0.1, s.p[1]!);
    for (let i = 1; i < n; i++) g.lineTo(s.p[i * 2]!, s.p[i * 2 + 1]!);
    g.stroke();
  }
  g.restore();
}

function tag(g: G, a: FilmAssets, text: string, y: number, k: number) {
  g.save();
  g.translate(FILM_W / 2, y);
  g.scale(pop(k), pop(k));
  g.rotate(-0.03);
  g.font = `800 34px ${a.display}`;
  const w = Math.min(FILM_W - 80, g.measureText(text).width + 60);
  g.fillStyle = INK;
  g.beginPath();
  g.roundRect(-w / 2, -34, w, 68, 34);
  g.fill();
  g.fillStyle = GEMA;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 0, 2, w - 40);
  g.restore();
}

function confetti(g: G, t: number) {
  for (let i = 0; i < 46; i++) {
    const speed = 260 + ((i * 53) % 240);
    const y = ((t * speed + i * 97) % (FILM_H + 120)) - 60;
    g.save();
    g.translate((i * 137.5) % FILM_W, y);
    g.rotate(t * (i % 2 ? 4 : -4) + i);
    g.fillStyle = CONFETTI[i % CONFETTI.length]!;
    g.fillRect(-12, -6, 24, 12);
    g.restore();
  }
}

function crowd(g: G, a: FilmAssets, people: readonly FilmPerson[], y: number, t: number) {
  const list = people.slice(0, 12);
  const perRow = list.length > 6 ? Math.ceil(list.length / 2) : list.length;
  const size = Math.min(130, (FILM_W - 100) / Math.max(1, perRow) - 14);
  list.forEach((p, i) => {
    const row = Math.floor(i / perRow);
    const inRow = Math.min(perRow, list.length - row * perRow);
    const x = FILM_W / 2 + ((i % perRow) - (inRow - 1) / 2) * (size + 14);
    face(g, a, p, x, y + row * (size + 50), size, t + i * 0.13, pop((t - 0.4 - i * 0.08) / 0.35));
  });
}

const votes = (n: number) => `${n} ${n === 1 ? "voto" : "votos"}`;

function paint(g: G, a: FilmAssets, s: FilmScene, t: number, dur: number, skin: { bg: string; fg: string }) {
  const mid = FILM_W / 2;
  g.fillStyle = skin.bg;
  g.fillRect(0, 0, FILM_W, FILM_H);
  const zoom = pop(t / 0.4);
  const scaled = (y: number, k: number, fn: () => void) => {
    g.save();
    g.translate(mid, y);
    g.scale(k, k);
    g.translate(-mid, -y);
    fn();
    g.restore();
  };
  switch (s.kind) {
    case "intro":
      // O título já nasce inteiro: o primeiro quadro é a capa do vídeo nos aplicativos.
      scaled(400, 1 + 0.06 * (1 - out(t / 0.5)), () => {
        block(g, a, "O filme da noite", 340, { size: 116, h: 280, color: GEMA });
        block(g, a, s.title, 560, { size: 50, h: 120, color: "#fff", weight: 800 });
        block(g, a, s.date, 650, { size: 32, h: 40, color: "#a9c7ba", weight: 600, ui: true });
      });
      crowd(g, a, s.people, 920, t);
      return;
    case "numbers":
      scaled(380, zoom, () => {
        block(g, a, String(s.matches), 330, { size: 260, h: 300, color: skin.fg });
        block(g, a, s.matches === 1 ? "partida" : "partidas", 500, { size: 64, h: 80, color: skin.fg });
      });
      scaled(820, pop((t - 0.5) / 0.4), () => {
        block(g, a, String(s.people), 780, { size: 260, h: 300, color: skin.fg });
        block(g, a, "pessoas na resenha", 950, { size: 58, h: 80, color: skin.fg });
      });
      return;
    case "drawing":
      tag(g, a, `${s.who.name} desenhou`, 190, t / 0.35);
      drawing(g, s.strokes, 50, 270, 620, (t - 0.2) / (dur * 0.5));
      scaled(870, pop((t - dur * 0.52) / 0.3), () => block(g, a, `Era “${s.word}”`, 860, { size: 74, h: 170, color: skin.fg }));
      if (t > dur * 0.62) block(g, a, s.guess ? `Teve quem chutou “${s.guess}”` : s.solved === 0 ? "Ninguém acertou" : "E ainda acertaram!", 1000, { size: 36, h: 90, color: skin.fg, weight: 600, ui: true });
      face(g, a, s.who, mid, 1210, 130, t);
      return;
    case "phone":
      tag(g, a, "Telefone sem fio", 140, t / 0.35);
      block(g, a, `“${s.from}”`, 270, { size: 48, h: 150, color: skin.fg, weight: 800 });
      drawing(g, s.strokes, 90, 370, 540, (t - 0.3) / (dur * 0.42));
      scaled(960, pop((t - dur * 0.5) / 0.3), () => {
        block(g, a, "virou", 830, { size: 36, h: 44, color: skin.fg, weight: 600, ui: true });
        block(g, a, `“${s.to}”`, 960, { size: 62, h: 210, color: skin.fg });
      });
      face(g, a, s.who, mid, 1220, 110, t);
      return;
    case "quote":
      tag(g, a, "A mais votada", 170, t / 0.35);
      block(g, a, s.prompt.replace(/_+\.*/g, "…"), 310, { size: 42, h: 170, color: skin.fg, weight: 700, ui: true });
      scaled(630, pop((t - 0.5) / 0.4), () => {
        card(g, 50, 440, 620, 380, 44);
        block(g, a, s.text, 632, { size: 76, h: 320, w: 540, color: INK });
      });
      if (t > 1) block(g, a, `${s.who.name}, com ${votes(s.votes)}`, 1240, { size: 40, h: 50, color: skin.fg, weight: 800 });
      face(g, a, s.who, mid, 1160, 220, t, pop((t - 0.9) / 0.35));
      return;
    case "answer":
      tag(g, a, s.tag, 170, t / 0.35);
      block(g, a, s.prompt, 310, { size: 52, h: 170, color: skin.fg, weight: 800 });
      scaled(630, pop((t - 0.5) / 0.4), () => {
        card(g, 50, 440, 620, 380, 44);
        block(g, a, s.text, 632, { size: 84, h: 320, w: 540, color: INK });
      });
      if (t > 1) block(g, a, `${s.who.name}, ${s.foot}`, 1240, { size: 40, h: 50, color: skin.fg, weight: 800 });
      face(g, a, s.who, mid, 1160, 220, t, pop((t - 0.9) / 0.35));
      return;
    case "title":
      block(g, a, s.text, 300, { size: 66, h: 360, color: skin.fg });
      face(g, a, s.who, mid, 960, 330, t, pop((t - 0.9) / 0.4));
      scaled(1080, pop((t - 1.1) / 0.35), () => {
        block(g, a, s.who.name, 1070, { size: 96, h: 110, color: skin.fg });
        block(g, a, votes(s.votes), 1165, { size: 40, h: 50, color: skin.fg, weight: 700, ui: true });
      });
      return;
    case "mission":
      tag(g, a, s.caughtBy ? "Missão descoberta" : "Missão cumprida", 170, t / 0.35);
      scaled(460, zoom, () => {
        card(g, 50, 270, 620, 380, 44, "#fff");
        block(g, a, s.text, 462, { size: 62, h: 320, w: 540, color: INK });
      });
      face(g, a, s.who, mid, 1000, 270, t, pop((t - 0.5) / 0.4));
      block(g, a, s.caughtBy ? `${s.caughtBy} descobriu a missão de ${s.who.name}` : `${s.who.name} fez isso e ninguém percebeu`, 1120, { size: 48, h: 160, color: skin.fg, weight: 800 });
      return;
    case "line":
      tag(g, a, s.game, 300, t / 0.35);
      scaled(660, zoom, () => block(g, a, s.text, 660, { size: 76, h: 560, color: skin.fg }));
      return;
    case "podium": {
      const top = s.rows.filter((r) => r.position === 1);
      confetti(g, t);
      scaled(200, zoom, () => block(g, a, "E a coroa vai para…", 180, { size: 78, h: 190, color: GEMA }));
      const size = top.length > 2 ? 150 : top.length === 2 ? 220 : 320;
      top.slice(0, 4).forEach((r, i, all) => face(g, a, { ...r, accessory: "coroa" }, mid + (i - (all.length - 1) / 2) * (size + 14), 690, size, t + i * 0.2, pop((t - 0.5) / 0.4)));
      scaled(790, pop((t - 0.8) / 0.35), () => {
        block(g, a, joinNames(top.map((r) => r.name)), 780, { size: 86, h: 130, color: "#fff" });
        block(g, a, `${top[0]?.score ?? 0} ${top[0]?.score === 1 ? "medalha" : "medalhas"}`, 875, { size: 38, h: 46, color: "#a9c7ba", weight: 700, ui: true });
      });
      s.rows
        .filter((r) => r.position > 1)
        .slice(0, 3)
        .forEach((r, i) => {
          const k = out((t - 1.2 - i * 0.15) / 0.35);
          if (k <= 0) return;
          g.save();
          g.globalAlpha = k;
          const y = 940 + i * 98;
          g.fillStyle = "#114a3a";
          g.beginPath();
          g.roundRect(80, y, FILM_W - 160, 84, 28);
          g.fill();
          face(g, a, r, 150, y + 74, 56, 0);
          g.fillStyle = "#fff";
          g.textBaseline = "middle";
          g.textAlign = "left";
          g.font = `800 38px ${a.display}`;
          g.fillText(`${r.position}º  ${r.name}`, 205, y + 44, 320);
          g.textAlign = "right";
          g.fillText(String(r.score), FILM_W - 115, y + 44);
          g.restore();
        });
      return;
    }
    case "outro":
      if (a.logo) scaled(500, zoom, () => {
        const w = 380;
        const h = (w * a.logo!.height) / a.logo!.width;
        g.drawImage(a.logo!, mid - w / 2, 500 - h / 2, w, h);
      });
      block(g, a, "DeResenha", 760, { size: 92, h: 110, color: "#fff" });
      block(g, a, s.host, 860, { size: 36, h: 46, color: GEMA, weight: 700, ui: true });
      return;
  }
}

const WIPE = 0.28;

export function drawFilm(g: G, a: FilmAssets, line: FilmTimeline, time: number) {
  const t = Math.min(Math.max(0, time), line.total - 0.001);
  const i = Math.max(0, line.scenes.findIndex((s) => t < s.end));
  const skins = skinsFor(line.scenes.map((s) => s.scene));
  const draw = (k: number, at: number) => {
    const s = line.scenes[k]!;
    paint(g, a, s.scene, at - s.start, s.end - s.start, skins[k]!);
  };
  const since = t - line.scenes[i]!.start;
  if (i > 0 && since < WIPE) {
    // A cena nova sobe por cima da anterior, parada no último quadro.
    draw(i - 1, line.scenes[i - 1]!.end - 0.001);
    g.save();
    g.translate(0, FILM_H * (1 - out(since / WIPE)));
    draw(i, t);
    g.restore();
  } else draw(i, t);
}
