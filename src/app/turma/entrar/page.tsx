import type { Metadata } from "next";
import { Entrar } from "./Entrar";

export const metadata: Metadata = { title: "Entrar na sua conta", robots: { index: false } };

export default function EntrarPage() {
  return <Entrar />;
}
