import { Address, Contract, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import type { Wallet } from "../wallet/types";
import { keypairSigner, submitOperation, type Signer } from "./soroban-tx";
import { coAdminKeypair, ensureCoAdminFunded } from "./treasury";
import { campaignBalance, campaignWithdrawn, projectId, sha256, sourceId, withdrawLineId } from "./truway";

/**
 * Retirar lo recaudado de una campaña a la cuenta de la fundación. El contrato no deja que una sola
 * persona mueva el dinero: cada paso lo propone la fundación y lo aprueba el segundo administrador.
 * En la demostración ese segundo administrador sale de la llave de la fundación (lib/treasury.ts), así
 * se prueba el recorrido completo. En producción sería otra persona. Solo testnet.
 */
export interface Withdrawn {
  /** La transacción del pago, la que mueve el dinero; sirve de comprobante. */
  hash: string;
  /** Stroops de dólares digitales. */
  amount: bigint;
}

const FAILED = "La red no aceptó el retiro. Tu dinero sigue en la tesorería; inténtalo de nuevo.";
const SLOW = "La red está tardando en confirmar el retiro. Revisa la campaña en un minuto antes de repetirlo.";
const MESSAGES = { failed: FAILED, slow: SLOW };
const CHART = "MXT";
const ACCOUNT = "RETIRO";
const CURRENCY = "USDC";

const symbol = (value: string) => nativeToScVal(value, { type: "symbol" });
const bytes = (value: Uint8Array) => nativeToScVal(value);
/** Un struct del contrato: un mapa con las llaves en orden alfabético, como lo exige Soroban. */
const struct = (fields: Record<string, xdr.ScVal>) =>
  xdr.ScVal.scvMap(Object.keys(fields).sort().map((key) => new xdr.ScMapEntry({ key: symbol(key), val: fields[key] })));
/** Una acción del contrato: la variante con su contenido. */
const action = (variant: string, content: xdr.ScVal) => xdr.ScVal.scvVec([symbol(variant), content]);

/** Un comprobante único por retiro: el contrato no deja usar dos veces el mismo. */
async function newReceipt(campaign: string, kind: string): Promise<Uint8Array> {
  const random = crypto.getRandomValues(new Uint32Array(4)).join("-");
  return sha256(`mxt:${kind}:${campaign}:${Date.now()}:${random}`);
}

/** La fundación propone y el segundo administrador aprueba. Devuelve la transacción de la aprobación. */
async function proposeAndApprove(founder: Signer, coAdmin: Signer, treasury: string, proposed: xdr.ScVal): Promise<string> {
  const contract = new Contract(treasury);
  const proposal = await submitOperation(founder, contract.call("propose", new Address(founder.publicKey).toScVal(), proposed), MESSAGES);
  if (!proposal.returnValue) throw new Error(FAILED);
  const approved = await submitOperation(coAdmin, contract.call("approve", new Address(coAdmin.publicKey).toScVal(), proposal.returnValue), MESSAGES);
  return approved.hash;
}

/** Retira `amount` (stroops) de la campaña a la cuenta de la fundación. `onStep` cuenta cómo va. */
export async function withdraw(
  wallet: Wallet,
  secret: string,
  treasury: string,
  campaign: string,
  amount: bigint,
  onStep: (label: string) => void = () => undefined,
): Promise<Withdrawn> {
  if (amount <= 0n) throw new Error("Escribe un monto mayor a cero para retirar.");
  const [balance, alreadyWithdrawn] = await Promise.all([campaignBalance(treasury, campaign), campaignWithdrawn(treasury, campaign)]);
  if (amount > balance) throw new Error("No hay tanto para retirar de esta campaña.");
  const founder: Signer = wallet;
  const coAdminKey = coAdminKeypair(secret);
  await ensureCoAdminFunded(coAdminKey);
  const coAdmin = keypairSigner(coAdminKey);
  const [project, line, source] = [bytes(await projectId(campaign)), bytes(await withdrawLineId()), bytes(await sourceId())];

  onStep("Reservando el monto del retiro…");
  const budget = action("SetBudget", struct({
    project, line, source,
    chart: symbol(CHART),
    account: symbol(ACCOUNT),
    currency: symbol(CURRENCY),
    amount: nativeToScVal(alreadyWithdrawn + amount, { type: "i128" }),
  }));
  await proposeAndApprove(founder, coAdmin, treasury, budget);

  onStep("Enviando el dinero a tu cuenta…");
  const payment = action("Pay", struct({
    project, line, source,
    to: new Address(wallet.publicKey).toScVal(),
    amount: nativeToScVal(amount, { type: "i128" }),
    chart: symbol(CHART),
    account: symbol(ACCOUNT),
    receipt_hash: bytes(await newReceipt(campaign, "recibo")),
    reference: bytes(await newReceipt(campaign, "referencia")),
  }));
  return { hash: await proposeAndApprove(founder, coAdmin, treasury, payment), amount };
}
