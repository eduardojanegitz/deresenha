import type { Metadata, Viewport } from "next";
import { M_PLUS_Rounded_1c, Onest } from "next/font/google";
import { SeasonDecor } from "@/brand/SeasonDecor";
import { CLASSIC_THEME_COLOR, seasonCss, seasonScript } from "@/brand/seasons";
import { SoundProvider } from "@/ui/sound";
import { Watcher } from "@/usage/Watcher";
import { TopBar } from "@/ui/TopBar";
import "./globals.css";

const rounded = M_PLUS_Rounded_1c({ weight: ["500", "700", "800", "900"], subsets: ["latin", "latin-ext"], variable: "--font-rounded", display: "swap" });
const onest = Onest({ subsets: ["latin", "latin-ext"], variable: "--font-onest", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://www.deresenha.app"),
  title: { default: "DeResenha", template: "%s · DeResenha" },
  description: "Jogos para a turma reunida. Escolhe o jogo, coloca os nomes e começa. Sem cadastro.",
  applicationName: "DeResenha",
  appleWebApp: { capable: true, title: "DeResenha", statusBarStyle: "default" },
  // Prévia do link (WhatsApp e outros). O título e o texto vêm de cada página; a imagem, dos opengraph-image.tsx.
  openGraph: { siteName: "DeResenha", locale: "pt_BR", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: CLASSIC_THEME_COLOR,
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // O script do tema põe `data-season` no <html> antes do React carregar (ver seasons.ts).
    <html lang="pt-BR" className={`${rounded.variable} ${onest.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: seasonScript() }} />
        <style dangerouslySetInnerHTML={{ __html: seasonCss() }} />
      </head>
      {/* Extensões do navegador (ColorZilla, gerenciadores de senha, tradutores) põem atributos
          no <body> antes do React carregar. Isso só ignora os atributos do próprio body. */}
      <body suppressHydrationWarning>
        <SoundProvider>
          <TopBar />
          <main id="conteudo">{children}</main>
          <SeasonDecor />
          <Watcher />
        </SoundProvider>
      </body>
    </html>
  );
}
