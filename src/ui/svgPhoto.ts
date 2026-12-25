/** Transforma um SVG da página em imagem, com as cores já resolvidas (o canvas não lê variáveis do CSS). */
export async function photo(svg: SVGSVGElement, viewBox: string | null, scale: number): Promise<HTMLImageElement | null> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const src = [svg, ...svg.querySelectorAll("*")];
  const dst = [clone, ...clone.querySelectorAll("*")];
  src.forEach((node, k) => {
    const cs = getComputedStyle(node);
    const d = dst[k] as SVGElement;
    d.removeAttribute("style");
    d.removeAttribute("class");
    // Enfeites de outra época do ano ficam escondidos na página: não podem aparecer na foto.
    if (k > 0 && cs.display === "none") d.setAttribute("display", "none");
    if (cs.fill) d.setAttribute("fill", cs.fill);
    if (cs.stroke) d.setAttribute("stroke", cs.stroke);
  });
  if (viewBox) clone.setAttribute("viewBox", viewBox);
  const [, , w, h] = (clone.getAttribute("viewBox") ?? "0 0 64 64").split(" ").map(Number) as [number, number, number, number];
  clone.setAttribute("width", String(w * scale));
  clone.setAttribute("height", String(h * scale));
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(clone.outerHTML)}`;
  try {
    await img.decode();
    return img;
  } catch {
    return null;
  }
}
