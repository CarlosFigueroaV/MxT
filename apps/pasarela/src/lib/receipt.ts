import { Address, scValToNative, xdr } from "@stellar/stellar-sdk";
import { NETWORK } from "./network";

// Comprobante de una donación: se reconstruye leyendo la transacción pública en Horizon.
// No hay servidor ni base de datos: cualquiera puede repetir esta consulta y obtener lo mismo.

/** Una donación registrada en Truway, tal como quedó en la red. */
export interface Receipt {
  hash: string;
  /** Momento en que la red cerró la transacción (ISO 8601, UTC). */
  at: string;
  ledger: number;
  /** Cuenta de quien dona. */
  from: string;
  /** Tesorería (`budget-treasury`) de la fundación que recibió la donación. */
  treasury: string;
  /** Dólares digitales donados, en stroops. */
  amount: bigint;
  /** Costo de la red, en stroops de lumens. */
  networkFee: bigint;
}

/** Error con un mensaje que se puede mostrar tal cual a la persona usuaria. */
export class ReceiptError extends Error {}

interface HorizonTx {
  successful: boolean;
  ledger: number;
  created_at: string;
  source_account: string;
  fee_charged: string;
}

interface HorizonOp {
  type: string;
  parameters?: { type: string; value: string }[];
}

const NOT_TRUWAY = "Esta transacción existe, pero no es una donación registrada en Truway.";
const TX_HASH = /^[0-9a-f]{64}$/i;
/** El contrato, el nombre de la función y los cuatro argumentos de `fund(from, project, source, amount)`. */
const FUND_PARAMS = 6;

export const isTxHash = (text: string): boolean => TX_HASH.test(text);

const scVal = (param: { value: string }): xdr.ScVal => xdr.ScVal.fromXDR(param.value, "base64");

/**
 * Convierte una transacción de Horizon en un comprobante. Solo acepta la que llama a `fund` y
 * terminó bien; cualquier otra cosa se explica con una frase clara.
 */
export function parseReceipt(hash: string, tx: HorizonTx, ops: HorizonOp[]): Receipt {
  if (!tx.successful) throw new ReceiptError("Esa transacción no se completó, así que no hay donación que comprobar.");
  const op = ops.length === 1 ? ops[0] : undefined;
  const params = op?.type === "invoke_host_function" ? op.parameters : undefined;
  if (!params || params.length !== FUND_PARAMS) throw new ReceiptError(NOT_TRUWAY);
  try {
    const fn = scValToNative(scVal(params[1]));
    const amount = scValToNative(scVal(params[5]));
    if (fn !== "fund" || typeof amount !== "bigint") throw new ReceiptError(NOT_TRUWAY);
    return {
      hash,
      at: tx.created_at,
      ledger: tx.ledger,
      from: tx.source_account,
      treasury: Address.fromScVal(scVal(params[0])).toString(),
      amount,
      networkFee: BigInt(tx.fee_charged),
    };
  } catch (e) {
    if (e instanceof ReceiptError) throw e;
    throw new ReceiptError(NOT_TRUWAY);
  }
}

async function getJson<T>(url: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    throw new ReceiptError("No pudimos conectarnos con la red Stellar. Revisa tu internet e inténtalo de nuevo.");
  }
  if (res.status === 404) throw new ReceiptError("No encontramos esa transacción en la red de pruebas. Revisa que el enlace esté completo.");
  if (!res.ok) throw new ReceiptError("La red Stellar no respondió bien. Inténtalo de nuevo en un momento.");
  return (await res.json()) as T;
}

/** Lee de Horizon la transacción `hash` y devuelve el comprobante de la donación. */
export async function fetchReceipt(hash: string): Promise<Receipt> {
  if (!isTxHash(hash)) throw new ReceiptError("Ese código de comprobante no es válido. Debe tener 64 letras y números.");
  const id = hash.toLowerCase();
  const base = `${NETWORK.horizonUrl}/transactions/${id}`;
  const [tx, ops] = await Promise.all([getJson<HorizonTx>(base), getJson<{ _embedded: { records: HorizonOp[] } }>(`${base}/operations`)]);
  return parseReceipt(id, tx, ops._embedded.records);
}
