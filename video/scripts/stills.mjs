// Renderiza quadros soltos para revisão: node scripts/stills.mjs 30 120 2400 ...
// Grava em out/stills/q<quadro>.jpg (meia resolução).
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import { mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const quadros = process.argv.slice(2).map(Number);
const escala = Number(process.env.ESCALA ?? 0.5);
const serveUrl = await bundle({ entryPoint: join(RAIZ, "src/index.ts") });
const composition = await selectComposition({ serveUrl, id: "Lancamento", inputProps: {} });
mkdirSync(join(RAIZ, "out/stills"), { recursive: true });
for (const frame of quadros) {
  await renderStill({ composition, serveUrl, frame, output: join(RAIZ, `out/stills/q${frame}.jpg`), imageFormat: "jpeg", jpegQuality: 80, scale: escala });
  console.log("q" + frame);
}
