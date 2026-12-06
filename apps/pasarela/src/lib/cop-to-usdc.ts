import { Asset, BASE_FEE, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { ASSETS, NETWORK, horizon } from "./network";
import { POLLAR } from "./pollar";
import type { Wallet } from "../wallet/types";

/**
 * Cambia COP (el peso digital de prueba que entrega Pollar) por USDC en la cuenta de quien dona. Lo hace con
 * un path payment: la red encuentra la mejor ruta (normalmente pasando por XLM) y la ejecuta en una sola
 * transacción. Solo testnet.
 */
export interface Converted {
  hash: string;
  /** COP gastados. */
  cop: string;
  /** USDC recibidos. */
  usdc: string;
}

const NO_ROUTE = "No encontramos una ruta de cambio de COP a USDC. Prueba con otro monto.";
const NETWORK_ERROR = "Hay un problema con la red de Stellar. Revisa tu conexión e inténtalo de nuevo.";
const FAILED = "La red no aceptó el cambio de COP a USDC. Tu dinero sigue en tu cuenta.";

export async function convertCopToUsdc(wallet: Wallet, amountCop: string): Promise<Converted> {
  const server = horizon();
  const cop = new Asset("COP", POLLAR.copIssuer);
  const usdc = ASSETS.USDC.asset();

  // La red busca cuánto USDC recibimos por `amountCop` COP, probando por los libros abiertos.
  let paths: { destination_amount: string; path: Array<{ asset_type: string; asset_code?: string; asset_issuer?: string }> }[];
  try {
    const res = await server.strictSendPaths(cop, amountCop, [usdc]).call();
    paths = (res as unknown as { records: typeof paths }).records;
  } catch {
    throw new Error(NETWORK_ERROR);
  }
  if (!paths.length) throw new Error(NO_ROUTE);
  // La mejor ruta es la que entrega más USDC.
  const best = paths.reduce((a, b) => (Number(b.destination_amount) > Number(a.destination_amount) ? b : a));
  const hop = best.path.map((p) => (p.asset_type === "native" ? Asset.native() : new Asset(p.asset_code!, p.asset_issuer!)));

  const account = await server.loadAccount(wallet.publicKey);
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
    .addOperation(Operation.pathPaymentStrictSend({
      sendAsset: cop,
      sendAmount: amountCop,
      destination: wallet.publicKey,
      destAsset: usdc,
      destMin: best.destination_amount,
      path: hop,
    }))
    .setTimeout(120)
    .build();
  const signedXdr = await wallet.sign(tx.toXDR());
  try {
    const res = await server.submitTransaction(TransactionBuilder.fromXDR(signedXdr, NETWORK.passphrase));
    return { hash: (res as { hash: string }).hash, cop: amountCop, usdc: best.destination_amount };
  } catch {
    throw new Error(FAILED);
  }
}
