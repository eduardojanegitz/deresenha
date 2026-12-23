/**
 * Temas valendo agora. `choice` é o que a pessoa escolheu, ou `null` enquanto ela não mexeu.
 * A lista de temas pode mudar no meio (o conteúdo do painel chega depois do embutido): a escolha
 * continua, sem os temas que deixaram de existir; se não sobrar nenhum, valem todos.
 */
export function activeThemes(all: string[], choice: string[] | null): string[] {
  if (!choice) return all;
  const kept = choice.filter((id) => all.includes(id));
  return kept.length ? kept : all;
}

/** Nova escolha depois de tocar num tema. O último marcado não sai: esse toque não conta como escolha. */
export function toggleTheme(all: string[], choice: string[] | null, id: string): string[] | null {
  const current = activeThemes(all, choice);
  if (!current.includes(id)) return [...current, id];
  return current.length === 1 ? choice : current.filter((x) => x !== id);
}
