"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Piece } from "@/brand/Piece";
import { joinNames, type Accessory, type PieceKind } from "@/engine/core";
import { api } from "@/rooms/client";
import { DEVICE_CODE_LENGTH } from "@/turma/schema";
import { ErrorNote } from "@/ui/play";
import type { MinhaTurma } from "../TurmaHome";
import { Loading } from "../parts";

interface Account {
  id: string;
  turma: string;
  nickname: string;
  piece: PieceKind;
  accessory: Accessory | null;
}
type Key = { link: string } | { code: string };
const enter = (key: Key, confirm: boolean) => api<{ accounts: Account[] }>("/api/turmas/entrar", { method: "POST", body: JSON.stringify({ ...key, confirm }) });

/**
 * Volta para uma conta que já existe: pelo link pessoal (o segredo vem depois do #, que o navegador
 * não manda para servidor nenhum) ou pelo código curto. Nunca entra sem perguntar.
 */
export function Entrar() {
  const router = useRouter();
  const [key, setKey] = useState<Key | null>(null);
  const [found, setFound] = useState<Account[] | null>(null);
  const [here, setHere] = useState<MinhaTurma[]>([]);
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [state, setState] = useState<"lendo" | "parado" | "indo">("lendo");
  const started = useRef(false);

  const look = async (k: Key) => {
    setErr(null);
    setState("indo");
    const [r, mine] = await Promise.all([enter(k, false), api<{ turmas: MinhaTurma[] }>("/api/turmas")]);
    setState("parado");
    if (!r.ok) return setErr(r.message);
    if (mine.ok) setHere(mine.data.turmas);
    setKey(k);
    setFound(r.data.accounts);
  };
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const link = window.location.hash.slice(1);
    if (link.length >= 20) void look({ link });
    else setState("parado");
  }, []);

  const confirm = async () => {
    setState("indo");
    const r = await enter(key!, true);
    if (!r.ok) {
      setState("parado");
      setFound(null);
      return setErr(r.message);
    }
    router.replace(r.data.accounts.length === 1 ? `/turma/${r.data.accounts[0]!.id}` : "/turma");
  };
  const forget = () => {
    window.history.replaceState(null, "", window.location.pathname);
    setFound(null);
    setKey(null);
  };

  if (state === "lendo") return <Loading label="Lendo o seu link…" />;
  if (found) {
    const [first] = found;
    const names = [...new Set(found.map((a) => a.nickname))];
    // Uma conta por turma em cada aparelho: entrar com outra tira a que estava aqui.
    const swapped = here.filter((t) => found.some((a) => a.id === t.id && a.nickname !== t.nickname));
    return (
      <div className="mx-auto grid max-w-[460px] gap-5 px-4 pt-8 pb-16 text-center">
        <span className="justify-self-center">
          <Piece kind={first!.piece} accessory={first!.accessory} mood="happy" size={148} alive />
        </span>
        <h1 className="[overflow-wrap:anywhere]">Entrar como {joinNames(names)}?</h1>
        <p>{found.length === 1 ? `Na turma ${first!.turma}.` : `Nas turmas ${joinNames(found.map((a) => a.turma))}.`}</p>
        {swapped.map((t) => (
          <p key={t.id} className="rounded-2xl bg-[var(--color-gema-t)] px-4 py-3 font-semibold text-[var(--color-tinta)]">
            Neste aparelho você já é {t.nickname} na turma {t.name}. Se continuar, {t.nickname} sai daqui e só volta com o link pessoal.
          </p>
        ))}
        <div className="grid gap-2">
          <button className="btn btn-gema" disabled={state === "indo"} onClick={() => void confirm()}>
            {state === "indo" ? "Entrando…" : `Sou eu, entrar`}
          </button>
          <button className="btn btn-ghost" disabled={state === "indo"} onClick={forget}>
            Não sou eu
          </button>
        </div>
      </div>
    );
  }
  return (
    <form
      className="mx-auto grid max-w-[460px] gap-5 px-4 pt-5 pb-16"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length === DEVICE_CODE_LENGTH) void look({ code });
        else setErr(`O código tem ${DEVICE_CODE_LENGTH} letras e números.`);
      }}
    >
      <h1>Entrar na sua conta</h1>
      <p>No aparelho em que você já está, abra a turma, toque em Ajustes e em “Gerar código”. Depois digite aqui.</p>
      <label className="grid gap-2">
        <span className="label">Código do outro aparelho</span>
        <input
          className="input num !h-[72px] !px-2 text-center !text-[clamp(25px,8vw,34px)] tracking-[.12em] uppercase placeholder:opacity-35"
          value={code.length > 4 ? `${code.slice(0, 4)} ${code.slice(4)}` : code}
          onChange={(e) => {
            setErr(null);
            setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, DEVICE_CODE_LENGTH));
          }}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="ABCD 2345"
          aria-invalid={!!err}
        />
      </label>
      <ErrorNote message={err} />
      <button className="btn btn-gema" type="submit" disabled={state === "indo"}>
        {state === "indo" ? "Conferindo…" : "Continuar"}
      </button>
      <p className="muted">Guardou o seu link pessoal? É só abrir o link. Se perdeu os dois, peça um link novo para quem cuida da turma.</p>
      <Link href="/turma" className="min-h-11 content-center font-semibold underline underline-offset-4">
        Minhas turmas
      </Link>
    </form>
  );
}
