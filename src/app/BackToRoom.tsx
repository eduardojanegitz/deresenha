"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, lastRoom, loadCreds } from "@/rooms/client";
import type { RoomView } from "@/rooms/room";

/** Fechou a aba sem querer? Se a última sala deste aparelho ainda está aberta, leva de volta. */
export function BackToRoom() {
  const [room, setRoom] = useState<{ code: string; name: string | null } | null>(null);
  useEffect(() => {
    const code = lastRoom();
    const token = code && loadCreds(code)?.token;
    if (!code || !token) return;
    let alive = true;
    void api<{ view: RoomView | null }>(`/api/rooms/${code}`, { token }).then((res) => {
      if (alive && res.ok && res.data.view && res.data.view.status !== "closed") setRoom({ code, name: res.data.view.name });
    });
    return () => {
      alive = false;
    };
  }, []);
  if (!room) return null;
  return (
    <Link href={`/sala/${room.code}`} className="btn btn-menta">
      Voltar para {room.name ?? `a sala ${room.code}`}
    </Link>
  );
}
