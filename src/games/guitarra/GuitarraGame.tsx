"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CLASSICS } from "@/content/guitarra-classicos";
import { SONG_NAMES } from "@/content/sala-ritmo";
import { encodeNotes, guitarMult, songChart, type GuitarLevel, type GuitarPlaylist, type GuitarSong } from "@/engine/guitarra";
import { EndActions, MatchFrame, SetupShell } from "@/ui/frame";
import { ChipGroup, ErrorNote, useTone } from "@/ui/play";
import { DjMode, type DjSource } from "./DjMode";
import { hostAudio, playSong, prepareSong, setSpeakerDelay, songPosition, songReact, speakerDelay, stopSong } from "./host";
import { DelayControl, LEVEL_NAME, TrackView, useGuitarTrack, type Stats } from "./Track";

/* Duelo de guitarra sozinho: uma pessoa, um aparelho, as mesmas músicas da sala
   (riffs da casa, clássicos ou arquivos do próprio aparelho) e recorde por música. */

const COUNTDOWN_MS = 3500;
const LEVELS: { value: GuitarLevel; label: string }[] = [
  { value: "facil", label: "Fácil" },
  { value: "medio", label: "Médio" },
  { value: "dificil", label: "Pesado" },
];
const MODES: { value: SoloConfig["mode"]; label: string }[] = [
  { value: "notas", label: "Tocar as notas" },
  { value: "dj", label: "Mesa de DJ 🎧" },
];
type SoloPlaylist = GuitarPlaylist | "desafio";
const PLAYLISTS: { value: SoloPlaylist; label: string }[] = [
  { value: "desafio", label: "Desafio do dia 📅" },
  { value: "classicos", label: "Clássicos no rock" },
  { value: "riffs", label: "Riffs da casa" },
  { value: "minha", label: "Sua música" },
];

/* ---------- recorde por música ---------- */

const recordKey = (song: GuitarSong, level: GuitarLevel) => (song.kind === "riff" ? null : `deresenha:recorde:guitarra:${level}:${song.kind === "classico" ? song.classic : `minha:${song.name}`}`);
function readRecord(key: string | null): number | null {
  if (!key) return null;
  try {
    const v = localStorage.getItem(key);
    return v ? Number(v) : null;
  } catch {
    return null;
  }
}
function saveRecord(key: string | null, score: number): boolean {
  const old = readRecord(key);
  if (!key || (old !== null && score <= old) || score <= 0) return false;
  try {
    localStorage.setItem(key, String(score));
  } catch {
    return false;
  }
  return true;
}

