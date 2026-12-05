import { h } from "./dom";

/**
 * El código de acceso de la fundación, escondido hasta que se pide. Con él se entra a la misma cuenta
 * desde otro equipo, así que se avisa que hay que guardarlo y no compartirlo.
 */
export function accessCode(secret: () => string | null): HTMLElement {
  const toggle = h("button", { class: "btn btn-ghost", type: "button", "aria-expanded": "false" }, "Mostrar mi código de acceso");
  const panel = h("div", { class: "access-panel", hidden: true });
  const el = h("section", { class: "access" }, toggle, panel);

  const copy = h("button", { class: "btn btn-ghost", type: "button" }, "Copiar código");
  copy.addEventListener("click", async () => {
    const code = secret();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      copy.textContent = "¡Copiado!";
      setTimeout(() => (copy.textContent = "Copiar código"), 2000);
    } catch {
      window.prompt("Copia tu código de acceso:", code);
    }
  });

  toggle.addEventListener("click", () => {
    const open = panel.hidden;
    const code = open ? secret() : null;
    if (!open) {
      panel.replaceChildren(); // al ocultar, el código sale del documento y no solo de la vista
    } else if (!code) {
      panel.replaceChildren(h("p", { class: "muted" }, "No encontramos el código en este navegador."));
    } else if (open) {
      panel.replaceChildren(
        h("p", { class: "access-warning" }, "Guárdalo en un lugar seguro: con este código entras a tu fundación desde cualquier equipo. No lo compartas. Es solo de la red de pruebas."),
        h("code", { class: "access-code" }, code!),
        copy);
    }
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "Ocultar código de acceso" : "Mostrar mi código de acceso";
  });
  return el;
}
