"use client";

import Link from "next/link";
import { useState } from "react";
import { TIMINHO } from "@/content/timinho";
import { TIMINHO_EXEMPLO } from "@/content/timinho-exemplo";
import { fotografar, verCarta, type CartaVista } from "@/engine/timinho";
import { countUse } from "@/usage/client";
import { Album, Ampliada } from "./Album";
import { Campanha } from "./Campanha";
import { Escolha } from "./Montagem";

/** O jogo sem sala: a campanha inteira com a turma inventada, e o álbum dela para ver de perto. */
const FOTO = fotografar(TIMINHO_EXEMPLO);
const ALBUM = FOTO.cartas.map((c) => verCarta(FOTO, c, true));

const contaFim = () => countUse({ event: "fim-solo", detail: TIMINHO.slug });

export function Mesa() {
  const [aba, setAba] = useState<"montar" | "album">("montar");
  const [zoom, setZoom] = useState<CartaVista | null>(null);
  const [emCampo, setEmCampo] = useState(false);
  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-8 min-[1600px]:max-w-[1640px]">
      {!emCampo && (
        <div className="flex items-center justify-between gap-3 pt-5 pb-2">
          <div className="min-w-0">
            <h1 className="fig-nome !text-[clamp(34px,10vw,64px)] !leading-none">{TIMINHO.name}</h1>
            <p className="muted mt-1 text-[clamp(13px,3.6vw,17px)] leading-tight font-semibold text-balance">{TIMINHO.tagline}</p>
          </div>
          <Escolha label="O que ver" value={aba} onChange={setAba} options={{ montar: "Montar", album: "Álbum" }} />
        </div>
      )}
      {/* Escondida, e não desmontada: olhar o álbum não desmancha o time. */}
      <div hidden={aba !== "montar"}>
        <Campanha foto={FOTO} onCampo={setEmCampo} onFim={contaFim} />
        {!emCampo && (
          <p className="mt-5 text-center text-[15px]">
            Esta turma é inventada.{" "}
            <Link href="/turma" className="inline-block min-h-11 content-center font-semibold underline underline-offset-4">
              Jogar com a minha
            </Link>
          </p>
        )}
      </div>
      {aba === "album" && <Album cartas={ALBUM} abrir={setZoom} />}
      {aba === "album" && <Ampliada carta={zoom} onFechar={() => setZoom(null)} />}
    </div>
  );
}