/* ---------- desafio do dia: a mesma música para todo mundo, trocando à meia-noite ---------- */

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export function dailySong(day: string): GuitarSong {
  let h = 2166136261;
  for (const c of day) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  h >>>= 0;
  const songSeed = (h % 2_000_000_000) + 1;
  // Dois em cada três dias é um clássico; no outro, um riff da casa.
  if (h % 3 !== 0) {
    const c = CLASSICS[songSeed % CLASSICS.length]!;
    return { seed: songSeed, name: c.name, kind: "classico", classic: c.id, credit: c.credit };
  }
  return { seed: songSeed, name: SONG_NAMES[songSeed % SONG_NAMES.length]!, kind: "riff" };
}
const DAYS_KEY = "deresenha:desafio:dias";
function markDay(day: string): number {
  let days: string[] = [];
  try {
    days = JSON.parse(localStorage.getItem(DAYS_KEY) ?? "[]") as string[];
    if (!days.includes(day)) days = [...days, day].slice(-60);
    localStorage.setItem(DAYS_KEY, JSON.stringify(days));
  } catch {
    /* sem armazenamento: sequência de 1 dia */
  }
  // Dias seguidos até hoje.
  let streak = 0;
  const d = new Date(`${day}T12:00:00`);
  for (;;) {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (!days.includes(k) && !(streak === 0 && k === day)) break;
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

const accuracy = (st: Stats) => (st.hits + st.misses > 0 ? Math.round((st.hits / (st.hits + st.misses)) * 100) : 0);
const shuffled = <T,>(list: readonly T[]) => [...list].map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
const seed = () => 1 + Math.floor(Math.random() * 2_000_000_000);
/** Quanto a pessoa costuma tocar depois (ou antes) da nota: mediana dos acertos. */
const timingOf = (offsets: number[]) => {
  if (offsets.length < 12) return 0;
  const o = [...offsets].sort((a, b) => a - b);
  return Math.round(o[Math.floor(o.length / 2)]!);
};

/* ---------- preparação ---------- */

interface SoloConfig {
  /** Tocar as notas (o jogo) ou a Mesa de DJ (mixar livre). */
  mode: "notas" | "dj";
  /** Na mesa: a batida pronta ou um arquivo do aparelho. */
  djMusic: "demo" | "arquivo";
  playlist: SoloPlaylist;
  level: GuitarLevel;
  rounds: number;
  files: File[];
  /** 1 = sozinho, 2 = duo no mesmo aparelho. */
  players: 1 | 2;
}

export function GuitarraGame() {
  const [config, setConfig] = useState<SoloConfig>({ mode: "notas", djMusic: "demo", playlist: "classicos", level: "medio", rounds: 3, files: [], players: 1 });
  const [key, setKey] = useState<number | null>(null);
  const djSource = useMemo<DjSource>(() => ({ files: config.djMusic === "arquivo" ? config.files.slice(0, 2) : [] }), [config.djMusic, config.files]);
  if (key !== null && config.mode === "dj") return <DjMode key={key} source={djSource} onExit={() => setKey(null)} />;
  if (key !== null) return <GuitarSolo key={key} config={config} onRematch={() => setKey(Date.now())} onSetup={() => setKey(null)} />;
  const dj = config.mode === "dj";
  const mine = dj ? config.djMusic === "arquivo" : config.playlist === "minha";
  const filePicker = (
    <div className="grid gap-3">
      <p className="text-[16px]">
        {dj ? "Escolha até duas músicas do aparelho (MP3, M4A, WAV): uma em cada disco. Com uma só, a outra fica com uma batida pronta." : "Escolha uma ou mais músicas do aparelho (MP3, M4A, WAV)."} O jogo ouve a música e acha as batidas ali mesmo: o arquivo não sai do seu aparelho.
      </p>
      <label className="btn btn-ghost cursor-pointer">
        {config.files.length ? "Trocar as músicas" : "Escolher músicas do aparelho"}
        <input
          type="file"
          accept="audio/*"
          multiple
          className="sr-only"
          onChange={(e) => {
            hostAudio();
            const files = Array.from(e.target.files ?? []);
            if (files.length) setConfig((c) => ({ ...c, files }));
            e.target.value = "";
          }}
        />
      </label>
      {config.files.length > 0 && (
        <ol className="grid gap-1 text-[15px]">
          {(dj ? config.files.slice(0, 2) : config.files).map((f, i) => (
            <li key={`${i}-${f.name}`} className="truncate">
              {dj ? (i === 0 ? "💿 A:" : "💿 B:") : `${i + 1}.`} {f.name}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
  if (dj)
    return (
      <SetupShell
        title="Mesa de DJ"
        subtitle="Você é o DJ: duas músicas, uma em cada disco. Junte as batidas com o SYNC, passe de uma para a outra no crossfader, corte o grave, marque pontos, faça scratch, loops, eco e o DROP. A galera de bonecos reage a cada jogada, e na batida vale o dobro."
        canStart={!mine || config.files.length > 0}
        hint="Escolha as músicas do aparelho."
        onStart={() => {
          hostAudio(); // o toque libera o som no navegador
          setKey(Date.now());
        }}
        startLabel="Abrir a mesa"
      >
        <ChipGroup label="Modo" options={MODES} value={[config.mode]} onToggle={(mode) => setConfig((c) => ({ ...c, mode }))} />
        <ChipGroup
          label="Música"
          options={[
            { value: "demo", label: "Batidas prontas" },
            { value: "arquivo", label: "Do meu aparelho" },
          ]}
          value={[config.djMusic]}
          onToggle={(djMusic) => setConfig((c) => ({ ...c, djMusic }))}
        />
        {mine && filePicker}
        <p className="muted text-[15px]">Dica: ligue o celular numa caixa de som. Dá para gravar o set e mandar para a turma.</p>
      </SetupShell>
    );
  return (
    <SetupShell
      title="Duelo de guitarra"
      subtitle="As notas descem pela pista: toque a trilha da mesma cor (ou aperte D, F, J e K) quando elas passarem pela linha. Acertos seguidos multiplicam os pontos."
      canStart={!mine || config.files.length > 0}
      hint="Escolha pelo menos uma música do aparelho."
      onStart={() => {
        if (mine) hostAudio(); // o toque libera o som no navegador
        setKey(Date.now());
      }}
      startLabel={config.players === 2 ? "Jogar em dupla" : config.playlist === "desafio" ? "Jogar o desafio" : "Jogar sozinho"}
    >
      <ChipGroup label="Modo" options={MODES} value={[config.mode]} onToggle={(mode) => setConfig((c) => ({ ...c, mode }))} />
      <ChipGroup label="Repertório" options={PLAYLISTS} value={[config.playlist]} onToggle={(playlist) => setConfig((c) => ({ ...c, playlist }))} />
      <ChipGroup label="Dificuldade" options={LEVELS} value={[config.level]} onToggle={(level) => setConfig((c) => ({ ...c, level }))} />
      <ChipGroup
        label="Jogadores"
        options={[
          { value: 1 as const, label: "Sozinho" },
          { value: 2 as const, label: "Duo (2 no mesmo aparelho)" },
        ]}
        value={[config.players]}
        onToggle={(players) => setConfig((c) => ({ ...c, players }))}
      />
      {config.playlist === "desafio" ? (
        <p className="muted text-[15px]">
          Hoje: <b>{dailySong(today()).name}</b>. É a mesma música para todo mundo até a meia-noite: jogue, mande o resultado no grupo e veja quem fez mais.
        </p>
      ) : mine ? (
        filePicker
      ) : (
        <ChipGroup label="Músicas" options={[1, 3, 5].map((v) => ({ value: v, label: `${v}` }))} value={[config.rounds]} onToggle={(rounds) => setConfig((c) => ({ ...c, rounds }))} />
      )}
      {config.players === 2 && <p className="muted text-[15px]">Duo: cada um na sua metade da tela. No computador, um joga com A S D F (Z scratch, X DROP) e o outro com J K L Ç (M scratch, vírgula DROP).</p>}
      {config.playlist === "classicos" && <p className="muted text-[15px]">Melodias de Beethoven, Mozart, Grieg, Bach e cia., com bateria e baixo de rock por baixo.</p>}
      <p className="muted text-[15px]">Com a turma, vira X1 no Modo Sala: quem ganha fica e a plateia joga tomate.</p>
    </SetupShell>
  );
}

/* ---------- partida ---------- */

type Played = { name: string; score: number; acc: number; best: number; perfect: number; record: boolean; score2?: number; acc2?: number };
type Phase = { kind: "prep"; p: number } | { kind: "play"; song: GuitarSong; startAt: number } | { kind: "result"; song: GuitarSong; stats: Stats; record: boolean; timing: number; stats2?: Stats; streak?: number } | { kind: "end" };

function GuitarSolo({ config, onRematch, onSetup }: { config: SoloConfig; onRematch: () => void; onSetup: () => void }) {
  const { level } = config;
  const duo = config.players === 2;
  const daily = config.playlist === "desafio";
  const day = useMemo(() => today(), []);
  // Recorde: por música (sozinho), por dia (desafio); no duo não conta recorde.
  const keyOf = useCallback(
    (song: GuitarSong) => (duo ? null : daily ? `deresenha:desafio:${day}:${level}` : recordKey(song, level)),
    [duo, daily, day, level],
  );
  // As músicas da partida, sorteadas uma vez.
  const list = useMemo<(GuitarSong | File)[]>(() => {
    if (config.playlist === "minha") return config.files;
    if (config.playlist === "desafio") return [dailySong(today())];
    if (config.playlist === "classicos") return shuffled(CLASSICS).slice(0, config.rounds).map((c) => ({ seed: seed(), name: c.name, kind: "classico", classic: c.id, credit: c.credit }));
    return shuffled(SONG_NAMES).slice(0, config.rounds).map((name) => ({ seed: seed(), name, kind: "riff" }));
  }, [config]);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>({ kind: "prep", p: 0 });
  const [played, setPlayed] = useState<Played[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [delay, setDelay] = useState(() => speakerDelay());
  const changeDelay = useCallback((v: number) => {
    const ms = Math.max(0, Math.min(600, Math.round(v)));
    setSpeakerDelay(ms);
    setDelay(ms);
  }, []);
  useTone(phase.kind === "end" ? null : "noite");

  // Prepara a música da vez: arquivo do aparelho precisa ser ouvido antes; as outras já estão prontas.
  useEffect(() => {
    if (phase.kind !== "prep") return;
    const item = list[idx];
    if (!item) return;
    let alive = true;
    if (!(item instanceof File)) {
      setPhase({ kind: "play", song: item, startAt: Date.now() + COUNTDOWN_MS });
      return;
    }
    setError(null);
    void prepareSong(item, level, (p) => alive && setPhase({ kind: "prep", p }))
      .then((a) => {
        if (!alive) return;
        if (a.durationMs < 15_000 || a.notes.length < 8) throw new Error("curta");
        const song: GuitarSong = { seed: seed(), name: a.name, kind: "minha", custom: { key: a.key, notes: encodeNotes(a.notes), durationMs: a.durationMs, bpm: a.bpm, beatOffset: a.beatOffset } };
        const startAt = Date.now() + COUNTDOWN_MS;
        // Sozinho, quem se ajusta ao atraso da caixa é a pista (ela segue o som que se ouve).
        playSong(a.key, startAt, Date.now, a.durationMs, false);
        setPhase({ kind: "play", song, startAt });
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setError(e instanceof Error && e.message === "curta" ? `"${item.name}" é curta demais ou não tem batidas claras. Pulei para a próxima.` : `Não consegui abrir "${item.name}". Pulei para a próxima.`);
        if (idx + 1 < list.length) setIdx((i) => i + 1);
        else setPhase({ kind: "end" });
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, phase.kind === "prep"]);
  useEffect(() => () => stopSong(), []);

  const finish = useCallback(
    (song: GuitarSong, stats: Stats, offsets: number[], stats2?: Stats) => {
      stopSong();
      const record = saveRecord(keyOf(song), stats.score);
      const streak = daily && !duo ? markDay(day) : undefined;
      setPlayed((p) => [...p, { name: song.name, score: stats.score, acc: accuracy(stats), best: stats.best, perfect: stats.perfect, record, score2: stats2?.score, acc2: stats2 ? accuracy(stats2) : undefined }]);
      setPhase({ kind: "result", song, stats, record, timing: duo ? 0 : timingOf(offsets), stats2, streak });
    },
    [keyOf, daily, duo, day],
  );
  const next = () => {
    if (idx + 1 >= list.length) setPhase({ kind: "end" });
    else {
      setIdx(idx + 1);
      setPhase({ kind: "prep", p: 0 });
    }
  };

  const total = played.reduce((a, p) => a + p.score, 0);
  const total2 = played.reduce((a, p) => a + (p.score2 ?? 0), 0);
  const result = useMemo(
    () =>
      phase.kind === "end" && played.length
        ? {
            game: "guitarra",
            gameName: "Duelo de guitarra",
            scored: true,
            unit: "pts",
            players: duo
              ? [
                  { id: "p1", name: "Jogador 1", score: total },
                  { id: "p2", name: "Jogador 2", score: total2 },
                ]
              : [{ id: "eu", name: "Você", score: total }],
          }
        : undefined,
    [phase.kind, played.length, total, total2, duo],
  );
  const [shared, setShared] = useState(false);
  const shareDaily = async () => {
    const p = played[0];
    if (!p) return;
    const [y, m, d] = day.split("-");
    const text = `🎸 Desafio do dia DeResenha (${d}/${m}/${y}, ${LEVEL_NAME[level]}): ${p.score.toLocaleString("pt-BR")} pts, ${p.acc}% de acerto em "${p.name}". Bate essa? ${location.origin}/jogos/guitarra/jogar`;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setShared(true);
      }
    } catch {
      /* cancelou */
    }
  };

  if (phase.kind === "end") {
    return (
      <MatchFrame onExit={onSetup}>
        <div className="grid gap-5">
          <h1 className="text-center">{played.length ? "Fim do show! 🎸" : "Nenhuma música tocou"}</h1>
          {played.length > 0 && duo && (
            <div className="grid grid-cols-2 gap-3 text-center">
              {[total, total2].map((v, i) => (
                <div key={i} className={`rounded-[20px] border-2 p-3 ${(i === 0 ? total >= total2 : total2 >= total) ? "border-[var(--color-gema)]" : "border-[var(--line)]"}`}>
                  <p className="font-display text-[16px] font-extrabold">
                    {(i === 0 ? total > total2 : total2 > total) ? "👑 " : ""}Jogador {i + 1}
                  </p>
                  <p className="num text-[32px] leading-none">{v.toLocaleString("pt-BR")}</p>
                </div>
              ))}
            </div>
          )}
          {played.length > 0 && !duo && <p className="num text-center text-[44px] leading-none">{total.toLocaleString("pt-BR")} pts</p>}
          {daily && !duo && played.length > 0 && (
            <button className="btn btn-gema" onClick={() => void shareDaily()}>
              {shared ? "Copiado! Cole no grupo 📋" : "Mandar o resultado para a turma"}
            </button>
          )}
          <ErrorNote message={error} />
          <ol className="grid gap-2">
            {played.map((p, i) => (
              <li key={i} className="flex items-center gap-3 rounded-[18px] border-2 border-[var(--line)] bg-[var(--card)] px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-[17px] font-extrabold">{p.name}</p>
                  <p className="text-[13px] text-[var(--fg-2)]">
                    {p.score2 !== undefined ? `J1 ${p.acc}% · J2 ${p.acc2}% de acerto` : `${p.acc}% de acerto · maior sequência ${p.best}`}
                    {p.record ? " · 🏆 recorde" : ""}
                  </p>
                </div>
                <p className="num text-[20px]">{p.score2 !== undefined ? `${p.score.toLocaleString("pt-BR")} × ${p.score2.toLocaleString("pt-BR")}` : p.score.toLocaleString("pt-BR")}</p>
              </li>
            ))}
          </ol>
          <EndActions onRematch={onRematch} onSetup={onSetup} result={result} />
        </div>
      </MatchFrame>
    );
  }

  const header = (
    <p className="mb-3 text-center font-display text-[15px] font-extrabold text-white/60">
      {daily ? "📅 Desafio do dia" : `Música ${idx + 1} de ${list.length}`} · {LEVEL_NAME[level]}
      {duo ? " · duo" : ""}
    </p>
  );

  if (phase.kind === "prep") {
    const item = list[idx];
    return (
      <MatchFrame onExit={onSetup}>
        {header}
        <div className="grid justify-items-center gap-3 pt-10 text-center text-white" aria-live="polite">
          <p className="text-[56px]">🎧</p>
          <h1>Ouvindo a música…</h1>
          {item instanceof File && <p className="max-w-full truncate text-white/70">{item.name}</p>}
          <div className="h-2 w-full max-w-[320px] overflow-hidden rounded-full bg-white/15">
            <div className="h-full bg-[var(--color-gema)] transition-[width]" style={{ width: `${Math.round(phase.p * 100)}%` }} />
          </div>
          <ErrorNote message={error} />
        </div>
      </MatchFrame>
    );
  }

  if (phase.kind === "result") {
    const { stats, record, song, timing, stats2, streak } = phase;
    const fix = Math.abs(timing) >= 30 && !(timing < 0 && delay === 0);
    const old = readRecord(keyOf(song));
    if (stats2) {
      const win = stats.score === stats2.score ? 0 : stats.score > stats2.score ? 1 : 2;
      return (
        <MatchFrame onExit={onSetup}>
          {header}
          <div className="grid justify-items-center gap-3 text-center text-white">
            <p className="text-[56px]">{win ? "👑" : "🤝"}</p>
            <h1>{win ? `Jogador ${win} levou!` : "Empate!"}</h1>
            <p className="text-white/70">{song.name}</p>
            <div className="grid w-full grid-cols-2 gap-3">
              {[stats, stats2].map((st, i) => (
                <div key={i} className={`rounded-[20px] border-2 p-3 ${win === i + 1 ? "border-[var(--color-gema)]" : "border-white/15"}`}>
                  <p className="font-display text-[16px] font-extrabold">Jogador {i + 1}</p>
                  <p className="num text-[34px] leading-none">{st.score.toLocaleString("pt-BR")}</p>
                  <p className="text-[13px] text-white/70">
                    {accuracy(st)}% · sequência {st.best}
                  </p>
                </div>
              ))}
            </div>
            <button className="btn btn-gema mt-3 w-full" onClick={next}>
              {idx + 1 >= list.length ? "Ver o resultado" : "Próxima música"}
            </button>
          </div>
        </MatchFrame>
      );
    }
    return (
      <MatchFrame onExit={onSetup}>
        {header}
        <div className="grid justify-items-center gap-3 text-center text-white">
          <p className="text-[56px]">{record ? "🏆" : accuracy(stats) >= 80 ? "🤘" : "🎸"}</p>
          <h1>{song.name}</h1>
          <p className="num text-[48px] leading-none">{stats.score.toLocaleString("pt-BR")}</p>
          <p className="text-[16px] text-white/80">
            {accuracy(stats)}% de acerto · {stats.perfect} perfeitas · maior sequência {stats.best}
          </p>
          {record ? (
            <p className="font-display text-[18px] font-black text-[var(--color-gema)]">{daily ? "Seu melhor no desafio de hoje!" : "Novo recorde nesta música!"}</p>
          ) : old !== null ? (
            <p className="text-white/60">
              {daily ? "Seu melhor hoje" : "Seu recorde nesta música"}: {old.toLocaleString("pt-BR")}
            </p>
          ) : null}
          {streak !== undefined && <p className="font-bold text-white/85">📅 {streak === 1 ? "Primeiro dia da sequência" : `${streak} dias seguidos no desafio 🔥`}</p>}
          {fix && (
            <div className="mt-2 grid w-full gap-2 rounded-[20px] border-2 border-white/15 bg-white/5 p-3">
              <p className="text-[15px] text-white/85">
                Você tocou, em média, <b>{Math.abs(timing)} ms {timing > 0 ? "depois" : "antes"}</b> das notas. Fone ou caixa Bluetooth costumam atrasar o som.
              </p>
              <button
                className="btn btn-ghost"
                onClick={() => {
                  changeDelay(delay + timing);
                  setPhase({ ...phase, timing: 0 });
                }}
              >
                Acertar o tempo ({timing > 0 ? "+" : "−"}
                {Math.abs(timing)} ms)
              </button>
            </div>
          )}
          <button className="btn btn-gema mt-3 w-full" onClick={next}>
            {idx + 1 >= list.length ? "Ver o resultado" : "Próxima música"}
          </button>
        </div>
      </MatchFrame>
    );
  }

  return (
    <MatchFrame onExit={onSetup}>
      {duo ? (
        <DuoStage key={`${idx}-${phase.song.seed}`} song={phase.song} level={level} startAt={phase.startAt} onDone={finish} delay={delay} />
      ) : (
        <SoloStage key={`${idx}-${phase.song.seed}`} song={phase.song} level={level} startAt={phase.startAt} round={idx + 1} total={list.length} onDone={finish} delay={delay} onDelay={changeDelay} recordOf={keyOf} />
      )}
    </MatchFrame>
  );
}

function SoloStage({
  song,
  level,
  startAt,
  round,
  total,
  onDone,
  delay,
  onDelay,
  recordOf,
}: {
  song: GuitarSong;
  level: GuitarLevel;
  startAt: number;
  round: number;
  total: number;
  onDone: (song: GuitarSong, stats: Stats, offsets: number[]) => void;
  delay: number;
  onDelay: (ms: number) => void;
  recordOf: (song: GuitarSong) => string | null;
}) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const chart = useMemo(() => songChart(song, level), [song.seed, level]);
  // Música do aparelho: o relógio é o próprio som (não escorrega se o celular engasgar).
  const mine = song.kind === "minha";
  const songNow = useCallback(() => (mine ? songPosition() : null) ?? Date.now() - startAt, [startAt, mine]);
  const onMiss = useCallback(() => songReact("miss"), []);
  const onScratch = useCallback(() => songReact("scratch"), []);
  const onDrop = useCallback((on: boolean) => songReact(on ? "drop" : "dropOff"), []);
  const track = useGuitarTrack(chart, level, songNow, mine ? { delayMs: delay, onMiss, onScratch, onDrop } : { delayMs: delay });
  const { hud, stats, missPtr, offsets } = track;
  const done = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  // Acabou quando todas as notas foram julgadas (ou a música terminou).
  useEffect(() => {
    const id = window.setInterval(() => {
      if (done.current) return;
      const t = songNow();
      if (missPtr.current >= chart.notes.length || t > chart.durationMs + 400 + delay) {
        done.current = true;
        // Deixa a última nota soar um pouco antes de trocar de tela.
        window.setTimeout(() => onDoneRef.current(song, { ...stats.current }, [...offsets.current]), 900);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [chart, songNow, missPtr, stats, song, offsets, delay]);
  const st = hud.st;
  const mult = guitarMult(st.combo);
  const best = readRecord(recordOf(song));
  const progress = Math.max(0, Math.min(1, hud.t / chart.durationMs));
  return (
    <div className="grid gap-3 text-white">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-display text-[16px] font-extrabold text-white/80">🎸 {song.name}</p>
          <p className="truncate text-[13px] text-white/50">
            {song.credit ? `${song.credit} · ` : ""}Música {round} de {total}
            {best !== null ? ` · recorde ${best.toLocaleString("pt-BR")}` : ""}
          </p>
        </div>
        <div className="text-right">
          <p className="num text-[30px] leading-none">{st.score.toLocaleString("pt-BR")}</p>
          <p className={`font-display text-[14px] font-black whitespace-nowrap ${mult === 4 ? "text-[var(--color-gema)]" : "text-white/60"}`}>{mult === 4 ? "🔥 4x ROCKSTAR" : `${mult}x · ${st.combo} seguidas`}</p>
        </div>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
        <div className="h-full bg-white/60" style={{ width: `${progress * 100}%` }} />
      </div>
      <TrackView track={track} tall="h-[max(300px,calc(100dvh-380px))]" />
      <DelayControl compact value={delay} onChange={onDelay} />
      <p className="text-center text-[14px] text-white/55">
        <span className="hidden md:inline">D F J K tocam · Espaço = scratch · Enter = DROP. </span>
        <span className="md:hidden">Arraste na pista para o scratch. </span>
        Segure as notas compridas e encha a energia para soltar o DROP.
      </p>
    </div>
  );
}

/* ---------- duo: duas pistas, a mesma música, um aparelho ---------- */

const P1_KEYS = { lanes: ["KeyA", "KeyS", "KeyD", "KeyF"], scratch: "KeyZ", drop: "KeyX" };
const P2_KEYS = { lanes: ["KeyJ", "KeyK", "KeyL", "Semicolon"], scratch: "KeyM", drop: "Comma" };

function DuoStage({ song, level, startAt, onDone, delay }: { song: GuitarSong; level: GuitarLevel; startAt: number; onDone: (song: GuitarSong, stats: Stats, offsets: number[], stats2?: Stats) => void; delay: number }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const chart = useMemo(() => songChart(song, level), [song.seed, level]);
  const mine = song.kind === "minha";
  const songNow = useCallback(() => (mine ? songPosition() : null) ?? Date.now() - startAt, [startAt, mine]);
  const t1 = useGuitarTrack(chart, level, songNow, { delayMs: delay, keys: P1_KEYS });
  // Só uma das pistas toca a banda (senão a bateria sai dobrada).
  const t2 = useGuitarTrack(chart, level, songNow, { delayMs: delay, keys: P2_KEYS, noBand: true });
  const done = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  useEffect(() => {
    const id = window.setInterval(() => {
      if (done.current) return;
      const t = songNow();
      const allJudged = t1.missPtr.current >= chart.notes.length && t2.missPtr.current >= chart.notes.length;
      if (allJudged || t > chart.durationMs + 400 + delay) {
        done.current = true;
        window.setTimeout(() => onDoneRef.current(song, { ...t1.stats.current }, [], { ...t2.stats.current }), 900);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [chart, songNow, t1.missPtr, t2.missPtr, t1.stats, t2.stats, song, delay]);
  const s1 = t1.hud.st.score;
  const s2 = t2.hud.st.score;
  return (
    <div className="grid gap-2 text-white">
      <p className="truncate text-center font-display text-[16px] font-extrabold text-white/80">🎸 {song.name}</p>
      <div className="grid grid-cols-2 gap-2">
        {[
          { t: t1, s: s1, other: s2, labels: ["A", "S", "D", "F"], drop: "X", name: "Jogador 1" },
          { t: t2, s: s2, other: s1, labels: ["J", "K", "L", "Ç"], drop: ",", name: "Jogador 2" },
        ].map((p) => (
          <div key={p.name} className="grid min-w-0 gap-1">
            <div className="flex items-baseline justify-between gap-1">
              <p className="truncate font-display text-[14px] font-black">
                {p.s > p.other ? "👑 " : ""}
                {p.name}
              </p>
              <p className="num text-[22px] leading-none">{p.s.toLocaleString("pt-BR")}</p>
            </div>
            <p className="text-[12px] text-white/55">
              {guitarMult(p.t.hud.st.combo)}x · {p.t.hud.st.combo} seguidas
            </p>
            <TrackView track={p.t} tall="h-[max(300px,calc(100dvh-300px))]" keyLabels={p.labels} dropKey={p.drop} />
          </div>
        ))}
      </div>
    </div>
  );
}
