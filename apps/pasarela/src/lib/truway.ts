import { rpc } from "@stellar/stellar-sdk";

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

/** SHA-256 de un texto: el contrato identifica proyectos y fuentes por su hash, nunca en claro. */
export async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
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
