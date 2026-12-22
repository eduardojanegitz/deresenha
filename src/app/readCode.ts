/** Quem cola o link inteiro do convite também entra: fica só o código do fim. */
export const readCode = (text: string) => {
  const link = /\/(?:sala|tv)\/([a-z0-9]{4})(?![a-z0-9])/i.exec(text);
  return (link?.[1] ?? text.replace(/[^a-z0-9]/gi, "").slice(0, 4)).toUpperCase();
};
