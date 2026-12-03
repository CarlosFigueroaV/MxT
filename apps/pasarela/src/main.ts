import "./styles/base.css";
import "./styles/landing.css";
import "./styles/checkout.css";
import "./styles/fields.css";
import "./styles/donar.css";
import "./styles/panel.css";
import "./styles/goal.css";
import { cobrar } from "./pages/cobrar";
import { donar } from "./pages/donar";
import { inicio } from "./pages/inicio";
import { panel } from "./pages/panel";
import { h, mount } from "./ui/dom";

const app = document.getElementById("app")!;

/** Pantalla pendiente: Santiago y Carlos las van sumando (docs/TAREAS.md). */
const pronto = (titulo: string) =>
  h("main", { class: "wrap" },
    h("a", { href: "#/", class: "muted" }, "← Volver"),
    h("div", { class: "card", style: "margin-top:24px" }, h("h1", {}, titulo), h("p", { class: "muted" }, "Estamos construyendo esta pantalla.")));

// Rutas por hash: funcionan en cualquier hosting estático, sin servidor.
function render(): void {
  const [, route = "", data = "", extra = "", goal = ""] = location.hash.split("/");
  if (route === "cobrar") mount(app, cobrar());
  else if (route === "pagar" || route === "donar") mount(app, donar(data));
  else if (route === "panel") mount(app, panel(data, extra, goal));
  else if (route === "recibo") mount(app, pronto("Comprobante"));
  else mount(app, inicio());
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", render);
render();
