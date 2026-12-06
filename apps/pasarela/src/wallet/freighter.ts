import { getNetworkDetails, isConnected, requestAccess, signTransaction } from "@stellar/freighter-api";
import { NETWORK } from "../lib/network";
import type { Wallet } from "./types";

const NOT_INSTALLED = "No encontramos Freighter. Instálala o usa la cuenta de prueba, que no necesita nada.";
const WRONG_NETWORK = "Tu billetera está en la red real (Main Net). Abre Freighter, cambia la red a la red de pruebas (Testnet) y vuelve a intentarlo.";
const REJECTED = "No se dio permiso a la billetera. Puedes intentarlo otra vez o usar la cuenta de prueba.";
const NO_ANSWER = "Tu billetera no respondió. Abre Freighter, revisa si te pide aprobar y vuelve a intentarlo.";
const NOT_SIGNED = "No se confirmó el pago en la billetera.";
/** Se distingue "no contestó a tiempo" de "no está": Freighter sí está, pero la persona no aprobó. */
const TIMED_OUT = Symbol("sin respuesta");

/** Sin la extensión instalada Freighter nunca contesta: se espera poco para avisar. */
const PRESENCE_MS = 3_000;
/** La persona puede tardar en aprobar el permiso en la ventana de Freighter. */
const APPROVAL_MS = 90_000;

/** Espera `promise`, pero entrega `fallback` si pasa `ms` sin respuesta. */
async function within<T, F>(promise: Promise<T>, ms: number, fallback: F): Promise<T | F> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<F>((resolve) => (timer = setTimeout(() => resolve(fallback), ms)));
  try {
    return await Promise.race([promise, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** Conecta Freighter exigiendo la red de pruebas; así nunca se firma un pago en la red real. */
export async function connectFreighter(): Promise<Wallet> {
  const present = await within(isConnected().catch(() => null), PRESENCE_MS, null);
  if (!present?.isConnected) throw new Error(NOT_INSTALLED);
  // Freighter viene en la red real por defecto: se avisa antes de abrirle a la persona la ventana de
  // permiso, que sería en vano. Si aquí no se puede leer la red, se revisa de nuevo tras el permiso.
  const early = await within(getNetworkDetails().catch(() => null), PRESENCE_MS, null);
  if (early && !early.error && early.networkPassphrase && early.networkPassphrase !== NETWORK.passphrase) throw new Error(WRONG_NETWORK);
  const access = await within(requestAccess().catch(() => null), APPROVAL_MS, TIMED_OUT);
  if (access === TIMED_OUT) throw new Error(NO_ANSWER);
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
      // Si la extensión falla (por ejemplo, se cerró) se dice lo mismo que al rechazar, sin su error técnico.
      const res = await signTransaction(xdr, { networkPassphrase: NETWORK.passphrase, address: publicKey }).catch(() => null);
      if (!res || res.error || !res.signedTxXdr) throw new Error(NOT_SIGNED);
      return res.signedTxXdr;
    },
  };
}
