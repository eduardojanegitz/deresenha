import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Permite rodar um build de verificação sem tocar na pasta do servidor de desenvolvimento.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  // Versão publicada, para saber em qual delas um erro aconteceu.
  env: { NEXT_PUBLIC_VERSION: (process.env.VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 7) },
  // As fontes da prévia do convite são lidas do disco: sem isto elas não vão para a Vercel.
  outputFileTracingIncludes: { "/sala/*/opengraph-image": ["./src/brand/fontes/*.ttf"], "/turma/convite/*/opengraph-image": ["./src/brand/fontes/*.ttf"] },
};

export default nextConfig;
