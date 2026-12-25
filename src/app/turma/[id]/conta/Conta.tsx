"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PlayerCard } from "@/app/sala/PlayerCard";
import { Piece } from "@/brand/Piece";
import { leftText } from "@/games/bolsa/util";
import { deviceEndpoint } from "@/rooms/alerts";
import { api } from "@/rooms/client";
import { clearAtalho } from "@/turma/atalho";
import { saveProfile, type Profile } from "@/rooms/profile";
import { useShare, useTurma, type Turma, type TurmaScreenView } from "@/turma/client";
import { ErrorNote, Sheet } from "@/ui/play";
import { Barrado, Loading } from "../../parts";
import { AvisoDiario, useAvisoDaTurma } from "../Aviso";
import { ApagarTurma } from "./ApagarTurma";
import { LinkBox, markSaved } from "../TurmaScreen";

const post = <T,>(path: string, body: unknown = {}) => api<T>(`/api/turmas${path}`, { method: "POST", body: JSON.stringify(body) });
const linkUrl = (secret: string) => `${window.location.origin}/turma/entrar#${secret}`;

/** Ajustes: a conta de quem abriu e, para quem cuida, a turma. */
export function Conta({ id }: { id: string }) {
  const turma = useTurma(id);
  const { view } = turma;
  if (turma.fatal) return <Barrado error={turma.fatal} />;
  if (!view) return <Loading label="Abrindo os ajustes…" />;
  return (
    <div className="mx-auto grid max-w-[560px] gap-8 px-4 pt-4 pb-16">
      <div>
        <h1>Ajustes</h1>
        <Link href={`/turma/${id}`} className="inline-block min-h-11 content-center font-semibold underline underline-offset-4 [overflow-wrap:anywhere]">
          Voltar para {view.name}
        </Link>
      </div>
      <Eu view={view} turma={turma} />
      <Avisos id={id} />
      <MeuLink id={id} />
      <OutroAparelho id={id} />
      {view.owner === view.me && <Cuidar id={id} view={view} turma={turma} />}
      <Sair id={id} view={view} turma={turma} />
    </div>
  );
}

const Section = ({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) => (
  <section id={id} className="grid scroll-mt-20 gap-3 border-t-2 border-[var(--line)] pt-6" aria-label={title}>
    <h2>{title}</h2>
    {children}
  </section>
);

function Eu({ view, turma }: { view: TurmaScreenView; turma: Turma }) {
  const me = view.people.find((p) => p.id === view.me)!;
  const [draft, setDraft] = useState<Profile | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const close = useCallback(() => setDraft(null), []);
  const save = async () => {
    if (!draft!.nickname.trim()) return setErr("Escolha um apelido para os outros te reconhecerem.");
    const ok = await turma.act({ type: "profile", ...draft! }, { onError: (e) => setErr(e.message) });
    if (!ok) return;
    saveProfile(draft!);
    close();
  };
  return (
    <div className="flex items-center gap-4">
      <Piece kind={me.piece} accessory={me.accessory} mood="happy" size={76} alive />
      <b className="font-display min-w-0 flex-1 text-[24px] leading-tight font-black [overflow-wrap:anywhere]">{me.nickname}</b>
      <button className="btn btn-ghost btn-small shrink-0" onClick={() => (setErr(null), setDraft({ nickname: me.nickname, piece: me.piece, accessory: me.accessory }))}>
        Mudar
      </button>
      <Sheet open={draft !== null} onClose={close} title="Seu boneco">
        {draft && <PlayerCard value={draft} onChange={(p) => (setDraft(p), setErr(null))} error={err} />}
        <button className="btn btn-gema" disabled={turma.pending} onClick={() => void save()}>
          Salvar
        </button>
      </Sheet>
    </div>
  );
}

function Avisos({ id }: { id: string }) {
  const push = useAvisoDaTurma(id);
  if (push.state === "hidden" || push.state === "loading") return null;
  return (
    <Section title="Aviso no celular">
      <AvisoDiario id={id} push={push} />
    </Section>
  );
}

function MeuLink({ id }: { id: string }) {
  const { copied, share } = useShare();
  const [link, setLink] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    setErr(null);
    const r = await post<{ link: string }>(`/${id}/link`);
    setBusy(false);
    if (!r.ok) return setErr(r.message);
    setLink(linkUrl(r.data.link));
    markSaved(id);
  };
  return (
    <Section title="Seu link pessoal" id="link">
      <p>
        É a sua chave: abre a sua conta em qualquer aparelho. Mande só para você mesmo. <b>Quem tiver este link entra como você.</b>
      </p>
      {link ? (
        <>
          <LinkBox url={link} />
          <button className="btn btn-gema" onClick={() => void share("Meu link pessoal da turma no DeResenha. Não passe para ninguém.", link)}>
            {copied ? "Link copiado" : "Guardar o link"}
          </button>
          <p className="muted text-[15px]">Ele só aparece agora. Se perder, crie outro aqui.</p>
        </>
      ) : (
        <>
          <button className="btn btn-gema" disabled={busy} onClick={() => void make()}>
            {busy ? "Criando…" : "Criar meu link"}
          </button>
          <p className="muted text-[15px]">Se você já tinha um, o antigo deixa de valer.</p>
        </>
      )}
      <ErrorNote message={err} />
    </Section>
  );
}

