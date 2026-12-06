import { h } from "./dom";
import { icon, type IconName } from "./icons";

export interface DashSidebarOptions {
  /** Correo con el que se entró; sin él (entró con código) no se muestra renglón de correo. */
  email: string | null;
  /** El bloque del código de acceso, que arma quien llama porque lleva su propia lógica. */
  access: HTMLElement;
  onLeave: () => void;
}

export interface DashSidebar {
  el: HTMLElement;
  /** Nombre de la fundación para la tarjeta de abajo; vacío es "Mi fundación". */
  setName(name: string): void;
}

const FALLBACK_NAME = "Mi fundación";
const FALLBACK_INITIALS = "MF";

/** Una o dos iniciales del nombre, para el avatar. */
function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return FALLBACK_INITIALS;
  return words.slice(0, 2).map((w) => [...w][0].toUpperCase()).join("");
}

const link = (href: string, name: IconName, label: string, current = false) =>
  h("a", { class: current ? "dash-link active" : "dash-link", href, ...(current ? { "aria-current": "page" } : {}) }, icon(name, 20), h("span", {}, label));

/**
 * Barra lateral de Mi fundación, con la forma del panel de Truway: la marca, el menú por grupos y
 * la tarjeta de quien entró. Solo lleva lo que esta pasarela tiene: inicio, nueva campaña, código y salir.
 */
export function dashSidebar(options: DashSidebarOptions): DashSidebar {
  const leave = h("button", { class: "dash-link dash-leave", type: "button" }, icon("logout", 20), "Salir");
  leave.addEventListener("click", options.onLeave);

  const avatar = h("span", { class: "dash-avatar", "aria-hidden": "true" }, FALLBACK_INITIALS);
  const userName = h("strong", {}, FALLBACK_NAME);
  const userEmail = h("span", { class: "dash-user-email muted", hidden: !options.email }, options.email ?? "");

  const el = h("aside", { class: "dash-side" },
    h("a", { class: "dash-brand", href: "#/" }, icon("heart", 24), h("span", {}, "Truway Pay")),
    h("nav", { class: "dash-nav", "aria-label": "Mi fundación" },
      link("#/fundacion", "home", "Inicio", true),
      h("p", { class: "dash-group" }, "Campañas"),
      link("#/cobrar", "plus", "Nueva campaña"),
      h("p", { class: "dash-group" }, "Cuenta"),
      options.access,
      leave),
    h("div", { class: "dash-user" }, avatar, h("div", {}, userName, userEmail)));

  return {
    el,
    setName(name) {
      const clean = name.trim();
      userName.textContent = clean || FALLBACK_NAME;
      avatar.textContent = initialsOf(clean);
    },
  };
}
