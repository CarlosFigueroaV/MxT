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

const DOWN = (paso: string) => `El sandbox de Pollar no está disponible (${paso}). Inténtalo en un minuto.`;
const OUT_OF_RANGE = `En el sandbox, la donación debe ser entre 4.000 y 20.000 COP.`;
const NO_PAYMENT = "El pago no llegó a tiempo. Vuelve a abrir la pasarela e inténtalo de nuevo.";
const TRUST_FAILED = "No pudimos preparar tu cuenta para recibir COP. Vuelve a intentarlo.";

/** Deja el error real en la consola del navegador para poder diagnosticar en el celular sin romper el mensaje amigable. */
function logPollar(step: string, error: unknown): void {
  // eslint-disable-next-line no-console -- diagnóstico para el equipo
  console.error(`[pollar:${step}]`, error);
}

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
  } catch (e) {
    logPollar("trustline/load", e);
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
  } catch (e) {
    logPollar("trustline/submit", e);
    throw new Error(TRUST_FAILED);
  }
}

/** Llama al ancla; un corte de red se explica en español en vez de mostrar "Failed to fetch". */
async function anchorFetch(step: string, url: string, init?: RequestInit): Promise<Response> {
  try {
    const res = await fetch(url, init);
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      logPollar(step, { status: res.status, url, body: body.slice(0, 400) });
      throw new Error(DOWN(step));
    }
    return res;
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("El sandbox")) throw e;
    logPollar(step, e);
    throw new Error(DOWN(step));
  }
}

/** Pide el reto SEP-10, lo firma la cuenta y devuelve el JWT. */
async function authenticate(wallet: Wallet): Promise<string> {
  const reto = await anchorFetch("auth/challenge", `${POLLAR.anchor}/auth?account=${wallet.publicKey}`);
  const { transaction, network_passphrase } = (await reto.json()) as { transaction: string; network_passphrase: string };
  const tx = new Transaction(transaction, network_passphrase);
  const signedXdr = await wallet.sign(tx.toXDR());
  const token = await anchorFetch("auth/token", `${POLLAR.anchor}/auth`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ transaction: signedXdr }),
  });
  const body = (await token.json()) as { token?: string };
  if (!body.token) throw new Error(DOWN("auth/token"));
  return body.token;
}

export interface Deposit {
  /** La página del ancla donde la persona confirma el pago. Se abre en una ventana aparte. */
  url: string;
  /** Identificador de la transacción en el ancla. */
  id: string;
  /** JWT para seguir consultando el estado del depósito en SEP-24. */
  token: string;
}

/** Inicia un depósito interactivo de COP. Devuelve la URL que se le abre a la persona. */
export async function startDeposit(wallet: Wallet, amountCop: string): Promise<Deposit> {
  const amount = Number(amountCop);
  if (!Number.isFinite(amount) || amount < POLLAR.minCop || amount > POLLAR.maxCop) throw new Error(OUT_OF_RANGE);
  await ensureCopTrustline(wallet);
  const jwt = await authenticate(wallet);
  const res = await anchorFetch("deposit", `${POLLAR.anchor}/transfer24/transactions/deposit/interactive`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${jwt}` },
    body: JSON.stringify({ asset_code: "COP", account: wallet.publicKey, amount: amountCop }),
  });
  const body = (await res.json()) as { url?: string; id?: string };
  if (!body.url || !body.id) throw new Error(DOWN("deposit"));
  return { url: body.url, id: body.id, token: jwt };
}

/** Estados de SEP-24 que significan que el depósito ya no va a llegar (tope diario, rechazo, etc.). */
const FAILED_STATUSES = new Set(["error", "refunded", "expired"]);

export interface DepositStatus {
  completed: boolean;
  /** Mensaje de Pollar si el depósito falló (tope diario superado, etc.), o null si sigue en curso. */
  failedMessage: string | null;
}

/**
 * Pregunta a Pollar el estado de la transacción. Se usa en paralelo al saldo de Horizon porque en
 * el sandbox el ancla a veces avisa "completed" segundos antes de ver el pago en Horizon, y así la
 * pasarela reacciona al instante. También detecta cuando Pollar marcó el depósito como fallido (por
 * ejemplo, al superar el tope diario de su sandbox) para avisar en vez de esperar en vano 10 minutos.
 */
export async function depositStatus(depositId: string, token: string): Promise<DepositStatus> {
  try {
    const res = await fetch(`${POLLAR.anchor}/transfer24/transaction?id=${depositId}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (!res.ok) return { completed: false, failedMessage: null };
    const body = (await res.json()) as { transaction?: { status?: string; message?: string } };
    const status = body.transaction?.status;
    if (status === "completed") return { completed: true, failedMessage: null };
    if (status && FAILED_STATUSES.has(status)) {
      return { completed: false, failedMessage: body.transaction?.message ?? "El sandbox de Pollar rechazó el depósito." };
    }
    return { completed: false, failedMessage: null };
  } catch {
    return { completed: false, failedMessage: null };
  }
}

export interface WaitOptions {
  pollMs?: number;
  maxTries?: number;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Consulta el saldo de COP de la cuenta una vez. Devuelve `null` si la red falla. */
async function readCop(publicKey: string): Promise<string | null> {
  try {
    const res = await fetch(`${horizon().serverURL}accounts/${publicKey}`);
    if (!res.ok) return null;
    const body = (await res.json()) as { balances: Array<{ asset_code?: string; asset_issuer?: string; balance: string }> };
    const line = body.balances.find((b) => b.asset_code === "COP" && b.asset_issuer === POLLAR.copIssuer);
    return line?.balance ?? "0";
  } catch {
    return null;
  }
}

/**
 * Mira el saldo de COP cada tanto y devuelve el nuevo saldo cuando supera a `startingBalance`. Si
 * recibe el id y token del depósito, también consulta a Pollar para reaccionar a "completed" en el
 * instante en que el sandbox confirma la transferencia, sin esperar al siguiente intento del saldo.
 */
export async function waitForCop(publicKey: string, startingBalance: string, options: WaitOptions & { depositId?: string; token?: string } = {}): Promise<string> {
  const { pollMs = 2000, maxTries = 300, depositId, token } = options;
  const before = Number(startingBalance);
  for (let i = 0; i < maxTries; i++) {
    const [balance, status] = await Promise.all([
      readCop(publicKey),
      depositId && token ? depositStatus(depositId, token) : Promise.resolve<DepositStatus>({ completed: false, failedMessage: null }),
    ]);
    if (balance !== null && Number(balance) > before) return balance;
    if (status.failedMessage) throw new Error(status.failedMessage);
    if (status.completed) {
      // Pollar confirmó la transferencia; el saldo puede tardar uno o dos segundos más en Horizon.
      for (let j = 0; j < 10; j++) {
        await sleep(1000);
        const b = await readCop(publicKey);
        if (b !== null && Number(b) > before) return b;
      }
    }
    // Los primeros 30 segundos responde más rápido para el caso típico (sandbox ágil); después
    // vuelve al ritmo normal para no martillar Horizon si Pollar se demora.
    await sleep(i < 30 ? 1000 : pollMs);
  }
  throw new Error(NO_PAYMENT);
}

// Mantiene activo el passphrase de testnet sin que ESLint lo reporte como no usado.
void NETWORK;
