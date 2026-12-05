import { Asset, BASE_FEE, Keypair, Operation, StrKey, TransactionBuilder } from "@stellar/stellar-sdk";
import { ASSETS, NETWORK, horizon } from "../lib/network";
import { demoStorageKey, type DemoRole } from "../lib/saved-account";
import type { Wallet } from "./types";

// Cuenta de prueba creada en el navegador. Solo testnet: la llave vive en localStorage, así la cuenta
// (y su saldo de prueba) sigue ahí al volver. Nunca guardes aquí una llave de la red real.
export type { DemoRole };
export type DemoStep = "crear" | "fondear" | "activar" | "listo";

const key = demoStorageKey;

function fromSecret(secret: string): Wallet {
  const kp = Keypair.fromSecret(secret);
  return {
    kind: "demo",
    publicKey: kp.publicKey(),
    async sign(xdr) {
      const tx = TransactionBuilder.fromXDR(xdr, NETWORK.passphrase);
      tx.sign(kp);
      return tx.toXDR();
    },
  };
}

/** El almacenamiento puede estar bloqueado (modo privado, políticas): nunca debe romper la donación. */
function readSecret(role: DemoRole): string | null {
  for (const store of [localStorage, sessionStorage]) {
    try {
      const secret = store.getItem(key(role));
      if (secret) return secret;
    } catch {
      // sigue con el otro almacenamiento
    }
  }
  return null;
}

export function restoreDemo(role: DemoRole): Wallet | null {
  const secret = readSecret(role);
  if (!secret) return null;
  try {
    return fromSecret(secret);
  } catch {
    return null; // valor guardado dañado: se ignora y se crea una cuenta nueva
  }
}

/**
 * El código de acceso de la cuenta guardada (la llave secreta de la cuenta de prueba). Con él se entra
 * a la misma cuenta desde otro equipo. Solo sirve en la red de pruebas.
 */
export function demoSecret(role: DemoRole): string | null {
  const secret = readSecret(role);
  if (!secret) return null;
  try {
    Keypair.fromSecret(secret);
    return secret;
  } catch {
    return null;
  }
}

const INVALID_CODE = "Ese código de acceso no es válido. Revisa que lo copiaste completo.";
const NOT_ON_TESTNET = "No encontramos esa cuenta en la red de pruebas. Solo sirven los códigos de acceso que da esta página.";
const CANNOT_CHECK = "No pudimos revisar el código ahora. Revisa tu internet e inténtalo de nuevo.";

/**
 * Entra con un código de acceso: comprueba que sea una llave válida cuya cuenta exista en la red de
 * pruebas (así nunca se guarda una llave de una cuenta real) y la deja guardada en este navegador.
 */
export async function importDemo(role: DemoRole, code: string): Promise<Wallet> {
  const secret = code.trim();
  if (!StrKey.isValidEd25519SecretSeed(secret)) throw new Error(INVALID_CODE);
  if (!(await demoAccountExists(secret))) throw new Error(NOT_ON_TESTNET);
  return saveDemo(role, secret);
}

/**
 * ¿Existe en la red de pruebas la cuenta de esa llave? Un fallo de la red no se confunde con "no existe":
 * se avisa para que la persona reintente.
 */
export async function demoAccountExists(secret: string): Promise<boolean> {
  try {
    await horizon().loadAccount(Keypair.fromSecret(secret).publicKey());
    return true;
  } catch (e) {
    if ((e as { response?: { status?: number } } | null)?.response?.status === 404) return false;
    throw new Error(CANNOT_CHECK);
  }
}

/** Deja guardada en este navegador una cuenta que ya se verificó o se acaba de crear. */
export function saveDemo(role: DemoRole, secret: string): Wallet {
  try {
    localStorage.setItem(key(role), secret);
  } catch {
    // sin almacenamiento la cuenta sirve en esta visita, pero no se conserva
  }
  return fromSecret(secret);
}

/** Borra la cuenta guardada para empezar con una nueva (por ejemplo, si ya gastó su saldo de prueba). */
export function forgetDemo(role: DemoRole): void {
  for (const store of [localStorage, sessionStorage]) {
    try {
      store.removeItem(key(role));
    } catch {
      // nada que borrar si el almacenamiento está bloqueado
    }
  }
}

/**
 * Crea la cuenta, la fondea con Friendbot y activa los dólares digitales. El cliente además
 * cambia 100 XLM a USDC para poder pagar con cualquiera de las dos monedas.
 */
export function createDemo(role: DemoRole, onStep: (s: DemoStep) => void): Promise<Wallet> {
  return provision(role, Keypair.random(), onStep);
}

/** Lo mismo, pero con la cuenta de una llave dada: la de quien entra con correo y contraseña. */
export function createDemoFrom(role: DemoRole, secret: string, onStep: (s: DemoStep) => void): Promise<Wallet> {
  return provision(role, Keypair.fromSecret(secret), onStep);
}

async function provision(role: DemoRole, kp: Keypair, onStep: (s: DemoStep) => void): Promise<Wallet> {
  onStep("crear");
  onStep("fondear");
  const res = await fetch(`${NETWORK.friendbotUrl}/?addr=${kp.publicKey()}`);
  if (!res.ok) throw new Error("No pudimos darte saldo de prueba. Inténtalo en un minuto.");
  onStep("activar");
  const account = await horizon().loadAccount(kp.publicKey());
  const usdc = ASSETS.USDC.asset();
  const builder = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
    .addOperation(Operation.changeTrust({ asset: usdc }));
  if (role === "pagar") {
    builder.addOperation(
      Operation.pathPaymentStrictSend({
        sendAsset: Asset.native(),
        sendAmount: "100",
        destination: kp.publicKey(),
        destAsset: usdc,
        destMin: "0.0000001",
      }),
    );
  }
  const tx = builder.setTimeout(60).build();
  tx.sign(kp);
  await horizon().submitTransaction(tx);
  const wallet = saveDemo(role, kp.secret());
  onStep("listo");
  return wallet;
}
