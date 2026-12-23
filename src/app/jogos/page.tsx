import type { Metadata } from "next";
import { Library } from "./Library";

export const metadata: Metadata = { title: "Jogos" };

export default function JogosPage() {
  return (
    <div className="mx-auto max-w-[1120px] px-4 pt-5 pb-14">
      <h1 className="mb-5">O que vamos jogar?</h1>
      <Library />
    </div>
  );
}
