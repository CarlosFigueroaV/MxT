// @vitest-environment happy-dom
import { Keypair, nativeToScVal, scValToNative, xdr } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const horizonMock = vi.hoisted(() => ({
  accounts: new Map<string, { id: string; sequence: string }>(),
  paths: [] as unknown[],
  submitted: [] as unknown[],
  shouldFailPaths: false,
  /** Si es verdadero, `submitTransaction` lanza. Simula HTTP 504, timeout, etc. */
  submitThrows: false,
  /** Saldo de USDC antes de convertir; sube a `usdcAfter` tras `submitTransaction`, como en la red real. */
  usdcBalance: "0",
  usdcAfter: "0",
}));

vi.mock("./network", async (orig) => ({
  ...(await orig<typeof import("./network")>()),
  horizon: () => ({
    loadAccount: async (pk: string) => {
      const acc = horizonMock.accounts.get(pk) ?? { id: pk, sequence: "100" };
      const balances = [{ asset_code: "USDC", asset_issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5", balance: horizonMock.submitted.length ? horizonMock.usdcAfter : horizonMock.usdcBalance }];
      return { ...acc, balances, accountId: () => pk, sequenceNumber: () => "100", incrementSequenceNumber: () => undefined };
    },
    strictSendPaths: () => ({
      call: async () => {
        if (horizonMock.shouldFailPaths) throw new Error("red caída");
        return { records: horizonMock.paths };
      },
    }),
    submitTransaction: async (tx: unknown) => {
      horizonMock.submitted.push(tx);
      if (horizonMock.submitThrows) throw new Error("504 Gateway Timeout");
      return { hash: "h-ok", successful: true };
    },
  }),
}));

import { POLLAR } from "./pollar";
import { convertCopToUsdc } from "./cop-to-usdc";

const kp = Keypair.random();
const wallet = { kind: "demo" as const, publicKey: kp.publicKey(), sign: vi.fn(async (xdr: string) => xdr) };

beforeEach(() => {
  horizonMock.accounts.clear();
  horizonMock.accounts.set(wallet.publicKey, { id: wallet.publicKey, sequence: "100" });
  horizonMock.paths = [];
  horizonMock.submitted = [];
  horizonMock.shouldFailPaths = false;
  horizonMock.submitThrows = false;
  horizonMock.usdcBalance = "0";
  horizonMock.usdcAfter = "0";
  wallet.sign.mockClear();
});

describe("convertir COP de Pollar a USDC", () => {
  it("si no hay ruta en el mercado, lo dice sin jerga", async () => {
    await expect(convertCopToUsdc(wallet, "10000")).rejects.toThrow(/no.*ruta|no.*mercado|no.*cambio/i);
  });

  it("si Horizon se cae, lo dice y no envía nada", async () => {
    horizonMock.shouldFailPaths = true;
    await expect(convertCopToUsdc(wallet, "10000")).rejects.toThrow(/red|conexi/i);
    expect(horizonMock.submitted).toHaveLength(0);
  });

  it("usa la mejor ruta disponible y firma una sola transacción", async () => {
    horizonMock.paths = [
      { destination_amount: "23.9987025", path: [{ asset_type: "native" }] },
      { destination_amount: "20.0000000", path: [] },
    ];
    horizonMock.usdcAfter = "23.9987025";
    const got = await convertCopToUsdc(wallet, "10000");
    expect(got.usdc).toBe("23.9987025");
    expect(wallet.sign).toHaveBeenCalledOnce();
    expect(horizonMock.submitted).toHaveLength(1);
  });

  it("registra el monto real recibido, no el cotizado, cuando varían por el precio del momento", async () => {
    horizonMock.paths = [{ destination_amount: "24.0000000", path: [] }];
    horizonMock.usdcAfter = "23.5000000";
    const got = await convertCopToUsdc(wallet, "10000");
    expect(got.usdc).toBe("23.5000000");
  });

  it("devuelve el hash del comprobante y el COP gastado", async () => {
    horizonMock.paths = [{ destination_amount: "24.0000000", path: [] }];
    horizonMock.usdcAfter = "24.0000000";
    const got = await convertCopToUsdc(wallet, "10000");
    expect(got.hash).toBe("h-ok");
    expect(got.cop).toBe("10000");
  });

  it("si Horizon lanza pero el saldo sí subió (504/timeout con la tx ya en la red), no se rinde", async () => {
    horizonMock.paths = [{ destination_amount: "24.0000000", path: [] }];
    horizonMock.submitThrows = true;
    horizonMock.usdcAfter = "23.5000000";
    const got = await convertCopToUsdc(wallet, "10000");
    expect(got.usdc).toBe("23.5000000");
  });

  it("si Horizon lanza y el saldo no subió, lo dice y no finge éxito", async () => {
    horizonMock.paths = [{ destination_amount: "24.0000000", path: [] }];
    horizonMock.submitThrows = true;
    horizonMock.usdcAfter = "0";
    await expect(convertCopToUsdc(wallet, "10000")).rejects.toThrow(/no aceptó|dinero sigue/i);
  });
});

void POLLAR;
void nativeToScVal; void scValToNative; void xdr;
