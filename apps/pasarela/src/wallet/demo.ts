import { Asset, BASE_FEE, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { ASSETS, NETWORK, horizon } from "../lib/network";
import type { Wallet } from "./types";

// Cuenta de prueba creada en el navegador. Solo testnet: la llave vive en sessionStorage.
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

export function restoreDemo(role: DemoRole): Wallet | null {
  const secret = sessionStorage.getItem(key(role));
  return secret ? fromSecret(secret) : null;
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
  sessionStorage.setItem(key(role), kp.secret());
  onStep("listo");
  return fromSecret(kp.secret());
}
