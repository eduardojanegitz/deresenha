import { loadFont as loadRounded } from "@remotion/google-fonts/MPLUSRounded1c";
import { loadFont as loadOnest } from "@remotion/google-fonts/Onest";

/** As mesmas fontes do app (src/app/layout.tsx): M PLUS Rounded 1c nos títulos, Onest no texto. */
const rounded = loadRounded("normal", { weights: ["500", "700", "800", "900"], subsets: ["latin", "latin-ext"] });
const onest = loadOnest("normal", { weights: ["400", "500", "600", "700", "800"], subsets: ["latin", "latin-ext"] });

export const DISPLAY = `${rounded.fontFamily}, ui-rounded, system-ui, sans-serif`;
export const UI = `${onest.fontFamily}, system-ui, sans-serif`;
