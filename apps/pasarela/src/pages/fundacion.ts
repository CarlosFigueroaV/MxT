import { buildCampaignCharge } from "../lib/campaign-charge";
import { encodeCharge } from "../lib/charge";
import { countryName } from "../lib/countries";
import { forgetEmail, readEmail } from "../lib/credentials";
import { loadFoundation, localFoundation, treasuryFor, type Foundation, type FoundationCampaign } from "../lib/foundation";
import { goalProgress, overallProgress, type GoalProgress } from "../lib/goal";
import { FALLBACK_RATE, copPerUsd } from "../lib/rates";
import { TRUWAY, campaignBalance, campaignDonations, campaignTotal, type Donation } from "../lib/truway";
import { withdraw } from "../lib/withdraw";
import { accessCode } from "../ui/access-code";
import { backLink } from "../ui/back-link";
import { dashSidebar } from "../ui/dash-sidebar";
import { h } from "../ui/dom";
import { firstCampaignInvite } from "../ui/first-campaign";
import { foundationOverview, type OverviewDonation } from "../ui/foundation-overview";
import { goalBar } from "../ui/goal-bar";
import { icon } from "../ui/icons";
import { withdrawBox } from "../ui/withdraw-box";
import { demoSecret, forgetDemo, restoreDemo } from "../wallet/demo";
import type { Wallet } from "../wallet/types";

const LEAVE_WITH_EMAIL = "Saldrás de tu fundación en este navegador. Para volver a entrar necesitarás tu correo y contraseña. ¿Salir?";
const LEAVE_WITH_CODE = "Si sales sin guardar tu código de acceso, no podrás volver a entrar a esta fundación. ¿Salir de todos modos?";

const rateOrDefault = () => copPerUsd().then((r) => r.copPerUsd, () => FALLBACK_RATE);

type OnCampaignData = (c: FoundationCampaign, total: bigint, donations: Donation[]) => void;
type View = "loading" | "welcome" | "dashboard";

