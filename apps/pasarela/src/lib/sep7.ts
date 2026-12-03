import type { Charge } from "./charge";
import { NETWORK, USDC_ISSUER } from "./network";

/**
 * URI SEP-7 (`web+stellar:pay`): billeteras como LOBSTR o Freighter abren el pago ya lleno al
 * escanear el QR. https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0007.md
 */
export function payUri(charge: Charge): string {
  const params: [string, string][] = [
    ["destination", charge.to],
    ["amount", charge.amount],
  ];
  if (charge.asset === "USDC") params.push(["asset_code", "USDC"], ["asset_issuer", USDC_ISSUER]);
  params.push(["memo", charge.memo], ["memo_type", "MEMO_TEXT"]);
  const msg = [charge.merchant, charge.title].filter(Boolean).join(": ").slice(0, 300);
  if (msg) params.push(["msg", msg]);
  params.push(["network_passphrase", NETWORK.passphrase]);
  return "web+stellar:pay?" + params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
}
