import "./styles/base.css";
import "./styles/landing.css";
import "./styles/checkout.css";
import "./styles/fields.css";
import "./styles/donar.css";
import "./styles/panel.css";
import "./styles/goal.css";
import "./styles/recibo.css";
import { cobrar } from "./pages/cobrar";
import { donar } from "./pages/donar";
import { inicio } from "./pages/inicio";
import { panel } from "./pages/panel";
import { recibo } from "./pages/recibo";
import { mount } from "./ui/dom";

const app = document.getElementById("app")!;

// Rutas por hash: funcionan en cualquier hosting estático, sin servidor.
function render(): void {
  const [, route = "", data = "", extra = "", goal = ""] = location.hash.split("/");
  if (route === "cobrar") mount(app, cobrar());
  else if (route === "pagar" || route === "donar") mount(app, donar(data));
  else if (route === "panel") mount(app, panel(data, extra, goal));
  else if (route === "recibo") mount(app, recibo(data));
  else mount(app, inicio());
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", render);
render();
