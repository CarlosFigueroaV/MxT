import { h } from "../ui/dom";
import { icon, type IconName } from "../ui/icons";
import { savedDonations } from "../lib/my-donations";
import { myDonations } from "../ui/my-donations";
import { revealOnScroll } from "../ui/reveal";

const node = (label: string, sub: string | Node, letter: string, name: IconName) =>
  h("div", { class: "node" },
    h("div", { class: "node-tile" }, icon(name, 40)),
    h("div", { class: "dot", "aria-hidden": "true" }, letter),
    h("strong", { class: "node-title" }, label),
    h("div", { class: "muted" }, sub));

const term = (word: string, meaning: string) =>
  h("div", { class: "card" }, h("strong", {}, word), h("p", { class: "muted" }, meaning));

/** Botón de la cabecera que baja hasta "Mis donaciones" (el bloque queda varias pantallas más abajo). */
function mineLink(count: number): HTMLElement {
  const link = h("button", { class: "mine-link", type: "button" }, `Mis donaciones (${count})`);
  link.addEventListener("click", () => {
    const block = document.getElementById("mis-donaciones");
    if (!block) return;
    block.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    block.focus({ preventScroll: true });
  });
  return link;
}

/** Portada: qué es, cómo funciona y palabras nuevas explicadas, sin jerga. */
export function inicio(): HTMLElement {
  const saved = savedDonations().length;
  const page = h("div", { class: "page" },
    h("header", { class: "top" },
      h("div", { class: "logo" }, "Truway ", h("b", {}, "Pay")),
      h("div", { class: "top-actions" },
        saved ? mineLink(saved) : null,
        h("span", { class: "badge-testnet", title: "Igual a la red real, pero el dinero no vale nada" }, "Red de pruebas"))),
    h("main", { class: "wrap" },
    h("section", { class: "hero" },
      h("div", { "data-stagger": true },
        h("p", { class: "eyebrow" }, "Donaciones trazables"),
        h("h1", {}, "Dona en segundos,", h("em", {}, "aunque nunca hayas usado una billetera.")),
        h("p", {}, "La fundación comparte un enlace o un QR. Tú eliges cuánto donar en pesos y confirmas. El dinero llega a la cuenta de la fundación y cada donación ", h("strong", {}, "queda registrada en Truway"), ", a la vista de todos."),
        h("div", { class: "ctas" },
          h("a", { class: "btn btn-dark", href: "#/cobrar" }, "Recibir donaciones", h("span", { "aria-hidden": "true" }, "→")),
          h("a", { class: "btn btn-ghost", href: "#como" }, "¿Cómo funciona?"))),
      h("div", { class: "route", "data-stagger": true, "aria-label": "El dinero va del cliente al comercio a través de Stellar" },
        node("Tú donas", "en pesos, con lo que tengas", "1", "donar"),
        h("div", { class: "coin" }),
        node("Stellar convierte", "automático, en el mismo pago", "2", "convertir"),
        h("div", { class: "coin" }),
        node("La fundación recibe", h("span", {}, "en su propia cuenta, ", h("strong", {}, "registrado en Truway")), "3", "fundacion"))),
    myDonations(),
    h("section", { class: "stats", "data-stagger": true },
      h("div", { class: "card stat" }, h("b", {}, "≈ 5 s"), "para confirmar el pago"),
      h("div", { class: "card stat" }, h("b", {}, "< $0,01"), "de costo de la red"),
      h("div", { class: "card stat" }, h("b", {}, "24/7"), "sin horarios de banco")),
    h("section", { id: "como" },
      h("h2", { "data-reveal": true }, "Cómo ", h("em", {}, "funciona")),
      h("div", { class: "steps", "data-stagger": true },
        h("div", { class: "card step" }, h("div", { class: "num" }, "1"), h("h3", {}, "Abre el enlace de la fundación"), h("p", { class: "muted" }, "Te lo comparten por WhatsApp o lo escaneas con la cámara del celular.")),
        h("div", { class: "card step" }, h("div", { class: "num" }, "2"), h("h3", {}, "Elige cuánto donar"), h("p", { class: "muted" }, "En pesos, como siempre. Tu cuenta se crea sola en un clic.")),
        h("div", { class: "card step" }, h("div", { class: "num" }, "3"), h("h3", {}, "Tu donación queda registrada"), h("p", { class: "muted" }, "En segundos llega a la fundación y ", h("strong", {}, "queda registrada en Truway"), ", donde cualquiera puede verificarla.")))),
    h("section", {},
      h("h2", { "data-reveal": true }, "Palabras nuevas, ", h("em", {}, "explicadas")),
      h("div", { class: "glossary", "data-stagger": true },
        term("Tu cuenta", "Como una cuenta bancaria, pero tuya y en internet. La creamos por ti en un clic."),
        term("Dólares digitales (USDC)", "Siempre valen 1 dólar. Los emite Circle y viajan por Stellar."),
        term("Lumens (XLM)", "La moneda propia de Stellar. Su precio sube y baja."),
        term("Stellar", "Una red abierta para mover dinero entre países en segundos."),
        term("Truway", "La plataforma que registra cada donación para que cualquiera vea a dónde fue el dinero."),
        term("Red de pruebas", "Igual a la real, pero el dinero no vale nada. Perfecta para probar."))),
    h("footer", { class: "foot" }, "Proyecto de demostración del reto Machea x Truway sobre la red de pruebas de Stellar. No uses dinero real.")));
  revealOnScroll(page);
  return page;
}
