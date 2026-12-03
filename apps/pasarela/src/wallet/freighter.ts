import { getNetworkDetails, requestAccess, signTransaction } from "@stellar/freighter-api";
import { NETWORK } from "../lib/network";
import type { Wallet } from "./types";

const NOT_INSTALLED = "No encontramos Freighter. Instálala o usa la cuenta de prueba, que no necesita nada.";
const WRONG_NETWORK = "Tu billetera está en la red real. Cámbiala a la red de pruebas (Testnet) y vuelve a intentarlo.";
const REJECTED = "No se dio permiso a la billetera. Puedes intentarlo otra vez o usar la cuenta de prueba.";

/** Conecta Freighter exigiendo la red de pruebas; así nunca se firma un pago en la red real. */
export async function connectFreighter(): Promise<Wallet> {
  const access = await requestAccess().catch(() => null);
  if (!access) throw new Error(NOT_INSTALLED);
  if (access.error || !access.address) throw new Error(REJECTED);

  const net = await getNetworkDetails().catch(() => null);
  if (!net || net.error) throw new Error(NOT_INSTALLED);
  if (net.networkPassphrase !== NETWORK.passphrase) throw new Error(WRONG_NETWORK);

  const publicKey = access.address;
  return {
    kind: "freighter",
    publicKey,
    async sign(xdr) {
      const res = await signTransaction(xdr, { networkPassphrase: NETWORK.passphrase, address: publicKey });
      if (res.error || !res.signedTxXdr) throw new Error("No se confirmó el pago en la billetera.");
      return res.signedTxXdr;
    },
  };
}
