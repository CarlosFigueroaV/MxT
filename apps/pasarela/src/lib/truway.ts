import { Address, BASE_FEE, Contract, TransactionBuilder, hash, nativeToScVal, rpc, scValToNative, type xdr } from "@stellar/stellar-sdk";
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
  // Abre la pestaña de eventos: ahí se ve cada `project_funded`, el registro de cada donación.
  explorerContract: (id: string) => `https://stellar.expert/explorer/testnet/contract/${id}?filter=events`,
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

/**
 * Código (WASM) de budget-treasury que se acepta, por su SHA-256: v0.4 en deployments/testnet.json.
 * El enlace no es confiable y podría apuntar a otro contrato que, al simular `fund()`, pida mover
 * más dinero del que se muestra; por eso solo se dona a tesorerías que corren este código.
 */
export const CURRENT_TREASURY_WASM = "183dd156444f4bd3a6073702e1eaf7df42ba4ec5720997429ab5cd793c6262ca";
export const OFFICIAL_TREASURY_WASM = new Set([CURRENT_TREASURY_WASM]);

export const NOT_OFFICIAL_TREASURY =
  "Este enlace apunta a una tesorería que no es de Truway. Por seguridad no se puede donar con él.";

const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const checkedTreasuries = new Map<string, boolean>();

/**
 * true si `treasury` corre el código oficial de budget-treasury. Un contrato que no existe, o un
 * contrato de activo (SAC), no lo es. Si la red falla lanza un error, porque no es lo mismo.
 */
export async function isOfficialTreasury(treasury: string): Promise<boolean> {
  const known = checkedTreasuries.get(treasury);
  if (known !== undefined) return known;
  let ok: boolean;
  try {
    const wasm = await sorobanRpc().getContractWasmByContractId(treasury);
    ok = OFFICIAL_TREASURY_WASM.has(toHex(new Uint8Array(hash(wasm))));
  } catch (e) {
    const message = String((e as { message?: unknown } | undefined)?.message ?? e);
    if (!/Could not obtain contract|Stellar Asset Contract/i.test(message)) {
      throw new Error("No pudimos verificar la tesorería de la fundación. Revisa tu internet e inténtalo de nuevo.");
    }
    ok = false;
  }
  checkedTreasuries.set(treasury, ok);
  return ok;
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
  if (!(await isOfficialTreasury(treasury))) throw new Error(NOT_OFFICIAL_TREASURY);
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

/** Lectura del contrato sin firmar ni cobrar: se simula y se devuelve el valor ya convertido. */
async function readTreasury(treasury: string, method: string, ...args: xdr.ScVal[]): Promise<unknown> {
  const rpcServer = sorobanRpc();
  const tx = new TransactionBuilder(await rpcServer.getAccount(READER), { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
    .addOperation(new Contract(treasury).call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await rpcServer.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) throw new Error("No pudimos leer el total de la campaña.");
  return scValToNative(sim.result.retval);
}

/** La "línea de presupuesto" con la que la fundación retira lo recaudado de una campaña. */
export const WITHDRAW_LINE = "retiro";
export const withdrawLineId = () => sha256(`mxt:${WITHDRAW_LINE}`);

/** Lo que la campaña tiene ahora en la tesorería, en stroops: `funds(project, source)` del contrato. */
export async function campaignBalance(treasury: string, campaign: string): Promise<bigint> {
  return BigInt((await readTreasury(treasury, "funds", nativeToScVal(await projectId(campaign)), nativeToScVal(await sourceId()))) as bigint);
}

/** Lo que la fundación ya retiró de la campaña, en stroops: lo pagado de su línea de retiro. */
export async function campaignWithdrawn(treasury: string, campaign: string): Promise<bigint> {
  const line = await readTreasury(treasury, "line", nativeToScVal(await projectId(campaign)), nativeToScVal(await withdrawLineId()), nativeToScVal(await sourceId()));
  const paid = typeof line === "object" && line !== null ? (line as { paid?: unknown }).paid : undefined;
  return typeof paid === "bigint" ? paid : 0n;
}

/** Total donado a la campaña, en stroops. Lo que se retira sigue contando: la meta no baja al retirar. */
export async function campaignTotal(treasury: string, campaign: string): Promise<bigint> {
  const [balance, withdrawn] = await Promise.all([campaignBalance(treasury, campaign), campaignWithdrawn(treasury, campaign)]);
  return balance + withdrawn;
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
