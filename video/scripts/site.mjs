// Prepara o vídeo para colocar num site: node scripts/site.mjs (depois de "npm run render").
// Grava em out/site/: o MP4 leve (720p, começa a tocar antes de baixar tudo), a capa e as legendas pt e en.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const SAIDA = join(RAIZ, "out/site");
const ORIGEM = join(RAIZ, "out/deresenha-lancamento.mp4");
const CAPA_EM = "6.6"; // letreiro aberto com o elenco embaixo
mkdirSync(SAIDA, { recursive: true });

const ler = (f) => JSON.parse(readFileSync(join(RAIZ, "src", f), "utf8"));
const FALAS = ler("narracao.json");
const DURACAO = ler("narracao-duracao.json");
const INGLES = ler("legendas-en.json");

const hora = (q) => new Date((q / 60) * 1000).toISOString().slice(11, 23);
function legenda(texto) {
  const blocos = FALAS.map((n, i) => {
    const t = texto(n);
    if (!t) throw new Error(`Falta a legenda da fala ${n.id}`);
    // A legenda fica mais um pouco na tela, sem encostar na fala seguinte.
    const fim = Math.min(n.inicio + DURACAO[n.id] + 24, (FALAS[i + 1]?.inicio ?? Infinity) - 2);
    return `${hora(n.inicio)} --> ${hora(fim)}\n${t}`;
  });
  return `WEBVTT\n\n${blocos.join("\n\n")}\n`;
}
writeFileSync(join(SAIDA, "deresenha-video.pt.vtt"), legenda((n) => n.texto));
writeFileSync(join(SAIDA, "deresenha-video.en.vtt"), legenda((n) => INGLES[n.id]));

const ffmpeg = (...args) =>
  execFileSync(process.execPath, [join(RAIZ, "node_modules/@remotion/cli/remotion-cli.js"), "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", ...args], { cwd: RAIZ, stdio: "inherit" });
ffmpeg("-i", ORIGEM, "-vf", "scale=1280:720:flags=lanczos", "-r", "30", "-c:v", "libx264", "-preset", "slow", "-crf", "24", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", join(SAIDA, "deresenha-video.mp4"));
ffmpeg("-ss", CAPA_EM, "-i", ORIGEM, "-frames:v", "1", "-vf", "scale=1280:720:flags=lanczos", "-q:v", "3", join(SAIDA, "deresenha-video.jpg"));

for (const f of ["deresenha-video.mp4", "deresenha-video.jpg", "deresenha-video.pt.vtt", "deresenha-video.en.vtt"]) console.log(`${f}: ${(statSync(join(SAIDA, f)).size / 1024).toFixed(0)} KB`);
