import { STROOPS_PER_UNIT, formatStroops, mulDiv, toStroops } from "../lib/amounts";
import { NETWORK } from "../lib/network";
import { copPerUsd } from "../lib/rates";
import { campaignDonations, campaignTotal, type Donation } from "../lib/truway";
import { goalProgress } from "../lib/goal";
import { h } from "./dom";
import { goalBar } from "./goal-bar";

const REFRESH_MS = 6000;
const ago = new Intl.RelativeTimeFormat("es", { numeric: "auto" });

function timeAgo(iso: string): string {
  const s = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  if (s > -60) return ago.format(s, "second");
  if (s > -3600) return ago.format(Math.round(s / 60), "minute");
  if (s > -86400) return ago.format(Math.round(s / 3600), "hour");
  return ago.format(Math.round(s / 86400), "day");
}

const short = (id: string) => `${id.slice(0, 4)}…${id.slice(-4)}`;

/**
 * Total donado (en pesos primero), número de donaciones y lista en vivo de la campaña, leídos
 * de Truway: el total sale de `funds()` y la lista de los eventos `project_funded`. Se renueva
 * cada 6 s y deja de consultar cuando el elemento sale de la pantalla.
 */
export function campaignLive(treasury: string, campaign: string, goal?: string): HTMLElement {
  let rate = "3440";
  let total = 0n;
  let since: number | undefined;
  const seen = new Map<string, Donation>();
  const totalEl = h("div", { class: "amount", "aria-live": "polite" }, "…");
  const usdEl = h("p", { class: "muted" }, "Leyendo el registro en Truway…");
  const countEl = h("span", { class: "count-pill" }, "0 donaciones");
  const bar = goalBar();
  const list = h("ol", { class: "feed", "aria-live": "polite", "aria-label": "Donaciones recientes" });
  const el = h("section", { class: "campaign-live" },
    h("div", { class: "card total-card" }, h("p", { class: "muted" }, "Total donado"), totalEl, bar.el, usdEl, countEl),
    h("h2", {}, "Donaciones en vivo"),
    list);

  const pesos = (usdc: bigint) => `$${formatStroops(mulDiv(usdc, toStroops(rate), STROOPS_PER_UNIT), 0)}`;

  const draw = (fresh: Set<string>) => {
    totalEl.textContent = pesos(total);
    bar.update(goalProgress(total, rate, goal));
    usdEl.textContent = `≈ ${formatStroops(total)} dólares digitales, guardados en la tesorería Truway de la fundación`;
    countEl.textContent = seen.size === 1 ? "1 donación" : `${seen.size} donaciones`;
    const items = [...seen.values()].sort((a, b) => b.at.localeCompare(a.at));
    if (items.length === 0) {
      list.replaceChildren(h("li", { class: "feed-empty muted" }, "Todavía no hay donaciones. ¡Comparte el enlace!"));
      return;
    }
    list.replaceChildren(
      ...items.map((d) =>
        h("li", { class: `feed-item${fresh.has(d.txHash) ? " new" : ""}` },
          h("span", { class: "feed-dot", "aria-hidden": "true" }, "♥"),
          h("div", {},
            h("strong", {}, `Alguien donó ${pesos(d.amount)}`),
            h("div", { class: "muted" }, `${formatStroops(d.amount)} USDC · ${short(d.from)} · ${timeAgo(d.at)}`)),
          h("a", { href: NETWORK.explorerTx(d.txHash), target: "_blank", rel: "noopener", "aria-label": "Ver el registro en Stellar" }, "Ver"))),
    );
  };

  const refresh = async () => {
    try {
      const [t, page] = await Promise.all([campaignTotal(treasury, campaign), campaignDonations(treasury, campaign, since)]);
      const fresh = new Set<string>();
      for (const d of page.donations) {
        if (!seen.has(d.txHash)) {
          if (since !== undefined) fresh.add(d.txHash);
          seen.set(d.txHash, d);
        }
      }
      total = t;
      since = page.latestLedger;
      draw(fresh);
    } catch {
      usdEl.textContent = "No pudimos leer el registro ahora; reintentamos en unos segundos.";
    }
  };

  void copPerUsd().then((r) => {
    rate = r.copPerUsd;
    draw(new Set());
  });
  void refresh();
  const timer = window.setInterval(() => {
    if (!el.isConnected) return window.clearInterval(timer);
    void refresh();
  }, REFRESH_MS);
  return el;
}
