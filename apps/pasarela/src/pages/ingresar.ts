import { deriveSecret, rememberEmail, validateCredentials } from "../lib/credentials";
import { publishFoundation, rememberName } from "../lib/foundation";
import { STEP_LABELS } from "../ui/demo-steps";
import { backLink } from "../ui/back-link";
import { h } from "../ui/dom";
import { createDemoFrom, demoAccountExists, saveDemo } from "../wallet/demo";

type Mode = "login" | "register";

const WRONG = "Correo o contraseña incorrectos. Si aún no tienes cuenta, créala abajo.";
const TAKEN = "Ese correo ya tiene una fundación. Inicia sesión con tu contraseña.";
const NEEDS_NAME = "Escribe el nombre de tu fundación.";
const GENERIC = "No pudimos entrar ahora. Revisa tu internet e inténtalo de nuevo.";

/** Los errores propios vienen en español; los técnicos de la red nunca se muestran. */
const friendly = (e: unknown): string => (e instanceof Error && e.name === "Error" && !("response" in e) ? e.message : GENERIC);

const field = (label: string, input: HTMLInputElement) => h("label", { class: "auth-field" }, h("span", {}, label), input);
const input = (label: string, attrs: Record<string, string>) => h("input", { class: "auth-input", "aria-label": label, spellcheck: "false", ...attrs });

/**
 * Entrar a tu fundación con correo y contraseña, o crearla. No hay servidor: la cuenta de la fundación se
 * deriva del correo y la contraseña, así que los mismos datos abren la misma cuenta en cualquier equipo.
 * `next` = "cobrar" cuando se llega desde "Recibir donaciones": al terminar sigue a crear la campaña.
 */
export function ingresar(next = ""): HTMLElement {
  let mode: Mode = next === "cobrar" ? "register" : "login";
  let busy = false;
  const destination = next === "cobrar" ? "#/cobrar" : "#/fundacion";

  const title = h("h1", {}, "");
  const sub = h("p", { class: "auth-sub" }, "");
  const name = input("Nombre de tu fundación", { type: "text", maxlength: "40", autocomplete: "organization", placeholder: "Ej. Fundación Manos Unidas" });
  const email = input("Correo", { type: "email", autocomplete: "email", inputmode: "email", placeholder: "correo@fundacion.org" });
  const password = input("Contraseña", { type: "password", placeholder: "Mínimo 8 caracteres" });
  const nameField = field("Nombre de tu fundación", name);
  const hint = h("p", { class: "auth-hint" }, "Guarda bien tu contraseña: no podemos recuperarla. Si la pierdes, pierdes el acceso a tu fundación.");
  const status = h("p", { class: "auth-status", role: "status" }, "");
  const error = h("p", { class: "auth-error", role: "alert" }, "");
  const label = h("span", {}, "");
  const submit = h("button", { class: "auth-submit", type: "submit" }, label);
  const switchText = h("span", {}, "");
  const switchButton = h("button", { class: "auth-link", type: "button" }, "");

  const render = () => {
    const register = mode === "register";
    title.textContent = register ? "Crea tu fundación" : "Entra a tu fundación";
    sub.textContent = register ? "Empieza en un paso. Después completas los datos." : "Con el correo y la contraseña de tu fundación.";
    nameField.hidden = !register;
    hint.hidden = !register;
    password.autocomplete = register ? "new-password" : "current-password";
    label.textContent = busy ? (register ? "Creando tu fundación…" : "Entrando…") : register ? "Crear mi fundación" : "Iniciar sesión";
    switchText.textContent = register ? "¿Ya tienes cuenta? " : "¿Aún no tienes cuenta? ";
    switchButton.textContent = register ? "Iniciar sesión" : "Crear mi fundación";
    submit.disabled = busy;
    submit.classList.toggle("busy", busy);
  };

  const fail = (message: string) => {
    error.textContent = message;
    status.textContent = "";
  };

  const enter = async () => {
    const register = mode === "register";
    const wallet = register
      ? await (async () => {
          const secret = await deriveSecret(email.value, password.value);
          if (await demoAccountExists(secret)) throw new Error(TAKEN);
          const created = await createDemoFrom("cobrar", secret, (step) => (status.textContent = STEP_LABELS[step]));
          rememberName(created.publicKey, name.value.trim());
          void publishFoundation(created, { name: name.value.trim(), campaigns: [] }).catch(() => undefined);
          return created;
        })()
      : await (async () => {
          const secret = await deriveSecret(email.value, password.value);
          if (!(await demoAccountExists(secret))) throw new Error(WRONG);
          return saveDemo("cobrar", secret);
        })();
    rememberEmail(wallet.publicKey, email.value);
    location.hash = destination;
  };

  const form = h("form", { class: "auth-form", novalidate: "true" }, nameField, field("Correo", email), field("Contraseña", password), hint, error, status, submit);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    fail("");
    const problem = validateCredentials(email.value, password.value) ?? (mode === "register" && !name.value.trim() ? NEEDS_NAME : null);
    if (problem) return fail(problem);
    busy = true;
    render();
    try {
      await enter();
    } catch (e) {
      fail(friendly(e));
    } finally {
      busy = false;
      render();
    }
  });
  switchButton.addEventListener("click", () => {
    if (busy) return;
    mode = mode === "register" ? "login" : "register";
    fail("");
    render();
  });

  render();
  return h("main", { class: "auth" },
    h("aside", { class: "auth-brand" },
      h("div", { class: "auth-logo" }, "Truway ", h("b", {}, "Pay")),
      h("p", { class: "auth-tag" }, "De las donaciones al impacto.")),
    h("section", { class: "auth-panel" },
      backLink("auth-back"),
      h("div", { class: "auth-card" },
        title,
        sub,
        form,
        h("p", { class: "auth-switch" }, switchText, switchButton),
        h("p", { class: "auth-alt" }, h("a", { href: "#/codigo" }, "Tengo un código de acceso")))));
}