function OutroAparelho({ id }: { id: string }) {
  const [code, setCode] = useState<{ code: string; until: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!code) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [code]);
  useEffect(() => {
    if (code && now >= code.until) setCode(null);
  }, [code, now]);
  const run = async (fn: () => Promise<string | null>) => {
    setBusy(true);
    setErr(null);
    setMsg(null);
    setErr(await fn());
    setBusy(false);
  };
  const make = () =>
    run(async () => {
      const r = await post<{ code: string }>("/codigo");
      if (!r.ok) return r.message;
      // Conta no relógio deste aparelho: o do servidor pode estar adiantado.
      setNow(Date.now());
      setCode({ code: r.data.code, until: Date.now() + 10 * 60_000 });
      return null;
    });
  const drop = () =>
    run(async () => {
      // Os avisos dos outros aparelhos param junto; o deste continua.
      const r = await post(`/${id}/desconectar`, { endpoint: await deviceEndpoint() });
      if (!r.ok) return r.message;
      setCode(null);
      setMsg("Pronto. Só este aparelho continua na sua conta.");
      return null;
    });
  return (
    <Section title="Outro aparelho ou o app" id="aparelho">
      <p>
        Gere um código aqui. No outro aparelho, abra <b>{typeof window === "undefined" ? "" : window.location.host.replace(/^www\./, "")}/turma/entrar</b> e digite.
      </p>
      {code && (
        <div className="grid justify-items-center gap-2 rounded-[24px] bg-[var(--color-gema-t)] px-4 py-5 text-[var(--color-tinta)]" role="status">
          <b className="num text-[clamp(34px,11vw,46px)] leading-none tracking-[.08em]" aria-label={code.code.split("").join(" ")}>
            {code.code.slice(0, 4)} {code.code.slice(4)}
          </b>
          <span className="text-[15px] font-semibold">Vale uma vez, por mais {leftText(code.until - now)}</span>
        </div>
      )}
      <button className="btn btn-ghost" disabled={busy} onClick={() => void make()}>
        {code ? "Gerar outro código" : "Gerar código"}
      </button>
      <button className="min-h-11 justify-self-start font-semibold underline underline-offset-4" disabled={busy} onClick={() => void drop()}>
        Desconectar os outros aparelhos
      </button>
      {msg && (
        <p role="status" className="font-semibold">
          {msg}
        </p>
      )}
      <ErrorNote message={err} />
    </Section>
  );
}