/** Una campaña de la fundación: su causa, lo recaudado frente a su meta y a dónde ir desde ahí. */
function campaignCard(wallet: Wallet, foundation: Foundation, c: FoundationCampaign, rate: string, onData: OnCampaignData): HTMLElement {
  const bar = goalBar();
  const status = h("p", { class: "muted", role: "status" }, "Leyendo lo recaudado en Truway…");
  bar.el.hidden = true;
  // Cada campaña lee de la tesorería donde cayeron sus donaciones: la propia de la fundación o la de demostración.
  const treasury = treasuryFor(foundation, c);
  const charge = buildCampaignCharge({ to: wallet.publicKey, name: foundation.name, title: c.title, id: c.id, goal: c.goal, copPerUsd: rate, treasury });
  // Solo se retira de la tesorería propia: la de demostración es compartida por todas las fundaciones.
  const own = treasury !== TRUWAY.demoTreasury;
  let balance = 0n;
  const box = withdrawBox({
    rate,
    withdrawable: own,
    run: (onStep) => {
      const secret = demoSecret("cobrar");
      if (!secret) return Promise.reject(new Error("No encontramos la llave de tu cuenta en este navegador. Entra de nuevo con tu correo o tu código de acceso."));
      return withdraw(wallet, secret, treasury, c.id, balance, onStep);
    },
    onDone: () => load(),
  });
  const load = () => {
    // Si no se pueden leer las donaciones, el total igual se muestra: una falla no esconde la otra.
    const donations = campaignDonations(treasury, c.id).then((page) => page.donations, () => [] as Donation[]);
    const available = own ? campaignBalance(treasury, c.id).catch(() => null) : Promise.resolve(null);
    return Promise.all([campaignTotal(treasury, c.id), donations, available]).then(
      ([total, list, left]) => {
        status.hidden = true;
        bar.el.hidden = false;
        bar.update(goalProgress(total, rate, c.goal));
        if (left !== null) {
          balance = left;
          box.setBalance(left);
        }
        onData(c, total, list);
      },
      () => (status.textContent = "No pudimos leer lo recaudado ahora. Inténtalo de nuevo en un momento."),
    );
  };
  void load();
  return h("li", { class: "card fcampaign" },
    h("div", { class: "fcampaign-head" }, h("strong", {}, c.title || "Campaña sin causa"), h("span", { class: "muted" }, `código ${c.id}`)),
    bar.el,
    status,
    box.el,
    h("div", { class: "saved-links" },
      h("a", { href: `#/campana/${encodeCharge(charge)}` }, "Compartir enlace y QR"),
      h("a", { href: `#/panel/${treasury}/${c.id}${c.goal ? `/${c.goal}` : ""}` }, "Panel público")));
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

/**
 * Mi fundación. Sin campañas es la invitación a crear la primera; con campañas, el panel completo:
 * indicadores, campañas con su meta, gráficas de actividad y donaciones recientes.
 */
export function fundacion(): HTMLElement {
  const wallet = restoreDemo("cobrar");
  if (!wallet) return emptyAccount();

  const title = h("h1", {}, "Mi fundación");
  const country = h("p", { class: "muted foundation-country", hidden: true }, "");
  const invite = firstCampaignInvite();
  const list = h("ul", { class: "saved-list", "aria-label": "Tus campañas" });
  const overview = foundationOverview(list);
  const loading = h("p", { class: "muted", role: "status" }, "Buscando tus campañas…");
  const email = readEmail(wallet.publicKey);
  const leaveAccount = () => {
    if (!window.confirm(email ? LEAVE_WITH_EMAIL : LEAVE_WITH_CODE)) return;
    forgetDemo("cobrar");
    forgetEmail(wallet.publicKey);
    location.hash = "#/";
  };
  // Antes del panel solo hay ← Volver; el código de acceso y Salir viven en la barra lateral del panel.
  const top = h("div", { class: "foundation-top" }, backLink());

  const sidebar = dashSidebar({ email, access: accessCode(() => demoSecret("cobrar")), onLeave: leaveAccount });
  const dashboard = h("div", { class: "fdash", hidden: true },
    sidebar.el,
    h("section", { class: "fdash-main" },
      h("header", { class: "fdash-head" },
        h("div", {}, title, country),
        h("a", { class: "btn btn-primary fdash-new", href: "#/cobrar" }, icon("plus", 18), "Nueva campaña")),
      overview.el));
  invite.el.hidden = true;

  const main = h("main", { class: "checkout mine foundation" }, top, loading, invite.el, dashboard);
  const setView = (view: View) => {
    loading.hidden = view !== "loading";
    invite.el.hidden = view !== "welcome";
    dashboard.hidden = view !== "dashboard";
    top.hidden = view === "dashboard";
    main.classList.toggle("fdash-mode", view === "dashboard");
    main.classList.toggle("welcome-mode", view === "welcome");
  };

  const results = new Map<string, { total: bigint; goal: GoalProgress; donations: OverviewDonation[] }>();
  let current: Foundation = { name: "", campaigns: [] };
  const draw = (rate: string) => {
    const all = [...results.values()];
    overview.update({
      campaigns: current.campaigns.length,
      totalUsdc: all.reduce((sum, r) => sum + r.total, 0n),
      donations: all.flatMap((r) => r.donations),
      rate,
      progress: overallProgress(all.map((r) => r.goal)),
    });
  };
  const show = (f: Foundation, rate: string) => {
    current = f;
    results.clear();
    invite.setName(f.name);
    if (f.campaigns.length === 0) return setView("welcome");
    title.textContent = f.name || "Mi fundación";
    sidebar.setName(f.name);
    const countryText = f.country ? countryName(f.country) : null;
    country.textContent = countryText ?? "";
    country.hidden = !countryText;
    draw(rate);
    const onData: OnCampaignData = (c, total, donations) => {
      results.set(c.id, { total, goal: goalProgress(total, rate, c.goal), donations: donations.map((d) => ({ ...d, campaign: c.title })) });
      draw(rate);
    };
    list.replaceChildren(...f.campaigns.map((c) => campaignCard(wallet, f, c, rate, onData)));
    setView("dashboard");
  };

  // Lo recordado en este navegador se usa al instante; la red solo confirma o completa.
  const local = localFoundation(wallet.publicKey);
  if (local.campaigns.length === 0 && local.name) {
    invite.setName(local.name);
    setView("welcome");
  } else {
    setView("loading");
  }
  void Promise.all([loadFoundation(wallet), rateOrDefault()]).then(([f, rate]) => show(f, rate));

  return main;
}
