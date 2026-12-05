import { COUNTRIES } from "../lib/countries";
import { localFoundation, publishFoundation, rememberCountry, rememberName } from "../lib/foundation";
import { h } from "../ui/dom";
import { restoreDemo } from "../wallet/demo";

const PANEL = "#/fundacion";

/**
 * "Ya casi está": después de crear la cuenta, el nombre de la organización y su país. Se pueden dejar
 * para más tarde. Se guardan en este navegador y en la propia cuenta de la fundación.
 */
export function perfil(): HTMLElement {
  const wallet = restoreDemo("cobrar");
  if (!wallet) {
    location.hash = "#/ingresar";
    return h("main", { class: "auth auth-solo" });
  }

  const name = h("input", { class: "auth-input", type: "text", maxlength: "40", autocomplete: "organization", placeholder: "Fundación Ejemplo", "aria-label": "Nombre de la organización" });
  name.value = localFoundation(wallet.publicKey).name;
  const country = h("select", { class: "auth-input auth-select", "aria-label": "País" },
    h("option", { value: "" }, "Seleccionar país"),
    ...COUNTRIES.map((c) => h("option", { value: c.code }, c.name)));
  const error = h("p", { class: "auth-error", role: "alert" }, "");
  const later = h("button", { class: "auth-later", type: "button" }, "Completar más tarde");
  later.addEventListener("click", () => (location.hash = PANEL));

  const form = h("form", { class: "auth-form", novalidate: "true" },
    h("label", { class: "auth-field" }, h("span", {}, "Nombre de la organización"), name),
    h("label", { class: "auth-field" }, h("span", {}, "País"), country),
    error,
    h("button", { class: "auth-submit", type: "submit" }, "Entrar a mi panel"));

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const fundacion = name.value.trim();
    if (!fundacion) return void (error.textContent = "Escribe el nombre de tu organización.");
    if (!country.value) return void (error.textContent = "Elige tu país.");
    rememberName(wallet.publicKey, fundacion);
    rememberCountry(wallet.publicKey, country.value);
    void publishFoundation(wallet, { name: fundacion, country: country.value, campaigns: [] }).catch(() => undefined);
    location.hash = PANEL;
  });

  return h("main", { class: "auth auth-solo" },
    h("div", { class: "auth-card" },
      h("h1", {}, "Ya casi está"),
      h("p", { class: "auth-sub" }, "Cuéntanos de tu organización para armar tu panel."),
      form,
      later));
}
