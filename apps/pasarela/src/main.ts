import "./styles/base.css";
import "./styles/landing.css";
import "./styles/checkout.css";
import "./styles/fields.css";
import "./styles/donar.css";
import "./styles/panel.css";
import "./styles/insights.css";
import "./styles/saved-donations.css";
import "./styles/motion.css";
import "./styles/goal.css";
import "./styles/recibo.css";
import "./styles/campaign-form.css";
import "./styles/foundation.css";
import "./styles/fdash.css";
import "./styles/auth.css";
import "./styles/card-form.css";
import { trackNavigation } from "./lib/navigation";
import { inicio } from "./pages/inicio";
import { h, mount } from "./ui/dom";

const app = document.getElementById("app")!;
const HOME_TITLE = document.title;
const TITLES: Record<string, string> = {
  cobrar: "Recibir donaciones",
  campana: "Tu campaña",
  pagar: "Donar",
  donar: "Donar",
  panel: "Donaciones de la campaña",
  recibo: "Comprobante de donación",
  "mis-donaciones": "Mis donaciones",
  ingresar: "Entrar a tu fundación",
  codigo: "Código de acceso",
  perfil: "Ya casi está",
  fundacion: "Mi fundación",
};
let firstRender = true;

/** "#como" no es una pantalla sino un ancla de la portada: baja hasta esa sección. */
function goToAnchor(id: string): void {
  if (!document.getElementById(id)) mount(app, inicio());
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id)?.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
}

/**
 * Cada pantalla se descarga cuando se abre: la portada no carga la librería de Stellar, que es
 * la mayor parte del JavaScript. Devuelve una función que arma la pantalla ya descargada.
 */
async function load(route: string, data: string, extra: string, goal: string): Promise<() => HTMLElement> {
  if (route === "cobrar") return (await import("./pages/cobrar")).cobrar;
  if (route === "campana") {
    const { campana } = await import("./pages/campana");
    return () => campana(data);
  }
  if (route === "pagar" || route === "donar") {
    const { donar } = await import("./pages/donar");
    return () => donar(data);
  }
  if (route === "panel") {
    const { panel } = await import("./pages/panel");
    return () => panel(data, extra, goal);
  }
  if (route === "mis-donaciones") return (await import("./pages/mis-donaciones")).misDonaciones;
  if (route === "ingresar") {
    const { ingresar } = await import("./pages/ingresar");
    return () => ingresar(data);
  }
  if (route === "perfil") return (await import("./pages/perfil")).perfil;
  if (route === "codigo") return (await import("./pages/codigo")).codigo;
  if (route === "fundacion") return (await import("./pages/fundacion")).fundacion;
  if (route === "recibo") {
    const { recibo } = await import("./pages/recibo");
    return () => recibo(data);
  }
  return inicio;
}

const message = (title: string, text: string, action?: HTMLElement) =>
  h("main", { class: "checkout" }, h("h1", {}, title), h("p", { class: "muted" }, text), action ?? null);

let navigation = 0;

// Rutas por hash: funcionan en cualquier hosting estático, sin servidor.
async function render(): Promise<void> {
  const [, route = "", data = "", extra = "", goal = ""] = location.hash.split("/");
  if (location.hash === "#como") return goToAnchor("como");
  trackNavigation(location.hash);
  const mine = ++navigation;
  // Al abrir un enlace directo la página está vacía mientras llega la pantalla.
  if (!app.firstElementChild) mount(app, h("main", { class: "checkout", "aria-busy": "true" }, h("p", { class: "muted" }, "Cargando…")));
  let build: () => HTMLElement;
  try {
    build = await load(route, data, extra, goal);
  } catch {
    // Sin conexión, o la página quedó abierta de una versión anterior ya reemplazada.
    const reload = h("button", { class: "btn btn-primary", type: "button" }, "Recargar");
    reload.addEventListener("click", () => location.reload());
    build = () => message("No pudimos cargar esta pantalla", "Revisa tu conexión a internet y recarga la página.", reload);
  }
  // Si la persona ya cambió de pantalla mientras esta se descargaba, no se arma (Recibir
  // donaciones crea una cuenta de prueba al abrirse).
  if (mine !== navigation) return;
  mount(app, build());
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
  const open = h("a", { class: "btn btn-primary", href: location.href, target: "_top", rel: "noopener" }, "Abrir Truway Pay");
  mount(app, message("Abre Truway Pay en su propia pestaña", "Por seguridad, las donaciones no se hacen dentro de otra página.", open));
} else {
  window.addEventListener("hashchange", () => void render());
  void render();
}
