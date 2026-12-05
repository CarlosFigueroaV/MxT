import { formatStroops, toStroops } from "../lib/amounts";
import { decodeCharge, type Charge } from "../lib/charge";
import { userMessage } from "../lib/errors";
import { saveDonation } from "../lib/my-donations";
import { ASSETS, NETWORK, horizon } from "../lib/network";
import { convertToUsdc, pay } from "../lib/payments";
import { quote, type Quote } from "../lib/quotes";
import { goalProgress } from "../lib/goal";
import { copPerUsd } from "../lib/rates";
import { NOT_OFFICIAL_TREASURY, campaignTotal, fundDonation, isOfficialTreasury } from "../lib/truway";
import { amountPicker } from "../ui/amount-picker";
import { goalBar } from "../ui/goal-bar";
import { assetPicker } from "../ui/asset-picker";
import { celebrate } from "../ui/celebrate";
import { h, mount } from "../ui/dom";
import { moneyRoute } from "../ui/money-route";
import { renderSteps } from "../ui/progress";
import { createDemo, forgetDemo, restoreDemo } from "../wallet/demo";
import { connectFreighter } from "../wallet/freighter";
import type { Wallet } from "../wallet/types";

const back = () => h("a", { href: "#/", class: "muted" }, "← Volver");
const seconds = (ms: number) => (ms / 1000).toFixed(1).replace(".", ",");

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

