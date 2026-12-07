import { STROOPS_PER_UNIT, formatStroops, mulDiv, roundPesos, toStroops } from "../lib/amounts";
import { savedDonations } from "../lib/my-donations";
import { NETWORK } from "../lib/network";
import { ReceiptError, fetchReceipt, type Receipt } from "../lib/receipt";
import { copPerUsd } from "../lib/rates";
import { TRUWAY } from "../lib/truway";
import { backLink } from "../ui/back-link";
import { h, mount } from "../ui/dom";

const WHEN = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });
const short = (id: string) => `${id.slice(0, 5)}…${id.slice(-5)}`;
const external = (href: string, text: string, label: string) => h("a", { href, target: "_blank", rel: "noopener", "aria-label": label }, text);

const row = (label: string, value: Node | string) => h("div", { class: "receipt-row" }, h("dt", {}, label), h("dd", {}, value));

/** Intenta copiar `text`; devuelve si lo logró (el portapapeles exige HTTPS o localhost). */
async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function voucher(receipt: Receipt, rate: string): HTMLElement {
  // El contrato solo guarda dólares digitales (USDC), nunca los pesos exactos que se pagaron. Si
  // esta donación se hizo desde este navegador, usamos el monto en pesos tal como se mostró al
  // donar (guardado en "Mis donaciones"); si no, se estima con la tasa de hoy y se avisa que es
  // aproximado, porque pudo pagarse con otra tasa (por ejemplo, vía Pollar en otro momento).
  const saved = savedDonations().find((d) => d.hash === receipt.hash);
  const pesos = saved?.label ?? `$${formatStroops(roundPesos(mulDiv(receipt.amount, toStroops(rate), STROOPS_PER_UNIT)), 0)}`;
  const pesosNote = saved ? null : h("p", { class: "muted" }, "Equivalente aproximado a la tasa de hoy; puede no coincidir con lo que pagaste.");
  const link = h("button", { class: "btn btn-ghost", type: "button" }, "Copiar enlace del comprobante");
  link.addEventListener("click", async () => {
    link.textContent = (await copy(location.href)) ? "¡Enlace copiado!" : "Copia el enlace desde la barra del navegador";
  });
  return h("article", { class: "receipt" },
    h("div", { class: "success" },
      h("div", { class: "check", "aria-hidden": "true" }, "✓"),
      h("h1", {}, h("strong", {}, "Tu donación quedó registrada en Truway")),
      h("p", { class: "muted" }, "Este comprobante se lee directamente de la red Stellar. Nadie lo puede editar ni borrar.")),
    h("div", { class: "card receipt-card" },
      h("p", { class: "muted" }, "Donación"),
      h("div", { class: "amount" }, pesos),
      h("p", { class: "muted" }, `${formatStroops(receipt.amount)} dólares digitales · al cambio de hoy`),
      pesosNote,
      h("dl", { class: "receipt-rows" },
        row("Fecha", WHEN.format(new Date(receipt.at))),
        row("De", external(NETWORK.explorerAccount(receipt.from), short(receipt.from), "Ver la cuenta de quien donó en Stellar")),
        row("Para la tesorería", external(TRUWAY.explorerContract(receipt.treasury), short(receipt.treasury), "Ver la tesorería de la fundación en Stellar")),
        row("Costo de la red", `${formatStroops(receipt.networkFee, 4)} XLM`),
        row("Confirmada en el bloque", `#${receipt.ledger}`),
        row("Código", h("code", {}, short(receipt.hash))))),
    h("a", { class: "btn btn-primary", href: NETWORK.explorerTx(receipt.hash), target: "_blank", rel: "noopener" }, "Verificar en Stellar Expert", h("span", { "aria-hidden": "true" }, "↗")),
    link);
}

/**
 * Comprobante público de una donación (`#/recibo/<hash>`): se lee de Horizon y cualquiera puede
 * abrirlo para verificar que la donación quedó registrada en Truway.
 */
export function recibo(hash: string): HTMLElement {
  const root = h("main", { class: "checkout" });
  const back = backLink();
  mount(root, back, h("p", { class: "muted", role: "status", "aria-live": "polite" }, "Buscando tu donación en la red Stellar…"));

  void (async () => {
    try {
      const [receipt, rate] = await Promise.all([fetchReceipt(hash), copPerUsd().then((r) => r.copPerUsd)]);
      if (!root.isConnected) return;
      mount(root, back, voucher(receipt, rate));
    } catch (e) {
      const message = e instanceof ReceiptError ? e.message : "No pudimos leer el comprobante. Inténtalo de nuevo en un momento.";
      mount(root, back, h("h1", {}, "No encontramos este comprobante"), h("p", { class: "muted", role: "alert" }, message));
    }
  })();
  return root;
}
