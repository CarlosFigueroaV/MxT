import { Address, Keypair, Operation, hash, xdr } from "@stellar/stellar-sdk";
import type { Wallet } from "../wallet/types";
import { localFoundation, publishFoundation, rememberTreasury } from "./foundation";
import { ASSETS, NETWORK } from "./network";
import { submitOperation } from "./soroban-tx";
import { CURRENT_TREASURY_WASM } from "./truway";

/**
 * La tesorería propia de cada fundación: un contrato budget-treasury (el código oficial de Truway) que
 * ella administra. Pide dos administradores distintos; en la demostración el segundo se deriva de la
 * llave de la fundación, así se puede probar el retiro (uno propone, el otro aprueba) sin una segunda
 * persona. En producción sería otra persona real. Solo testnet.
 */
export interface OwnTreasury {
  treasury: string;
  /** Cuándo se creó (milisegundos). */
  treasuryAt: number;
}

const FAILED = "No pudimos crear la tesorería de tu fundación. Tu campaña no se perdió: inténtalo de nuevo.";
const SLOW = "La red está tardando en confirmar la tesorería. Espera un minuto e inténtalo de nuevo.";

/** Texto hexadecimal a bytes. El navegador no tiene `Buffer`, así que no se usa. */
const fromHex = (hex: string): Uint8Array => Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));

/** Segundo administrador de la demostración: sale siempre igual de la llave de la fundación. */
export function coAdminKeypair(secret: string): Keypair {
  return Keypair.fromRawEd25519Seed(hash(new TextEncoder().encode(`mxt:coadmin:${secret}`)));
}

/** Fondos de prueba para que el segundo administrador pueda firmar. Si la cuenta ya existe, está bien. */
async function fundCoAdmin(coAdmin: Keypair): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${NETWORK.friendbotUrl}/?addr=${coAdmin.publicKey()}`);
  } catch {
    throw new Error(FAILED);
  }
  if (res.ok) return;
  const body = await res.text().catch(() => "");
  if (!/already/i.test(body)) throw new Error(FAILED);
}

/** Crea el contrato de tesorería con la fundación y su segundo administrador. Devuelve su dirección. */
export async function createTreasury(wallet: Wallet, coAdmin: Keypair): Promise<string> {
  await fundCoAdmin(coAdmin);
  const admins = xdr.ScVal.scvVec([new Address(wallet.publicKey).toScVal(), new Address(coAdmin.publicKey()).toScVal()]);
  const create = Operation.createCustomContract({
    address: new Address(wallet.publicKey),
    wasmHash: fromHex(CURRENT_TREASURY_WASM),
    salt: Keypair.random().rawPublicKey(),
    constructorArgs: [admins, new Address(ASSETS.USDC.asset().contractId(NETWORK.passphrase)).toScVal(), xdr.ScVal.scvSymbol("USDC")],
  });
  const { returnValue } = await submitOperation(wallet, create, { failed: FAILED, slow: SLOW });
  if (!returnValue) throw new Error(FAILED);
  return Address.fromScVal(returnValue).toString();
}

/**
 * La tesorería de la fundación: la que ya tiene o, si es la primera vez, una nueva que se recuerda aquí y
 * se sube a su cuenta de la red (si eso falla, "Mi fundación" lo reintenta al abrirse).
 */
export async function ensureTreasury(wallet: Wallet, secret: string): Promise<OwnTreasury> {
  const known = localFoundation(wallet.publicKey);
  if (known.treasury && known.treasuryAt !== undefined) return { treasury: known.treasury, treasuryAt: known.treasuryAt };
  const treasury = await createTreasury(wallet, coAdminKeypair(secret));
  const treasuryAt = Date.now();
  rememberTreasury(wallet.publicKey, treasury, treasuryAt);
  try {
    await publishFoundation(wallet, { name: localFoundation(wallet.publicKey).name, treasury, treasuryAt, campaigns: [] });
  } catch {
    // queda recordada en este navegador; se sube la próxima vez que se abra la fundación
  }
  return { treasury, treasuryAt };
}