/** Só para quem cuida da turma: nome, convite e pessoas. */
function Cuidar({ id, view, turma }: { id: string; view: TurmaScreenView; turma: Turma }) {
  const [name, setName] = useState(view.name);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [person, setPerson] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const { copied, share } = useShare();
  const close = useCallback(() => setPerson(null), []);
  const others = view.people.filter((p) => p.id !== view.me);
  const who = others.find((p) => p.id === person);
  const open = (p: string) => {
    setLink(null);
    setRemoving(false);
    setErr(null);
    setPerson(p);
  };
  const rename = async () => {
    setMsg(null);
    setErr(null);
    if (await turma.act({ type: "rename", name }, { onError: (e) => setErr(e.message) })) setMsg("Nome trocado.");
  };
  const invite = async () => {
    setBusy(true);
    setMsg(null);
    setErr(null);
    const r = await post(`/${id}/convite`);
    setBusy(false);
    if (r.ok) setMsg("Convite trocado. O link antigo parou de funcionar.");
    else setErr(r.message);
  };
  const newLink = async () => {
    setBusy(true);
    const r = await post<{ link: string }>(`/${id}/link`, { person });
    setBusy(false);
    if (r.ok) setLink(linkUrl(r.data.link));
    else setErr(r.message);
  };
  return (
    <Section title="Você cuida desta turma">
      <form
        className="grid gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          void rename();
        }}
      >
        <label className="label" htmlFor="turma-nome">
          Nome da turma
        </label>
        <div className="flex items-start gap-2">
          <input id="turma-nome" className="input" value={name} maxLength={30} autoComplete="off" onChange={(e) => setName(e.target.value)} />
          <button className="btn btn-ghost btn-small !min-h-[52px] shrink-0" disabled={turma.pending || name.trim() === view.name}>
            Trocar
          </button>
        </div>
      </form>
      {others.length > 0 && (
        <ul className="divide-y-2 divide-[var(--line)]" aria-label="Pessoas da turma">
          {others.map((p) => (
            <li key={p.id} className="flex min-h-[60px] items-center gap-3">
              <Piece kind={p.piece} accessory={p.accessory} size={38} />
              <b className="min-w-0 flex-1 leading-tight [overflow-wrap:anywhere]">{p.nickname}</b>
              <button className="min-h-11 font-semibold underline underline-offset-4" aria-label={`Ajudar ou tirar ${p.nickname}`} aria-haspopup="dialog" onClick={() => open(p.id)}>
                Opções
              </button>
            </li>
          ))}
        </ul>
      )}
      <button className="btn btn-ghost" disabled={busy} onClick={() => void invite()}>
        Trocar o link do convite
      </button>
      <p className="muted text-[15px]">Use se o convite foi parar em outro grupo.</p>
      <ApagarTurma id={id} nome={view.name} />
      {msg && (
        <p role="status" className="font-semibold">
          {msg}
        </p>
      )}
      {!who && <ErrorNote message={err} />}
      <Sheet open={!!who} onClose={close} title={removing ? `Tirar ${who?.nickname}?` : (who?.nickname ?? "")} piece={who && <Piece kind={who.piece} accessory={who.accessory} mood={removing ? "sad" : "happy"} size={48} />}>
        {removing ? (
          <>
            <p>A conta, o saldo, as apostas e as figurinhas dessa pessoa somem da turma, e não dá para desfazer. Os palpites sobre ela saem do ar e todo mundo recebe de volta.</p>
            <ErrorNote message={err} />
            <button className="btn btn-rosa" disabled={turma.pending} onClick={async () => (await turma.act({ type: "remove", person: person! }, { onError: (e) => setErr(e.message) })) && close()}>
              Tirar da turma
            </button>
            <button className="btn btn-ghost" onClick={() => setRemoving(false)}>
              Deixar na turma
            </button>
          </>
        ) : link ? (
          <>
            <p>Mande só para {who?.nickname}. Quem abrir este link entra nessa conta.</p>
            <LinkBox url={link} />
            <button className="btn btn-gema" onClick={() => void share("Seu link pessoal da turma no DeResenha. Não passe para ninguém.", link)}>
              {copied ? "Link copiado" : "Mandar o link"}
            </button>
          </>
        ) : (
          <>
            <p>Perdeu o acesso? Crie um link novo para essa conta. A turma toda vê um aviso quando isso acontece.</p>
            <ErrorNote message={err} />
            <button className="btn btn-gema" disabled={busy} onClick={() => void newLink()}>
              Criar link novo
            </button>
            <button className="btn btn-ghost" onClick={() => setRemoving(true)}>
              Tirar da turma
            </button>
          </>
        )}
      </Sheet>
    </Section>
  );
}

function Sair({ id, view, turma }: { id: string; view: TurmaScreenView; turma: Turma }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const close = useCallback(() => setOpen(false), []);
  const alone = view.people.length === 1;
  const leave = async () => {
    setErr(null);
    if (await turma.act({ type: "leave" }, { onError: (e) => setErr(e.message) })) {
      clearAtalho(id);
      router.replace("/turma");
    }
  };
  return (
    <Section title="Sair da turma">
      <p>Apaga tudo que é seu aqui: conta, saldo, apostas, os palpites e as figurinhas sobre você. Na galeria de campeões, seu nome vira “Quem saiu”.</p>
      <button className="btn btn-ghost" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        Sair e apagar meus dados
      </button>
      <Sheet open={open} onClose={close} title="Sair e apagar tudo?" piece={<Piece kind="meialua" mood="sad" size={44} />}>
        <p>
          Não dá para desfazer. {alone ? "Só tem você aqui, então a turma também some." : view.owner === view.me ? "Quem está há mais tempo passa a cuidar da turma." : "Você pode entrar de novo pelo convite, mas começa do zero."}
        </p>
        <ErrorNote message={err} />
        <button className="btn btn-rosa" disabled={turma.pending} onClick={() => void leave()}>
          Sair e apagar meus dados
        </button>
        <button className="btn btn-ghost" onClick={close}>
          Ficar na turma
        </button>
      </Sheet>
    </Section>
  );
}
