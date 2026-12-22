import { drawFilm, FILM_H, FILM_W, type FilmAssets } from "./draw";
import { renderMusic } from "./music";
import type { FilmTimeline } from "./script";

/** MP4 primeiro: é o que WhatsApp e Instagram aceitam sem reclamar. */
const TYPES = ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4;codecs=avc1,mp4a", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];

export const canRecord = () => typeof MediaRecorder !== "undefined" && typeof HTMLCanvasElement !== "undefined" && "captureStream" in HTMLCanvasElement.prototype && typeof AudioContext !== "undefined";

export interface Recording {
  done: Promise<Blob | null>;
  cancel: () => void;
}

/**
 * Passa o filme no canvas e grava ao mesmo tempo (leva a duração do vídeo). `ac` precisa nascer
 * no toque do botão, senão o iPhone não libera o som. Se a pessoa sair da tela, tudo pausa:
 * o navegador congela a página e o vídeo sairia com um buraco.
 */
export function recordFilm(canvas: HTMLCanvasElement, ac: AudioContext, line: FilmTimeline, assets: FilmAssets, o: { silent: boolean; onProgress: (k: number) => void }): Recording {
  let cancelled = false;
  let stop = () => {};
  const run = async (): Promise<Blob | null> => {
    const g = canvas.getContext("2d");
    if (!g) throw new Error("canvas");
    canvas.width = FILM_W;
    canvas.height = FILM_H;
    drawFilm(g, assets, line, 0);
    const music = await renderMusic(line);
    if (cancelled) return null;
    const out = ac.createMediaStreamDestination();
    const src = ac.createBufferSource();
    src.buffer = music;
    src.connect(out);
    if (!o.silent) src.connect(ac.destination);
    const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...out.stream.getAudioTracks()]);
    const type = TYPES.find((m) => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 5_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    return new Promise((resolve, reject) => {
      let t = 0;
      let last = performance.now();
      const visible = () => document.visibilityState === "visible";
      const onVisible = () => {
        last = performance.now();
        if (visible()) {
          void ac.resume();
          if (rec.state === "paused") rec.resume();
        } else {
          void ac.suspend();
          if (rec.state === "recording") rec.pause();
        }
      };
      const tick = window.setInterval(() => {
        const now = performance.now();
        if (visible()) t += (now - last) / 1000;
        last = now;
        drawFilm(g, assets, line, t);
        o.onProgress(Math.min(1, t / line.total));
        if (t >= line.total) stop();
      }, 1000 / 30);
      stop = () => {
        window.clearInterval(tick);
        document.removeEventListener("visibilitychange", onVisible);
        if (rec.state !== "inactive") rec.stop();
      };
      rec.onstop = () => {
        stream.getTracks().forEach((x) => x.stop());
        try {
          src.stop();
        } catch {}
        resolve(cancelled || chunks.length === 0 ? null : new Blob(chunks, { type: rec.mimeType || "video/webm" }));
      };
      rec.onerror = () => {
        stop();
        reject(new Error("recorder"));
      };
      document.addEventListener("visibilitychange", onVisible);
      rec.start(1000);
      src.start();
    });
  };
  const done = run().finally(() => void ac.close().catch(() => {}));
  return {
    done,
    cancel: () => {
      cancelled = true;
      stop();
    },
  };
}
