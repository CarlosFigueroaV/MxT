import { Asset, BASE_FEE, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { ASSETS, NETWORK, horizon } from "../lib/network";
import type { Wallet } from "./types";

// Cuenta de prueba creada en el navegador. Solo testnet: la llave vive en localStorage, así la cuenta
// (y su saldo de prueba) sigue ahí al volver. Nunca guardes aquí una llave de la red real.
export type DemoRole = "cobrar" | "pagar";
export type DemoStep = "crear" | "fondear" | "activar" | "listo";

const key = (role: DemoRole) => `mxt.demo.${role}`;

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
export async function createDemo(role: DemoRole, onStep: (s: DemoStep) => void): Promise<Wallet> {
  onStep("crear");
  const kp = Keypair.random();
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
  try {
    localStorage.setItem(key(role), kp.secret());
  } catch {
    // sin almacenamiento la cuenta sirve en esta visita, pero no se conserva
  }
  onStep("listo");
  return fromSecret(kp.secret());
}
