/** Contas do painel de uso, a partir das somas por dia. */
export interface UsageRow {
  day: string; // AAAA-MM-DD
  event: string;
  detail: string;
  n: number;
}

export interface GameUse {
  game: string;
  room: number;
  roomEnd: number;
  solo: number;
  soloEnd: number;
}

export const pct = (part: number, total: number) => (total > 0 ? Math.min(100, Math.round((part / total) * 100)) : null);

export function lastDays(today: string, n: number): string[] {
  const end = Date.parse(`${today}T12:00:00Z`);
  return Array.from({ length: n }, (_, i) => new Date(end - (n - 1 - i) * 86_400_000).toISOString().slice(0, 10));
}

export function summarize(rows: UsageRow[], today: string, days: number) {
  const sum = (event: string, detail?: string) => rows.reduce((t, r) => t + (r.event === event && (detail === undefined || r.detail === detail) ? r.n : 0), 0);
  const split = (event: string) => {
    const m = new Map<string, number>();
    for (const r of rows) if (r.event === event) m.set(r.detail, (m.get(r.detail) ?? 0) + r.n);
    return [...m].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n);
  };
  const games = new Map<string, GameUse>();
  const key = { partida: "room", fim: "roomEnd", "abriu-solo": "solo", "fim-solo": "soloEnd" } as const;
  for (const r of rows) {
    const k = key[r.event as keyof typeof key];
    if (!k) continue;
    const g = games.get(r.detail) ?? { game: r.detail, room: 0, roomEnd: 0, solo: 0, soloEnd: 0 };
    g[k] += r.n;
    games.set(r.detail, g);
  }
  return {
    visits: sum("aparelho"),
    back: sum("visita", "voltou"),
    rooms: sum("sala"),
    joins: sum("entrou"),
    matches: sum("partida"),
    finished: sum("fim"),
    byDay: lastDays(today, days).map((day) => ({
      day,
      matches: rows.reduce((t, r) => t + (r.day === day && r.event === "partida" ? r.n : 0), 0),
      visits: rows.reduce((t, r) => t + (r.day === day && r.event === "aparelho" ? r.n : 0), 0),
    })),
    games: [...games.values()].sort((a, b) => b.room + b.solo - (a.room + a.solo)),
    devices: split("aparelho"),
    groups: split("turma"),
    features: split("recurso"),
    turmas: split("bolsa-turma"),
  };
}
