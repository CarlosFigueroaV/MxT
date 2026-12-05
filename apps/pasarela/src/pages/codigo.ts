import { backLink } from "../ui/back-link";
import { h } from "../ui/dom";
import { importDemo } from "../wallet/demo";

const EMPTY = "Pega tu código de acceso para entrar.";

/**
 * Entrar a tu fundación desde cualquier equipo. No hay servidor ni contraseña: la fundación es su
 * cuenta de la red de pruebas y su código de acceso es la llave de esa cuenta, que la propia
 * página le mostró al crear su primera campaña.
 */
export function ingresar(): HTMLElement {
  let checking = false;
  const code = h("input", { class: "field", type: "password", autocomplete: "off", spellcheck: "false", autocapitalize: "off", placeholder: "S…", "aria-label": "Código de acceso" });
  const error = h("p", { class: "form-error", role: "alert" }, "");
  const submit = h("button", { class: "btn btn-dark", type: "submit" }, "Entrar", h("span", { "aria-hidden": "true" }, "→"));

  const form = h("form", { class: "card campaign-card" },
    h("label", { class: "fgroup" },
      h("span", { class: "flabel" }, "Código de acceso"),
      code,
      h("span", { class: "fhelp" }, "Es el código que la página te mostró al crear tu fundación. Guárdalo como una contraseña.")),
    error,
    submit,
    h("p", { class: "safety-note" }, "Esto es la red de pruebas: sirve solo con códigos de esta página. ", h("strong", {}, "Nunca"), " escribas aquí la llave de una cuenta o billetera real."));

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (checking) return;
    if (!code.value.trim()) {
      error.textContent = EMPTY;
      code.focus();
      return;
    }
    checking = true;
    error.textContent = "";
    submit.disabled = true;
    submit.firstChild!.textContent = "Revisando…";
    try {
      await importDemo("cobrar", code.value);
      location.hash = "#/fundacion";
    } catch (e) {
      error.textContent = e instanceof Error ? e.message : "No pudimos revisar el código ahora. Inténtalo de nuevo.";
      code.focus();
    } finally {
      checking = false;
      submit.disabled = false;
      submit.firstChild!.textContent = "Entrar";
    }
  });

  return h("main", { class: "checkout campaign" },
    backLink("campaign-back"),
    h("header", { class: "campaign-head" },
      h("p", { class: "campaign-eyebrow" }, "Mi fundación"),
      h("h1", {}, "Entra a ", h("em", {}, "tu fundación")),
      h("p", { class: "campaign-lead" }, "Con tu código de acceso ves tus campañas y lo recaudado, desde este equipo o cualquier otro.")),
    form,
    h("p", { class: "muted ingresar-new" }, "¿Aún no tienes fundación? ", h("a", { href: "#/cobrar" }, "Crea tu primera campaña"), "."));
}
