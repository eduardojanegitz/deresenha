/** A última turma aberta neste aparelho, para o atalho da página inicial não precisar perguntar ao servidor. */
const KEY = "deresenha:turma";
export interface Atalho {
  id: string;
  name: string;
}

export function loadAtalho(): Atalho | null {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) ?? "null") as Atalho | null;
    return a && typeof a.id === "string" && typeof a.name === "string" ? a : null;
  } catch {
    return null;
  }
}
export function saveAtalho(a: Atalho) {
  try {
    localStorage.setItem(KEY, JSON.stringify(a));
  } catch {}
}
/** Com `id`, só esquece se for esta turma. */
export function clearAtalho(id?: string) {
  try {
    if (!id || loadAtalho()?.id === id) localStorage.removeItem(KEY);
  } catch {}
}
