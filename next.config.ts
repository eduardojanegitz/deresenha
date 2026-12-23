import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Permite rodar um build de verificação sem tocar na pasta do servidor de desenvolvimento.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  // As fontes da prévia do convite são lidas do disco: sem isto elas não vão para a Vercel.
  outputFileTracingIncludes: { "/sala/*/opengraph-image": ["./src/brand/fontes/*.ttf"] },
};

export default nextConfig;
