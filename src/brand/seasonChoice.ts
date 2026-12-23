import { CLASSIC_THEME_COLOR, pickSeason, SEASON_OFF, SEASON_STORAGE_KEY, SEASONS } from "./seasons";

/** "auto" segue a data; as outras escolhas são o id de um tema ou "nenhum" (o visual clássico). */
export const SEASON_AUTO = "auto";

export function readSeasonChoice(): string {
  try {
    const v = localStorage.getItem(SEASON_STORAGE_KEY);
    if (v && (v === SEASON_OFF || SEASONS.some((s) => s.id === v))) return v;
  } catch {}
  return SEASON_AUTO;
}

/** O tema que uma escolha mostra hoje. "auto" segue a variável de ambiente e, sem ela, a data. */
export function seasonFor(choice: string, date = new Date()): string | null {
  const forced = choice === SEASON_AUTO ? process.env.NEXT_PUBLIC_SEASON || null : choice;
  return pickSeason(SEASONS, date.getMonth() + 1, date.getDate(), forced);
}

/** Guarda a escolha e troca o visual na hora, sem recarregar (no meio de uma sala, por exemplo). */
export function chooseSeason(choice: string) {
  try {
    if (choice === SEASON_AUTO) localStorage.removeItem(SEASON_STORAGE_KEY);
    else localStorage.setItem(SEASON_STORAGE_KEY, choice);
  } catch {}
  const id = seasonFor(choice);
  const html = document.documentElement;
  if (id) html.setAttribute("data-season", id);
  else html.removeAttribute("data-season");
  const color = SEASONS.find((s) => s.id === id)?.themeColor ?? CLASSIC_THEME_COLOR;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", color));
}
