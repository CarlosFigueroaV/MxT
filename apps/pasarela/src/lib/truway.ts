import { Address, BASE_FEE, Contract, TransactionBuilder, hash, nativeToScVal, rpc, scValToNative } from "@stellar/stellar-sdk";
import { toStroops } from "./amounts";
import { NETWORK } from "./network";
import type { Wallet } from "../wallet/types";

// Registro de donaciones en Truway: cada donación es un `fund(from, project, source, amount)`
// en la tesorería budget-treasury de la fundación, que emite el evento público `project_funded`
// (estándar Proof of Spend, docs/proof-of-spend.md en la raíz del repositorio).
export const TRUWAY = {
  rpcUrl: "https://soroban-testnet.stellar.org",
  /** Tesorería de demostración en testnet (deployments/testnet.json, budget-treasury v0.4). */
  demoTreasury: "CCDKD5G2OPQUCAWODXWR7JPZJWENNZMKQU5E3J6HSPIUY5ZFWC3QWWZN",
  /** Fuente de financiación con la que se marcan todas las donaciones de la pasarela. */
  source: "donaciones-mxt",
  explorerContract: (id: string) => `https://stellar.expert/explorer/testnet/contract/${id}`,
} as const;

/**
 * SHA-256 de un texto: el contrato identifica proyectos y fuentes por su hash, nunca en claro.
 * Usa el SHA-256 de la librería de Stellar y no `crypto.subtle`, que el navegador solo habilita
 * en HTTPS o localhost (desde el celular por la red local no existe).
 */
export async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(hash(new TextEncoder().encode(text)));
}

/** Identificador on-chain de la campaña (el `project` del contrato). */
export const projectId = (campaign: string) => sha256(`mxt:${campaign}`);

/** Identificador on-chain de la fuente "donaciones de la pasarela". */
export const sourceId = () => sha256(TRUWAY.source);

let server: rpc.Server | null = null;

/** Cliente de Stellar RPC (Soroban) compartido. */
export function sorobanRpc(): rpc.Server {
  server ??= new rpc.Server(TRUWAY.rpcUrl);
  return server;
}

