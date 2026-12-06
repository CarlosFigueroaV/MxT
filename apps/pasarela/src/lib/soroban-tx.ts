import { BASE_FEE, Keypair, TransactionBuilder, rpc, type xdr } from "@stellar/stellar-sdk";
import { NETWORK } from "./network";
import { inOrder } from "./tx-queue";
import { sorobanRpc } from "./truway";

/** Quien firma una transacción: la cuenta de prueba de la fundación o una llave derivada. */
export interface Signer {
  publicKey: string;
  sign(xdr: string): Promise<string>;
}

/** Un firmante que usa una llave en el navegador (solo testnet). */
export const keypairSigner = (keypair: Keypair): Signer => ({
  publicKey: keypair.publicKey(),
  async sign(txXdr) {
    const tx = TransactionBuilder.fromXDR(txXdr, NETWORK.passphrase);
    tx.sign(keypair);
    return tx.toXDR();
  },
});

export interface SubmitMessages {
  /** La red rechazó la transacción o el contrato la hizo fallar. */
  failed: string;
  /** La red no confirmó a tiempo. */
  slow: string;
}

export interface Submitted {
  hash: string;
  returnValue?: xdr.ScVal;
}

/** La red confirma en pocos segundos: se mira cada medio segundo, hasta unos 40 s. */
const POLL_MS = 500;
const POLL_TRIES = 80;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Arma, prepara, firma y envía una operación de contrato, y espera a que la red la confirme. Espera su
 * turno en la cola de la cuenta (lib/tx-queue.ts): otra transacción en camino con el mismo número de
 * secuencia haría que una de las dos nunca se confirme.
 */
export const submitOperation = (signer: Signer, operation: xdr.Operation, messages: SubmitMessages): Promise<Submitted> =>
  inOrder(() => sendAndWait(signer, operation, messages));

async function sendAndWait(signer: Signer, operation: xdr.Operation, messages: SubmitMessages): Promise<Submitted> {
  const server = sorobanRpc();
  const built = new TransactionBuilder(await server.getAccount(signer.publicKey), { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
    .addOperation(operation)
    .setTimeout(60)
    .build();
  let sent;
  try {
    const prepared = await server.prepareTransaction(built);
    sent = await server.sendTransaction(TransactionBuilder.fromXDR(await signer.sign(prepared.toXDR()), NETWORK.passphrase));
  } catch {
    throw new Error(messages.failed);
  }
  if (sent.status === "ERROR") throw new Error(messages.failed);
  for (let i = 0; i < POLL_TRIES; i++) {
    const got = await server.getTransaction(sent.hash);
    if (got.status === rpc.Api.GetTransactionStatus.SUCCESS) return { hash: sent.hash, ...(got.returnValue ? { returnValue: got.returnValue } : {}) };
    if (got.status === rpc.Api.GetTransactionStatus.FAILED) throw new Error(messages.failed);
    await sleep(POLL_MS);
  }
  throw new Error(messages.slow);
}
