"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect } from "react";
import { useMissionNews } from "@/app/sala/[code]/Missions";
import { missionHeadline } from "@/engine/missoes";
import type { TvView } from "@/rooms/room";
import { useSound } from "@/ui/sound";
import { TvPiece } from "./tvUi";

/** Plantão das missões: passa no pé do telão quando alguém cumpre, é descoberto ou acusa errado. */
export function MissionTv({ view }: { view: TvView }) {
  const reduce = useReducedMotion();
  const { play } = useSound();
  const e = useMissionNews(view.missions?.feed, 9000);
  const n = e?.n;
  useEffect(() => {
    if (n) play("reveal");
  }, [n, play]);
  const who = e && view.players.find((p) => p.id === (e.target ?? e.by));
  return (
    <div className="pointer-events-none fixed inset-x-[3em] bottom-[2em] z-[5]" role="status">
      <AnimatePresence>
        {e && (
          <motion.div key={e.n} initial={reduce ? { opacity: 0 } : { opacity: 0, y: "10em" }} animate={{ opacity: 1, y: "0em" }} exit={{ opacity: 0 }} transition={{ type: "spring", stiffness: 260, damping: 22 }} className="mx-auto flex w-fit items-center gap-[1.4em] rounded-[1.8em] bg-[var(--color-lilas)] px-[2em] py-[1.2em] text-[var(--color-tinta)] shadow-[0_.5em_0_var(--color-lilas-d)]">
            {who && <TvPiece kind={who.piece} accessory={who.accessory} size={5} mood={e.kind === "done" && !e.void ? "happy" : e.kind === "caught" ? "wow" : "sus"} />}
            <div>
              <b className="font-display block text-[2.2em] leading-tight font-black">{missionHeadline(e, (id) => view.players.find((p) => p.id === id)?.nickname ?? "Alguém")}</b>
              {e.text && <span className="text-[1.5em]">{e.text}</span>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