/**
 * Donar: tarjeta de la fundación, monto en pesos, con qué donar (con cotización en vivo), ruta
 * animada del dinero, cuenta de prueba en un clic (o Freighter) y pasos hasta "¡Gracias!".
 */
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
  const btn = h("button", { class: "btn btn-primary", disabled: true }, "Elige un monto");
  let destAmount: string | null = charge.amount;
  let label = `${formatStroops(toStroops(charge.amount))} ${ASSETS[charge.asset].code}`;
  let current: Quote | null = null;
  let blocked = false;
  let wallet: Wallet | null = restoreDemo("pagar");

  /**
   * Muestra por qué falló. Si la cuenta de prueba guardada ya gastó su saldo, ofrece empezar con una
   * nueva (con Freighter no: esa billetera es de la persona).
   */
  function showFailure(e: unknown): void {
    const message = h("p", { style: "color:var(--coral)" }, userMessage(e));
    if (wallet?.kind !== "demo") {
      status.replaceChildren(message);
      refreshButton();
      return;
    }
    const fresh = h("button", { class: "btn btn-ghost", type: "button" }, "Probar con una cuenta de prueba nueva");
    fresh.addEventListener("click", () => {
      forgetDemo("pagar");
      wallet = null;
      status.replaceChildren(h("p", { class: "muted" }, "Listo: tu próxima donación usa una cuenta de prueba nueva, con saldo."));
    });
    status.replaceChildren(message, fresh);
    refreshButton();
  }

  function refreshButton(): void {
    btn.disabled = blocked || !destAmount || !current;
    btn.textContent = destAmount ? `Donar ${label}` : "Elige un monto";
  }

  const route = moneyRoute(charge.merchant);
  route.set(charge.asset, charge.asset);
  const picker = assetPicker(charge.asset, (q) => {
    current = q;
    if (q) route.set(q.send, q.dest);
    refreshButton();
  });
  const amountEl =
    charge.asset === "USDC"
      ? amountPicker(charge.treasury ? null : charge.amount, (usdc, pesos) => {
          destAmount = usdc;
          label = pesos;
          picker.setAmount(usdc);
          refreshButton();
        })
      : h("div", { class: "amount" }, label);
  if (charge.asset !== "USDC") picker.setAmount(charge.amount);

  // Cuánto lleva la campaña hacia su meta (o recaudado, si no tiene límite), leído de Truway.
  const progress = charge.treasury ? goalBar() : null;
  let rate = "3440";
  if (progress && charge.treasury) {
    const treasury = charge.treasury;
    void Promise.all([campaignTotal(treasury, charge.campaign ?? charge.memo), copPerUsd()])
      .then(([total, r]) => {
        rate = r.copPerUsd;
        progress.update(goalProgress(total, rate, charge.goal));
      })
      .catch(() => (progress.el.hidden = true));
  }

  const block = (problem: string) => {
    blocked = true;
    refreshButton();
    status.replaceChildren(h("p", { style: "color:var(--coral)" }, problem));
  };
  void checkReceiver(charge).then((problem) => problem && block(problem));
  // Un enlace manipulado podría apuntar a otro contrato: se avisa antes de que alguien intente
  // donar. Si la red falla aquí no se bloquea; fundDonation() vuelve a verificar al donar.
  if (charge.treasury) {
    void isOfficialTreasury(charge.treasury).then((ok) => ok || block(NOT_OFFICIAL_TREASURY), () => undefined);
  }

  const freighter = h("button", { class: "btn btn-ghost", type: "button" }, "Ya tengo billetera Freighter");
  freighter.addEventListener("click", async () => {
    try {
      wallet = await connectFreighter();
      freighter.textContent = `Freighter conectada · ${wallet.publicKey.slice(0, 4)}…${wallet.publicKey.slice(-4)}`;
      freighter.disabled = true;
    } catch (e) {
      status.replaceChildren(h("p", { style: "color:var(--coral)" }, (e as Error).message));
    }
  });

  btn.addEventListener("click", async () => {
    if (!destAmount || !current) return;
    btn.disabled = true;
    const donation: Charge = { ...charge, amount: destAmount };
    const chosen = current;
    if (charge.treasury) return donateToTruway(donation, chosen);
    const steps = [
      ...(wallet ? [] : ["Creando tu cuenta de prueba (gratis)"]),
      "Preparando tu donación",
      "Enviando a la red Stellar",
      "Confirmado",
    ];
    const show = (step: string) => renderSteps(status, steps, steps.indexOf(step));
    try {
      if (!wallet) {
        show(steps[0]);
        wallet = await createDemo("pagar", () => undefined);
      }
      show("Preparando tu donación");
      const fresh = (await quote(chosen.send, donation.asset, donation.amount)) ?? chosen;
      show("Enviando a la red Stellar");
      const paid = await pay(donation, fresh, wallet);
      renderSteps(status, steps, steps.length);
      picker.stop();
      celebrate();
      mount(
        root,
        h("div", { class: "success", "aria-live": "polite" },
          h("div", { class: "check" }, "✓"),
          h("h1", {}, `¡Gracias por donar ${label}!`),
          h("p", {}, `${charge.merchant} recibió ${formatStroops(toStroops(donation.amount))} dólares digitales en su cuenta.`),
          h("p", { class: "muted" }, `La red lo confirmó en ${seconds(paid.elapsedMs)} s · costo de la red: 0,00001 XLM`),
          h("a", { href: NETWORK.explorerTx(paid.hash), target: "_blank", rel: "noopener" }, "Ver el comprobante público en Stellar")),
      );
    } catch (e) {
      showFailure(e);
    }
  });

  /**
   * Donación registrada en Truway: si se dona en lumens, primero se convierten a dólares
   * digitales en la cuenta de quien dona; luego `fund()` los deposita en la tesorería de la
   * fundación y el contrato emite el evento público `project_funded`.
   */
  async function donateToTruway(donation: Charge, chosen: Quote): Promise<void> {
    const converts = chosen.send !== "USDC";
    const steps = [
      ...(wallet ? [] : ["Creando tu cuenta de prueba (gratis)"]),
      ...(converts ? ["Convirtiendo tus lumens a dólares digitales"] : []),
      "Registrando tu donación en Truway",
      "Confirmado",
    ];
    const show = (step: string) => renderSteps(status, steps, steps.indexOf(step));
    try {
      if (!wallet) {
        show(steps[0]);
        wallet = await createDemo("pagar", () => undefined);
      }
      if (converts) {
        show("Convirtiendo tus lumens a dólares digitales");
        const fresh = (await quote(chosen.send, "USDC", donation.amount)) ?? chosen;
        await convertToUsdc(fresh, wallet, donation.amount, donation.memo);
      }
      show("Registrando tu donación en Truway");
      const reg = await fundDonation(wallet, donation.treasury!, donation.campaign ?? donation.memo, donation.amount);
      renderSteps(status, steps, steps.length);
      picker.stop();
      celebrate();
      const campaignId = donation.campaign ?? donation.memo;
      saveDonation({
        hash: reg.hash,
        label,
        foundation: charge.merchant,
        cause: charge.title,
        at: new Date().toISOString(),
        panel: `#/panel/${donation.treasury}/${campaignId}${charge.goal ? `/${charge.goal}` : ""}`,
      });
      // La barra arranca en lo que había y avanza con esta donación.
      const after = goalBar();
      after.update(goalProgress(reg.total - toStroops(donation.amount), rate, charge.goal));
      window.setTimeout(() => after.update(goalProgress(reg.total, rate, charge.goal)), 300);
      mount(
        root,
        h("div", { class: "success", "aria-live": "polite" },
          h("div", { class: "check" }, "✓"),
          h("h1", {}, `¡Gracias por donar ${label}!`),
          h("p", {}, `Tu donación quedó registrada en Truway: ${formatStroops(toStroops(donation.amount))} dólares digitales para ${charge.merchant}.`),
          h("div", { class: "card", style: "text-align:left" }, after.el),
          h("p", { class: "muted" }, `Confirmado por la red en ${seconds(reg.elapsedMs)} s`),
          h("a", { class: "btn btn-primary", href: `#/recibo/${reg.hash}`, style: "display:grid;place-items:center;text-decoration:none;margin-top:12px" }, "Ver mi comprobante"),
          h("a", { href: NETWORK.explorerTx(reg.hash), target: "_blank", rel: "noopener" }, "Ver el registro público en Stellar"),
          h("a", { class: "btn btn-ghost", href: `#/panel/${donation.treasury}/${donation.campaign ?? donation.memo}${charge.goal ? `/${charge.goal}` : ""}`, style: "display:grid;place-items:center;text-decoration:none;margin-top:12px" }, "Ver todas las donaciones de la campaña")),
      );
    } catch (e) {
      showFailure(e);
    }
  }

  mount(
    root,
    back(),
    h("div", { class: "merchant" },
      h("div", { class: "avatar" }, charge.merchant.slice(0, 1).toUpperCase()),
      h("div", {}, h("strong", {}, charge.merchant), h("div", { class: "declared" }, "nombre declarado por la fundación"))),
    h("h1", { class: "donar-title" }, charge.title || "Donación"),
    progress ? h("div", { class: "card" }, progress.el) : null,
    amountEl,
    picker.el,
    route.el,
    btn,
    wallet ? null : freighter,
    h("p", { class: "muted", style: "text-align:center;font-size:14px" }, "¿Nunca has usado una billetera? No pasa nada: creamos una cuenta de prueba por ti al donar."),
    status,
  );
  refreshButton();
  return root;
}
