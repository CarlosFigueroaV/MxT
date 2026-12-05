import { BASE_FEE, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { toStroops } from "../lib/amounts";
import { ASSETS, NETWORK, horizon } from "../lib/network";
import type { AssetId } from "../lib/network";
import type { Wallet } from "./types";

const NO_FUNDS = "No pudimos darte saldo de prueba. Inténtalo en un minuto.";
const NO_USDC = "Tu billetera no tiene suficientes dólares digitales de prueba. Elige lumens en «¿Con qué donas?».";

const isNotFound = (e: unknown) => (e as { response?: { status?: number } } | null)?.response?.status === 404;

/**
 * Deja lista la billetera de quien dona (por ejemplo Freighter) para pagar en la red de pruebas:
 * si la cuenta no existe le pide saldo de prueba a Friendbot, activa los dólares digitales (firma la
 * persona) y, si va a pagar con dólares digitales, revisa que le alcancen (`sendAmount` es lo que va a gastar). La cuenta de prueba que
 * crea la pasarela ya sale lista y no pasa por aquí.
 */
export async function prepareWallet(wallet: Wallet, sendWith: AssetId, sendAmount: string): Promise<void> {
  const server = horizon();
  const load = async () => {
    try {
      return await server.loadAccount(wallet.publicKey);
    } catch (e) {
      if (!isNotFound(e)) throw e;
      const res = await fetch(`${NETWORK.friendbotUrl}/?addr=${wallet.publicKey}`);
      if (!res.ok) throw new Error(NO_FUNDS);
      return server.loadAccount(wallet.publicKey);
    }
  };
  const account = await load();
  const usdc = ASSETS.USDC.asset();
  const line = account.balances.find((b) => "asset_code" in b && b.asset_code === usdc.code && b.asset_issuer === usdc.issuer);
  // Primero el saldo y después la firma: no se le pide a la persona activar los dólares digitales
  // (una firma y un costo de red) para luego decirle que no le alcanzan.
  if (sendWith === "USDC" && toStroops(line && "balance" in line ? line.balance : "0") < toStroops(sendAmount)) throw new Error(NO_USDC);

  if (!line) {
    const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
      .addOperation(Operation.changeTrust({ asset: usdc }))
      .setTimeout(60)
      .build();
    await server.submitTransaction(TransactionBuilder.fromXDR(await wallet.sign(tx.toXDR()), NETWORK.passphrase));
  }
}
