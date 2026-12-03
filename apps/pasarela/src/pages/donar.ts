import { formatStroops, toStroops } from "../lib/amounts";
import { decodeCharge, type Charge } from "../lib/charge";
import { friendlyError } from "../lib/errors";
import { ASSETS, NETWORK, horizon } from "../lib/network";
import { pay } from "../lib/payments";
import { quote } from "../lib/quotes";
import { h, mount } from "../ui/dom";
import { createDemo, restoreDemo } from "../wallet/demo";
import type { Wallet } from "../wallet/types";

const back = () => h("a", { href: "#/", class: "muted" }, "← Volver");

/** Revisa que la cuenta de quien recibe exista y acepte dólares digitales. */
async function checkReceiver(charge: Charge): Promise<string | null> {
  try {
    const account = await horizon().loadAccount(charge.to);
    const usdc = ASSETS.USDC.asset();
    const accepts = account.balances.some((b) => "asset_code" in b && b.asset_code === usdc.code && b.asset_issuer === usdc.issuer);
    return accepts || charge.asset !== "USDC" ? null : "La cuenta de quien recibe todavía no acepta dólares digitales.";
  } catch {
    return "No encontramos la cuenta de quien recibe en la red.";
  }
}

/** Donar / pagar un cobro: tarjeta de quien recibe, cuenta de prueba en un clic y confirmar. */
export function donar(encoded: string): HTMLElement {
  const root = h("main", { class: "checkout" });
  let charge: Charge;
  try {
    charge = decodeCharge(encoded);
  } catch (e) {
    mount(root, back(), h("h1", {}, "Este enlace no funciona"), h("p", { class: "muted" }, (e as Error).message));
    return root;
  }

  const status = h("div", { class: "status", "aria-live": "polite" });
  const btn = h("button", { class: "btn btn-primary" }, "Confirmar y donar");
  const row = (text: string, state: "active" | "done") => h("div", { class: `status-row ${state}` }, state === "done" ? "✓ " : "• ", text);

  void checkReceiver(charge).then((problem) => {
    if (!problem) return;
    btn.disabled = true;
    status.replaceChildren(h("p", { style: "color:var(--coral)" }, problem));
  });

  btn.addEventListener("click", async () => {
    btn.disabled = true;
    try {
      let wallet: Wallet | null = restoreDemo("pagar");
      if (!wallet) {
        status.replaceChildren(row("Creando tu cuenta de prueba", "active"));
        wallet = await createDemo("pagar", () => undefined);
      }
      status.replaceChildren(row("Confirmando", "active"));
      const q = await quote("USDC", charge.asset, charge.amount);
      if (!q) throw new Error("Ahora mismo no hay cómo convertir esa moneda.");
      status.replaceChildren(row("Enviando tu pago", "active"));
      const paid = await pay(charge, q, wallet);
      mount(
        root,
        h("div", { class: "success", "aria-live": "polite" },
          h("div", { class: "check" }, "✓"),
          h("h1", {}, "¡Gracias!"),
          h("p", {}, `Enviaste ${formatStroops(toStroops(charge.amount))} dólares digitales a ${charge.merchant}.`),
          h("p", { class: "muted" }, `Confirmado en ${(paid.elapsedMs / 1000).toFixed(1)} s`),
          h("a", { href: NETWORK.explorerTx(paid.hash), target: "_blank", rel: "noopener" }, "Ver el comprobante público en Stellar")),
      );
    } catch (e) {
      const known = e instanceof Error && !("response" in e) ? e.message : friendlyError(e);
      status.replaceChildren(h("p", { style: "color:var(--coral)" }, known));
      btn.disabled = false;
    }
  });

  mount(
    root,
    back(),
    h("span", { class: "badge-testnet" }, "Red de pruebas · dinero sin valor real"),
    h("div", { class: "merchant" },
      h("div", { class: "avatar" }, charge.merchant.slice(0, 1).toUpperCase()),
      h("div", {}, h("strong", {}, charge.merchant), h("div", { class: "declared" }, "nombre declarado por quien cobra"))),
    h("p", { class: "muted" }, charge.title || "Donación"),
    h("div", { class: "amount" }, `${formatStroops(toStroops(charge.amount))} USDC`),
    h("p", { class: "muted" }, "dólares digitales · siempre valen 1 dólar"),
    btn,
    status,
  );
  return root;
}
