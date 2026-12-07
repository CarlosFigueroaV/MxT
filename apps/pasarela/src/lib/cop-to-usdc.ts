import { Asset, BASE_FEE, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { fromStroops, pesosToUsdc, toStroops } from "./amounts";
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

/**
 * Dólares digitales que se registran en Truway por los pesos que pagó la persona: su equivalente
 * con la tasa del día (la TRM). En testnet el mercado de COP a USDC tiene precios arbitrarios y a
 * veces entrega varias veces más: registrarlo todo haría que $4.550 subieran la meta como $38.500.
 * El sobrante se queda en la cuenta de prueba de quien dona. Si el mercado entregó menos que el
 * equivalente, se registra lo que llegó.
 */
export function usdcToRegister(copPaid: string, usdcReceived: string, copPerUsd: string): string {
  const atRate = pesosToUsdc(toStroops(copPaid), copPerUsd);
  const received = toStroops(usdcReceived);
  return fromStroops(received < atRate ? received : atRate);
}

const NO_ROUTE = "No encontramos una ruta de cambio de COP a USDC. Prueba con otro monto.";
const NETWORK_ERROR = "Hay un problema con la red de Stellar. Revisa tu conexión e inténtalo de nuevo.";
const FAILED = "La red no aceptó el cambio de COP a USDC. Tu dinero sigue en tu cuenta.";

export async function convertCopToUsdc(wallet: Wallet, amountCop: string): Promise<Converted> {
  const server = horizon();
  const cop = new Asset("COP", POLLAR.copIssuer);
  const usdc = ASSETS.USDC.asset();

  const account = await server.loadAccount(wallet.publicKey);
  const before = balanceOf(account.balances, usdc);
  // Convertimos exactamente el COP que la persona dijo que iba a donar en el picker. Así el recibo
  // coincide con lo que vio. Si la cuenta tiene más COP (por intentos previos) se queda ahí.
  // Si tiene menos (porque Pollar aún no acreditó o la comisión redujo el pago), avisamos.
  const copEnCuenta = balanceOf(account.balances, cop);
  if (copEnCuenta <= 0) throw new Error("Aún no te llegó el COP de Pollar. Espera un momento y vuelve a intentar.");
  const pedido = Number(amountCop);
  // Se convierte lo menor entre lo pedido y lo que realmente llegó (no podemos gastar más).
  const sendAmountNum = Math.min(pedido, copEnCuenta);
  const sendAmount = sendAmountNum.toFixed(7).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");

  // La red busca cuánto USDC recibimos por `sendAmount` COP, probando por los libros abiertos.
  let paths: { destination_amount: string; path: Array<{ asset_type: string; asset_code?: string; asset_issuer?: string }> }[];
  try {
    const res = await server.strictSendPaths(cop, sendAmount, [usdc]).call();
    paths = (res as unknown as { records: typeof paths }).records;
  } catch {
    throw new Error(NETWORK_ERROR);
  }
  if (!paths.length) throw new Error(NO_ROUTE);
  // La mejor ruta es la que entrega más USDC.
  const best = paths.reduce((a, b) => (Number(b.destination_amount) > Number(a.destination_amount) ? b : a));
  const hop = best.path.map((p) => (p.asset_type === "native" ? Asset.native() : new Asset(p.asset_code!, p.asset_issuer!)));
  // Entre cotizar y enviar pasan unos segundos; en testnet el precio se mueve fácil por la poca
  // liquidez. Un margen del 20% evita que Horizon rechace la operación cuando el libro de
  // órdenes del DEX cambió de forma notable (habitual en sandbox con poco volumen real).
  const SLIPPAGE = 0.80;
  const destMin = (Number(best.destination_amount) * SLIPPAGE).toFixed(7);

  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
    .addOperation(Operation.pathPaymentStrictSend({
      sendAsset: cop,
      sendAmount,
      destination: wallet.publicKey,
      destAsset: usdc,
      destMin,
      path: hop,
    }))
    .setTimeout(120)
    .build();
  const signedXdr = await wallet.sign(tx.toXDR());
  let hash: string | null = null;
  try {
    const res = await server.submitTransaction(TransactionBuilder.fromXDR(signedXdr, NETWORK.passphrase));
    hash = (res as { hash: string }).hash;
  } catch (e) {
    // eslint-disable-next-line no-console -- diagnóstico: Horizon a veces responde 504 pero la tx sí entra, así que miramos el saldo antes de rendirnos
    console.error("[cop-to-usdc] submit falló, verificando saldo real:", (e as { response?: { data?: unknown } })?.response?.data ?? e);
  }
  // El monto real recibido puede variar un poco del cotizado (slippage); se lee el balance después
  // de confirmar para registrar en Truway exactamente lo que llegó, no la estimación.
  const after = await server.loadAccount(wallet.publicKey);
  const receivedAmt = balanceOf(after.balances, usdc) - before;
  if (receivedAmt <= 0) throw new Error(FAILED);
  return { hash: hash ?? "", cop: sendAmount, usdc: receivedAmt.toFixed(7) };
}

/** Saldo de un activo en una lista de balances de Horizon, o 0 si la cuenta no lo tiene. */
function balanceOf(balances: Array<{ asset_code?: string; asset_issuer?: string; balance: string }>, asset: Asset): number {
  const line = balances.find((b) => b.asset_code === asset.code && b.asset_issuer === asset.issuer);
  return line ? Number(line.balance) : 0;
}
