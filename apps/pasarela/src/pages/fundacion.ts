import { buildCampaignCharge } from "../lib/campaign-charge";
import { encodeCharge } from "../lib/charge";
import { countryName } from "../lib/countries";
import { forgetEmail, readEmail } from "../lib/credentials";
import { loadFoundation, localFoundation, type Foundation, type FoundationCampaign } from "../lib/foundation";
import { goalProgress } from "../lib/goal";
import { copPerUsd } from "../lib/rates";
import { TRUWAY, campaignDonations, campaignTotal, type Donation } from "../lib/truway";
import { accessCode } from "../ui/access-code";
import { backLink } from "../ui/back-link";
import { h } from "../ui/dom";
import { foundationOverview, type OverviewDonation } from "../ui/foundation-overview";
import { goalBar } from "../ui/goal-bar";
import { demoSecret, forgetDemo, restoreDemo } from "../wallet/demo";
import type { Wallet } from "../wallet/types";

const DEFAULT_RATE = "3440";
const LEAVE_WITH_EMAIL = "Saldrás de tu fundación en este navegador. Para volver a entrar necesitarás tu correo y contraseña. ¿Salir?";
const LEAVE_WITH_CODE = "Si sales sin guardar tu código de acceso, no podrás volver a entrar a esta fundación. ¿Salir de todos modos?";

const rateOrDefault = () => copPerUsd().then((r) => r.copPerUsd, () => DEFAULT_RATE);

type OnCampaignData = (c: FoundationCampaign, total: bigint, donations: Donation[]) => void;

/** Una campaña de la fundación: su causa, lo recaudado frente a su meta y a dónde ir desde ahí. */
function campaignCard(wallet: Wallet, name: string, c: FoundationCampaign, rate: string, onData: OnCampaignData): HTMLElement {
  const bar = goalBar();
  const status = h("p", { class: "muted", role: "status" }, "Leyendo lo recaudado en Truway…");
  bar.el.hidden = true;
  const charge = buildCampaignCharge({ to: wallet.publicKey, name, title: c.title, id: c.id, goal: c.goal, copPerUsd: rate });
  // Si no se pueden leer las donaciones, el total igual se muestra: una falla no esconde la otra.
  const donations = campaignDonations(TRUWAY.demoTreasury, c.id).then((page) => page.donations, () => [] as Donation[]);
  Promise.all([campaignTotal(TRUWAY.demoTreasury, c.id), donations]).then(
    ([total, list]) => {
      status.hidden = true;
      bar.el.hidden = false;
      bar.update(goalProgress(total, rate, c.goal));
      onData(c, total, list);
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
      h("p", { class: "muted" }, "Inicia sesión con tu correo o con tu código de acceso, o crea tu primera campaña."),
      h("div", { class: "saved-links" },
        h("a", { href: "#/ingresar" }, "Iniciar sesión"),
        h("a", { href: "#/cobrar" }, "Crear mi primera campaña"))));
}

/** Mi fundación: el panel completo desde el inicio (en cero si aún no hay donaciones) y sus campañas. */
export function fundacion(): HTMLElement {
  const wallet = restoreDemo("cobrar");
  if (!wallet) return emptyAccount();

  const title = h("h1", {}, "Mi fundación");
  const country = h("p", { class: "muted foundation-country", hidden: true }, "");
  const overview = foundationOverview();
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

  // Sin campañas solo hay indicadores y el botón para crear la primera; la actividad llega con la primera campaña.
  const newCampaign = h("a", { class: "btn btn-dark", href: "#/cobrar", hidden: true }, "Nueva campaña", h("span", { "aria-hidden": "true" }, "→"));
  const campaignsHeading = h("h2", { hidden: true }, "Tus campañas");
  const activity = h("section", { class: "overview-activity", hidden: true }, h("h2", {}, "Actividad"), overview.charts);
  overview.recent.hidden = true;

  const results = new Map<string, { total: bigint; donations: OverviewDonation[] }>();
  let current: Foundation = { name: "", campaigns: [] };
  const draw = (rate: string) => {
    const all = [...results.values()];
    const donations = all.flatMap((r) => r.donations);
    overview.update({ campaigns: current.campaigns.length, totalUsdc: all.reduce((sum, r) => sum + r.total, 0n), donations, rate });
    overview.recent.hidden = donations.length === 0;
    activity.hidden = campaignsHeading.hidden = current.campaigns.length === 0;
  };
  const showHeader = (f: Foundation) => {
    title.textContent = f.name || "Mi fundación";
    const countryText = f.country ? countryName(f.country) : null;
    country.textContent = countryText ?? "";
    country.hidden = !countryText;
  };
  const showEmpty = () => {
    loading.hidden = true;
    newCampaign.hidden = true;
    list.replaceChildren(h("li", { class: "empty-cta" }, h("a", { class: "btn btn-dark", href: "#/cobrar" }, "Crear mi primera campaña")));
  };
  const show = (f: Foundation, rate: string) => {
    current = f;
    results.clear();
    showHeader(f);
    draw(rate);
    if (f.campaigns.length === 0) return showEmpty();
    loading.hidden = true;
    newCampaign.hidden = false;
    const onData: OnCampaignData = (c, total, donations) => {
      results.set(c.id, { total, donations: donations.map((d) => ({ ...d, campaign: c.title })) });
      draw(rate);
    };
    list.replaceChildren(...f.campaigns.map((c) => campaignCard(wallet, f.name, c, rate, onData)));
  };

  // Lo recordado en este navegador se pinta al instante; la red solo confirma o completa.
  const local = localFoundation(wallet.publicKey);
  if (local.name || local.campaigns.length > 0) {
    current = local;
    showHeader(local);
    draw(DEFAULT_RATE);
    if (local.campaigns.length === 0) showEmpty();
  }
  void Promise.all([loadFoundation(wallet), rateOrDefault()]).then(([f, rate]) => show(f, rate));

  return h("main", { class: "checkout mine foundation" },
    backLink(),
    title,
    country,
    email ? h("p", { class: "muted foundation-email" }, `Sesión iniciada como ${email}`) : null,
    h("div", { class: "foundation-actions" }, accessCode(() => demoSecret("cobrar")), leave),
    overview.kpis,
    h("section", { class: "overview-campaigns" }, campaignsHeading, loading, list),
    newCampaign,
    activity,
    overview.recent);
}
