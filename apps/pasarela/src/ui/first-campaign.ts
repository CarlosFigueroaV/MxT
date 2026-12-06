import { h } from "./dom";
import { s } from "./svg";

export interface FirstCampaignInvite {
  el: HTMLElement;
  /** Pone el nombre de la fundación en el saludo; sin nombre, el saludo se oculta. */
  setName(name: string): void;
}

const STEPS = ["Cuéntanos tu causa", "Ponle una meta", "Comparte el enlace y recibe donaciones"];

/** Un corazón dentro de un círculo: adorno de la bienvenida, no se lee en voz alta. */
function mark(): SVGElement {
  return s("svg", { class: "welcome-mark", viewBox: "0 0 64 64", width: 84, height: 84, "aria-hidden": "true", focusable: "false" },
    s("circle", { class: "welcome-mark-bg", cx: 32, cy: 32, r: 30 }),
    s("path", { class: "welcome-mark-heart", d: "M32 46C16 35 18 22 26 21c4-.5 6 3 6 3s2-3.5 6-3c8 1 10 14-6 25z" }));
}

/**
 * Lo primero que ve una fundación sin campañas: la pregunta, tres pasos y el botón para crear la primera.
 * Reemplaza al panel vacío, que no dice nada hasta que hay algo que contar.
 */
export function firstCampaignInvite(): FirstCampaignInvite {
  const hello = h("p", { class: "welcome-hello", hidden: true }, "");
  const el = h("section", { class: "welcome", "aria-labelledby": "welcome-title" },
    mark(),
    hello,
    h("h1", { id: "welcome-title" }, "¿Estás preparado para crear tu primera campaña?"),
    h("p", { class: "welcome-lead" }, "En un par de minutos tendrás un enlace y un código QR para que cualquiera pueda donar, sin crear una cuenta."),
    h("ol", { class: "welcome-steps" }, ...STEPS.map((step) => h("li", {}, step))),
    h("a", { class: "btn btn-dark welcome-cta", href: "#/cobrar" }, "Crear mi primera campaña", h("span", { "aria-hidden": "true" }, "→")));

  const setName = (name: string) => {
    const clean = name.trim();
    hello.textContent = clean ? `Hola, ${clean}` : "";
    hello.hidden = clean === "";
  };
  return { el, setName };
}