export interface Registered {
  hash: string;
  ledger: number;
  elapsedMs: number;
  /** Lo que la campaña tiene ahora de esta fuente, en stroops (lo devuelve `fund`). */
  total: bigint;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Dona `amount` dólares digitales a la campaña: `fund(from, project, source, amount)` en la
 * tesorería de la fundación. El dinero sale de quien dona y el contrato emite `project_funded`.
 */
export async function fundDonation(wallet: Wallet, treasury: string, campaign: string, amount: string): Promise<Registered> {
  const rpcServer = sorobanRpc();
  const call = new Contract(treasury).call(
    "fund",
    new Address(wallet.publicKey).toScVal(),
    nativeToScVal(await projectId(campaign)),
    nativeToScVal(await sourceId()),
    nativeToScVal(toStroops(amount), { type: "i128" }),
  );
  const built = new TransactionBuilder(await rpcServer.getAccount(wallet.publicKey), {
    fee: BASE_FEE,
    networkPassphrase: NETWORK.passphrase,
  })
    .addOperation(call)
    .setTimeout(60)
    .build();
  const prepared = await rpcServer.prepareTransaction(built);
  const signed = TransactionBuilder.fromXDR(await wallet.sign(prepared.toXDR()), NETWORK.passphrase);
  const started = performance.now();
  const sent = await rpcServer.sendTransaction(signed);
  if (sent.status === "ERROR") throw new Error("La red no aceptó el registro de tu donación. Tu dinero no se movió.");
  for (let i = 0; i < 40; i++) {
    const got = await rpcServer.getTransaction(sent.hash);
    if (got.status === rpc.Api.GetTransactionStatus.SUCCESS) {
      return {
        hash: sent.hash,
        ledger: got.ledger,
        elapsedMs: performance.now() - started,
        total: got.returnValue ? BigInt(scValToNative(got.returnValue)) : 0n,
      };
    }
    if (got.status === rpc.Api.GetTransactionStatus.FAILED) {
      throw new Error("El registro en Truway falló. Tu dinero no se movió; inténtalo de nuevo.");
    }
    await sleep(1000);
  }
  throw new Error("La red está tardando en confirmar. Revisa el panel de la fundación en un minuto.");
}

/** Cuenta cualquiera para simular lecturas: simular no firma ni cobra. */
const READER = "GBGS46GSNUBTNWKZ5L6FDEBTJ4DSGMHA6J5PSS6N5ZDJ2OJTBKMFJ4MH";

/** Total donado a la campaña por la pasarela, en stroops: `funds(project, source)` del contrato. */
export async function campaignTotal(treasury: string, campaign: string): Promise<bigint> {
  const rpcServer = sorobanRpc();
  const call = new Contract(treasury).call("funds", nativeToScVal(await projectId(campaign)), nativeToScVal(await sourceId()));
  const tx = new TransactionBuilder(await rpcServer.getAccount(READER), { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
    .addOperation(call)
    .setTimeout(30)
    .build();
  const sim = await rpcServer.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) throw new Error("No pudimos leer el total de la campaña.");
  return BigInt(scValToNative(sim.result.retval));
}

export interface Donation {
  from: string;
  /** Stroops de dólares digitales. */
  amount: bigint;
  at: string;
  txHash: string;
}

/** Ledgers hacia atrás que se consultan: el RPC de testnet guarda unos 7 días de eventos. */
const LOOKBACK_LEDGERS = 100_000; // ≈ 6 días de ledgers de 5 s

const sameBytes = (a: unknown, b: Uint8Array) =>
  a instanceof Uint8Array && a.length === b.length && a.every((x, i) => x === b[i]);

/** El RPC recorre una ventana de ledgers por consulta y devuelve un cursor para seguir. */
const MAX_PAGES = 12;

export interface DonationsPage {
  /** Las más nuevas primero. */
  donations: Donation[];
  /** Último ledger consultado: pásalo como `sinceLedger` para traer solo lo nuevo. */
  latestLedger: number;
}

/**
 * Donaciones de la campaña, leídas de los eventos públicos `project_funded` del contrato.
 * Cualquiera puede repetir esta consulta. Sin `sinceLedger` mira unos 6 días hacia atrás.
 */
export async function campaignDonations(treasury: string, campaign: string, sinceLedger?: number): Promise<DonationsPage> {
  const rpcServer = sorobanRpc();
  const [project, source, latest] = await Promise.all([projectId(campaign), sourceId(), rpcServer.getLatestLedger()]);
  const filters: rpc.Api.EventFilter[] = [
    {
      type: "contract",
      contractIds: [treasury],
      topics: [[nativeToScVal("project_funded", { type: "symbol" }).toXDR("base64"), nativeToScVal(project).toXDR("base64")]],
    },
  ];
  const events: rpc.Api.EventResponse[] = [];
  let res = await rpcServer.getEvents({
    startLedger: Math.max(1, sinceLedger ?? latest.sequence - LOOKBACK_LEDGERS),
    filters,
    limit: 200,
  });
  events.push(...res.events);
  for (let page = 1; page < MAX_PAGES && res.cursor; page++) {
    const cursor = res.cursor;
    res = await rpcServer.getEvents({ cursor, filters, limit: 200 });
    events.push(...res.events);
    if (res.cursor === cursor) break;
  }
  const donations = events
    .map((e) => ({ e, v: scValToNative(e.value) as { from: string; amount: bigint; source: Uint8Array } }))
    .filter(({ v }) => sameBytes(v.source, source))
    .map(({ e, v }) => ({ from: v.from, amount: BigInt(v.amount), at: e.ledgerClosedAt, txHash: e.txHash }))
    .reverse();
  return { donations, latestLedger: latest.sequence };
}
