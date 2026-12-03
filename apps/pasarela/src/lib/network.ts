import { Asset, Horizon, Networks } from "@stellar/stellar-sdk";

// Solo red de pruebas. Pasar a mainnet exige revisar llaves, emisores y textos de la UI.
export const NETWORK = {
  name: "testnet",
  label: "Red de pruebas",
  passphrase: Networks.TESTNET,
  horizonUrl: "https://horizon-testnet.stellar.org",
  friendbotUrl: "https://friendbot.stellar.org",
  explorerTx: (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`,
  explorerAccount: (id: string) => `https://stellar.expert/explorer/testnet/account/${id}`,
} as const;

/** USDC de prueba de Circle en testnet (el mismo que usa budget-treasury, deployments/testnet.json). */
export const USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";

export type AssetId = "USDC" | "XLM";

export interface AssetInfo {
  id: AssetId;
  /** Nombre para personas que no conocen cripto. */
  name: string;
  /** Código corto, siempre después del nombre. */
  code: string;
  hint: string;
  color: string;
  stable: boolean;
  asset: () => Asset;
}

export const ASSETS: Record<AssetId, AssetInfo> = {
  USDC: {
    id: "USDC",
    name: "Dólares digitales",
    code: "USDC",
    hint: "Siempre valen 1 dólar",
    color: "#4C7DFF",
    stable: true,
    asset: () => new Asset("USDC", USDC_ISSUER),
  },
  XLM: {
    id: "XLM",
    name: "Lumens",
    code: "XLM",
    hint: "La moneda de Stellar; su precio cambia",
    color: "#C6F432",
    stable: false,
    asset: () => Asset.native(),
  },
};

export function isAssetId(value: unknown): value is AssetId {
  return value === "USDC" || value === "XLM";
}

let server: Horizon.Server | null = null;

/** Cliente de Horizon compartido. */
export function horizon(): Horizon.Server {
  server ??= new Horizon.Server(NETWORK.horizonUrl);
  return server;
}
