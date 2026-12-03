import { BASE_FEE, Memo, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import type { Charge } from "./charge";
import { ASSETS, NETWORK, horizon } from "./network";
import type { Quote } from "./quotes";
import type { Wallet } from "../wallet/types";

export interface PaidResult {
  hash: string;
  ledger: number;
  /** Desde que se envió hasta que la red lo confirmó. */
  elapsedMs: number;
}

/** Arma el pago (directo o con conversión automática), lo firma y lo envía. */
export async function pay(charge: Charge, q: Quote, wallet: Wallet): Promise<PaidResult> {
  const account = await horizon().loadAccount(wallet.publicKey);
  const dest = ASSETS[charge.asset].asset();
  const op =
    q.send === charge.asset
      ? Operation.payment({ destination: charge.to, asset: dest, amount: charge.amount })
      : Operation.pathPaymentStrictReceive({
          sendAsset: ASSETS[q.send].asset(),
          sendMax: q.sendMax,
          destination: charge.to,
          destAsset: dest,
          destAmount: charge.amount,
          path: q.path,
        });
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
    .addOperation(op)
    .addMemo(Memo.text(charge.memo))
    .setTimeout(120)
    .build();
  const signed = TransactionBuilder.fromXDR(await wallet.sign(tx.toXDR()), NETWORK.passphrase);
  const started = performance.now();
  const res = await horizon().submitTransaction(signed);
  return { hash: res.hash, ledger: res.ledger, elapsedMs: performance.now() - started };
}

/**
 * Convierte lo necesario para tener `usdcAmount` dólares digitales en la propia cuenta de quien
 * dona (path payment a sí mismo). Lo usa la donación a Truway, porque `fund()` recibe USDC.
 */
export function convertToUsdc(q: Quote, wallet: Wallet, usdcAmount: string, memo: string): Promise<PaidResult> {
  const self: Charge = { v: 1, to: wallet.publicKey, asset: "USDC", amount: usdcAmount, memo, merchant: "", title: "" };
  return pay(self, q, wallet);
}
