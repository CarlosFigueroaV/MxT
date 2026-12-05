import "./styles/base.css";
import "./styles/landing.css";
import "./styles/checkout.css";
import "./styles/fields.css";
import "./styles/donar.css";
import "./styles/panel.css";
import "./styles/goal.css";
import "./styles/recibo.css";
import "./styles/campaign-form.css";
import { cobrar } from "./pages/cobrar";
import { donar } from "./pages/donar";
import { inicio } from "./pages/inicio";
import { panel } from "./pages/panel";
import { recibo } from "./pages/recibo";
import { h, mount } from "./ui/dom";

const app = document.getElementById("app")!;
const HOME_TITLE = document.title;
const TITLES: Record<string, string> = {
  cobrar: "Recibir donaciones",
  pagar: "Donar",
  donar: "Donar",
  panel: "Donaciones de la campaña",
  recibo: "Comprobante de donación",
};
let firstRender = true;

/** "#como" no es una pantalla sino un ancla de la portada: baja hasta esa sección. */
function goToAnchor(id: string): void {
  if (!document.getElementById(id)) mount(app, inicio());
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id)?.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
}

// Rutas por hash: funcionan en cualquier hosting estático, sin servidor.
function render(): void {
  const [, route = "", data = "", extra = "", goal = ""] = location.hash.split("/");
  if (location.hash === "#como") return goToAnchor("como");
  if (route === "cobrar") mount(app, cobrar());
  else if (route === "pagar" || route === "donar") mount(app, donar(data));
  else if (route === "panel") mount(app, panel(data, extra, goal));
  else if (route === "recibo") mount(app, recibo(data));
  else mount(app, inicio());
  window.scrollTo(0, 0);
  // Una app de una sola página no avisa sola de que cambió de pantalla: se actualiza el título de
  // la pestaña y, al navegar, el foco pasa al contenido nuevo para quien usa teclado o lector.
  document.title = TITLES[route] ? `${TITLES[route]} · Truway Pay` : HOME_TITLE;
  if (!firstRender) {
    const main = app.querySelector("main");
    main?.setAttribute("tabindex", "-1");
    main?.focus({ preventScroll: true });
  }
  firstRender = false;
}

/** true si otra página nos muestra dentro de un iframe (o el navegador no deja saberlo). */
function framed(): boolean {
  try {
    return window.top !== window.self;
  } catch {
    return true;
  }
}

// Contra el clickjacking: con la cuenta de prueba, donar es un solo clic, así que otra página no
// debe poder mostrarnos dentro de un iframe y engañar ese clic. GitHub Pages no deja enviar la
// cabecera `frame-ancestors`, por eso se revisa aquí y se ofrece abrir la página completa.
if (framed()) {
  mount(app,
    h("main", { class: "checkout" },
      h("h1", {}, "Abre Truway Pay en su propia pestaña"),
      h("p", { class: "muted" }, "Por seguridad, las donaciones no se hacen dentro de otra página."),
      h("a", { class: "btn btn-primary", href: location.href, target: "_top", rel: "noopener" }, "Abrir Truway Pay")));
} else {
  window.addEventListener("hashchange", render);
  render();
}
