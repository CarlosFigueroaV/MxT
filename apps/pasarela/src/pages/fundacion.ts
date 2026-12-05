import { STROOPS_PER_UNIT, formatStroops, mulDiv, roundPesos, toStroops } from "../lib/amounts";
import { buildCampaignCharge } from "../lib/campaign-charge";
import { encodeCharge } from "../lib/charge";
import { loadFoundation, type FoundationCampaign } from "../lib/foundation";
import { goalProgress } from "../lib/goal";
import { copPerUsd } from "../lib/rates";
import { TRUWAY, campaignTotal } from "../lib/truway";
import { countryName } from "../lib/countries";
import { accessCode } from "../ui/access-code";
import { backLink } from "../ui/back-link";
import { h } from "../ui/dom";
import { goalBar } from "../ui/goal-bar";
import { forgetEmail, readEmail } from "../lib/credentials";
import { demoSecret, forgetDemo, restoreDemo } from "../wallet/demo";
import type { Wallet } from "../wallet/types";

const DEFAULT_RATE = "3440";
const LEAVE_WITH_EMAIL = "Saldrás de tu fundación en este navegador. Para volver a entrar necesitarás tu correo y contraseña. ¿Salir?";
const LEAVE_WITH_CODE = "Si sales sin guardar tu código de acceso, no podrás volver a entrar a esta fundación. ¿Salir de todos modos?";
const pesos = (usdc: bigint, rate: string) => `$${formatStroops(roundPesos(mulDiv(usdc, toStroops(rate), STROOPS_PER_UNIT)), 0)}`;

const rateOrDefault = () => copPerUsd().then((r) => r.copPerUsd, () => DEFAULT_RATE);

/** Una campaña de la fundación: su causa, lo recaudado frente a su meta y a dónde ir desde ahí. */
function campaignCard(wallet: Wallet, name: string, c: FoundationCampaign, rate: string, onTotal: (usdc: bigint) => void): HTMLElement {
  const bar = goalBar();
  const status = h("p", { class: "muted", role: "status" }, "Leyendo lo recaudado en Truway…");
  bar.el.hidden = true;
  const charge = buildCampaignCharge({ to: wallet.publicKey, name, title: c.title, id: c.id, goal: c.goal, copPerUsd: rate });
  campaignTotal(TRUWAY.demoTreasury, c.id).then(
    (total) => {
      status.hidden = true;
      bar.el.hidden = false;
      bar.update(goalProgress(total, rate, c.goal));
      onTotal(total);
    },
    () => (status.textContent = "No pudimos leer lo recaudado ahora. Inténtalo de nuevo en un momento."),
  );
  return h("li", { class: "card fcampaign" },
    h("div", { class: "fcampaign-head" }, h("strong", {}, c.title || "Campaña sin causa"), h("span", { class: "muted" }, `código ${c.id}`)),
    bar.el,
    status,
    h("div", { class: "saved-links" },
      h("a", { href: `#/campana/${encodeCharge(charge)}` }, "Compartir enlace y QR"),
      h("a", { href: `#/panel/${TRUWAY.demoTreasury}/${c.id}${c.goal ? `/${c.goal}` : ""}` }, "Panel público")));
}

function emptyAccount(): HTMLElement {
  return h("main", { class: "checkout mine" },
    backLink(),
    h("h1", {}, "Mi fundación"),
    h("div", { class: "card saved-empty" },
      h("p", {}, "Todavía no has entrado a una fundación en este navegador."),
      h("p", { class: "muted" }, "Entra con tu código de acceso, o crea tu primera campaña."),
      h("div", { class: "saved-links" },
        h("a", { href: "#/ingresar" }, "Entrar con mi código"),
        h("a", { href: "#/cobrar" }, "Crear mi primera campaña"))));
}

/** Mi fundación: sus campañas y lo recaudado en cada una, guardadas en su cuenta de la red. */
export function fundacion(): HTMLElement {
  const wallet = restoreDemo("cobrar");
  if (!wallet) return emptyAccount();

  const title = h("h1", {}, "Mi fundación");
  const country = h("p", { class: "muted foundation-country", hidden: true }, "");
  const totalEl = h("div", { class: "amount", "aria-live": "polite" }, "…");
  const list = h("ul", { class: "saved-list", "aria-label": "Tus campañas" });
  const loading = h("p", { class: "muted", role: "status" }, "Buscando tus campañas…");
  const leave = h("button", { class: "btn btn-ghost", type: "button" }, "Salir");
  const email = readEmail(wallet.publicKey);
  leave.addEventListener("click", () => {
    if (!window.confirm(email ? LEAVE_WITH_EMAIL : LEAVE_WITH_CODE)) return;
    forgetDemo("cobrar");
    forgetEmail(wallet.publicKey);
    location.hash = "#/";
  });

  void (async () => {
    const [foundation, rate] = await Promise.all([loadFoundation(wallet), rateOrDefault()]);
    title.textContent = foundation.name || "Mi fundación";
    const countryText = foundation.country ? countryName(foundation.country) : null;
    country.textContent = countryText ?? "";
    country.hidden = !countryText;
    loading.hidden = true;
    let sum = 0n;
    const onTotal = (usdc: bigint) => {
      sum += usdc;
      totalEl.textContent = pesos(sum, rate);
    };
    if (foundation.campaigns.length === 0) {
      totalEl.textContent = pesos(0n, rate);
      list.replaceChildren(h("li", { class: "card saved-empty" }, h("p", {}, "Todavía no tienes campañas."), h("a", { href: "#/cobrar" }, "Crear mi primera campaña")));
      return;
    }
    list.replaceChildren(...foundation.campaigns.map((c) => campaignCard(wallet, foundation.name, c, rate, onTotal)));
  })();

  return h("main", { class: "checkout mine foundation" },
    backLink(),
    title,
    country,
    email ? h("p", { class: "muted foundation-email" }, `Sesión iniciada como ${email}`) : null,
    h("div", { class: "card total-card foundation-total" }, h("p", { class: "muted" }, "Recaudado en todas tus campañas"), totalEl),
    loading,
    list,
    h("a", { class: "btn btn-dark", href: "#/cobrar" }, "Nueva campaña", h("span", { "aria-hidden": "true" }, "→")),
    accessCode(() => demoSecret("cobrar")),
    leave);
}
