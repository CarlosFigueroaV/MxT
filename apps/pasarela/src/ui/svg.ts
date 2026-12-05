// Helper mínimo para SVG, igual de estricto que dom.ts: los textos van como textContent, nunca como HTML.
const NS = "http://www.w3.org/2000/svg";

type Child = Node | string | null | undefined | false;

export function s<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
  ...children: Child[]
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  for (const child of children) {
    if (child) el.append(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return el;
}
