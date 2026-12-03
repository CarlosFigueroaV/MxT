import { Asset } from "@stellar/stellar-sdk";
import { fromStroops, toStroops, withSlippage } from "./amounts";
import { ASSETS, horizon, type AssetId } from "./network";

/** Cuánto paga el cliente en `send` para que el comercio reciba exactamente `destAmount`. */
export interface Quote {
  send: AssetId;
  sendAmount: string;
  /** Máximo que se firma: cotización + 1 %, por si el precio se mueve. */
  sendMax: string;
  dest: AssetId;
  destAmount: string;
  path: Asset[];
  at: number;
}

const SLIPPAGE_BPS = 100;

export async function quote(send: AssetId, dest: AssetId, destAmount: string): Promise<Quote | null> {
  if (send === dest) {
    return { send, sendAmount: destAmount, sendMax: destAmount, dest, destAmount, path: [], at: Date.now() };
  }
  const page = await horizon()
    .strictReceivePaths([ASSETS[send].asset()], ASSETS[dest].asset(), destAmount)
    .call();
  const best = page.records
    .map((r) => ({ r, cost: toStroops(r.source_amount) }))
    .sort((a, b) => (a.cost < b.cost ? -1 : 1))[0];
  if (!best) return null;
  const path = best.r.path.map((p) =>
    p.asset_type === "native" ? Asset.native() : new Asset(p.asset_code, p.asset_issuer),
  );
  return {
    send,
    sendAmount: best.r.source_amount,
    sendMax: fromStroops(withSlippage(best.cost, SLIPPAGE_BPS)),
    dest,
    destAmount,
    path,
    at: Date.now(),
  };
}
