import { Asset, BASE_FEE, Operation, Transaction, TransactionBuilder } from "@stellar/stellar-sdk";
import { NETWORK, horizon } from "./network";
import type { Wallet } from "../wallet/types";

/**
 * Sandbox de Pollar: ancla de Stellar en testnet que entrega COP (peso digital de prueba) a cambio de un
 * "depósito" por su propia página. No cobra dinero real; es una pasarela de verdad en modo demostración.
 * Solo testnet. Documentación: https://docs.pollar.xyz/
 */
export const POLLAR = {
  anchor: "https://sandbox-anchor.pollar.xyz",
  copIssuer: "GANBN4BRF5IAQOXVAPJ2GW6ZGWMZF6NMJR3DL2SJWE4ZHTUWILWTAUPD",
  /** Rango que acepta su sandbox por depósito. */
  minCop: 4000,
  maxCop: 20_000,
} as const;

const DOWN = "El sandbox de Pollar no está disponible. Inténtalo en un minuto.";
const OUT_OF_RANGE = `En el sandbox, la donación debe ser entre 4.000 y 20.000 COP.`;
const NO_PAYMENT = "El pago no llegó a tiempo. Vuelve a abrir la pasarela e inténtalo de nuevo.";
const TRUST_FAILED = "No pudimos preparar tu cuenta para recibir COP. Vuelve a intentarlo.";

/**
 * Asegura que la cuenta acepte el COP de Pollar antes del depósito. Sin esta "trustline" (autorización
 * en Stellar para recibir un token determinado), el ancla no puede entregar el COP y el depósito queda
 * en error. Si la trustline ya existe, no hace nada.
 */
export async function ensureCopTrustline(wallet: Wallet): Promise<void> {
  const server = horizon();
  let account;
  try {
    account = await server.loadAccount(wallet.publicKey);
  } catch {
    throw new Error(TRUST_FAILED);
  }
  const already = account.balances.some((b) => "asset_code" in b && b.asset_code === "COP" && b.asset_issuer === POLLAR.copIssuer);
  if (already) return;
  const cop = new Asset("COP", POLLAR.copIssuer);
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
    .addOperation(Operation.changeTrust({ asset: cop }))
    .setTimeout(120)
    .build();
  const signed = await wallet.sign(tx.toXDR());
  try {
    await server.submitTransaction(new Transaction(signed, NETWORK.passphrase));
  } catch {
    throw new Error(TRUST_FAILED);
  }
}

/** Llama al ancla; un corte de red se explica en español en vez de mostrar "Failed to fetch". */
async function anchorFetch(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new Error(DOWN);
  }
}

/** Pide el reto SEP-10, lo firma la cuenta y devuelve el JWT. */
async function authenticate(wallet: Wallet): Promise<string> {
  const reto = await anchorFetch(`${POLLAR.anchor}/auth?account=${wallet.publicKey}`);
  if (!reto.ok) throw new Error(DOWN);
  const { transaction, network_passphrase } = (await reto.json()) as { transaction: string; network_passphrase: string };
  const tx = new Transaction(transaction, network_passphrase);
  const signedXdr = await wallet.sign(tx.toXDR());
  const token = await anchorFetch(`${POLLAR.anchor}/auth`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ transaction: signedXdr }),
  });
  if (!token.ok) throw new Error(DOWN);
  const body = (await token.json()) as { token?: string };
  if (!body.token) throw new Error(DOWN);
  return body.token;
}

export interface Deposit {
  /** La página del ancla donde la persona confirma el pago. Se abre en una ventana aparte. */
  url: string;
  /** Identificador de la transacción en el ancla. */
  id: string;
}

/** Inicia un depósito interactivo de COP. Devuelve la URL que se le abre a la persona. */
export async function startDeposit(wallet: Wallet, amountCop: string): Promise<Deposit> {
  const amount = Number(amountCop);
  if (!Number.isFinite(amount) || amount < POLLAR.minCop || amount > POLLAR.maxCop) throw new Error(OUT_OF_RANGE);
  await ensureCopTrustline(wallet);
  const jwt = await authenticate(wallet);
  const res = await anchorFetch(`${POLLAR.anchor}/transfer24/transactions/deposit/interactive`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${jwt}` },
    body: JSON.stringify({ asset_code: "COP", account: wallet.publicKey, amount: amountCop }),
  });
  if (!res.ok) throw new Error(DOWN);
  const body = (await res.json()) as { url?: string; id?: string };
  if (!body.url || !body.id) throw new Error(DOWN);
  return { url: body.url, id: body.id };
}

export interface WaitOptions {
  pollMs?: number;
  maxTries?: number;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Mira el saldo de COP cada tanto y devuelve el nuevo saldo cuando supera a `startingBalance`. */
export async function waitForCop(publicKey: string, startingBalance: string, options: WaitOptions = {}): Promise<string> {
  const { pollMs = 2000, maxTries = 90 } = options;
  const before = Number(startingBalance);
  for (let i = 0; i < maxTries; i++) {
    // En el celular esta pestaña queda en segundo plano mientras se paga y el navegador puede
    // cortar alguna consulta: un fallo de red aquí no es definitivo, se vuelve a mirar.
    try {
      const res = await fetch(`${horizon().serverURL}accounts/${publicKey}`);
      if (res.ok) {
        const body = (await res.json()) as { balances: Array<{ asset_code?: string; asset_issuer?: string; balance: string }> };
        const line = body.balances.find((b) => b.asset_code === "COP" && b.asset_issuer === POLLAR.copIssuer);
        if (line && Number(line.balance) > before) return line.balance;
      }
    } catch {
      // Se reintenta en la siguiente vuelta.
    }
    await sleep(pollMs);
  }
  throw new Error(NO_PAYMENT);
}

// Mantiene activo el passphrase de testnet sin que ESLint lo reporte como no usado.
void NETWORK;
