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
  /** Saldo de COP disponible al llamar; por defecto suficiente para la conversión. */
  copBalance: "19400",
}));

vi.mock("./network", async (orig) => ({
  ...(await orig<typeof import("./network")>()),
  horizon: () => ({
    loadAccount: async (pk: string) => {
      const acc = horizonMock.accounts.get(pk) ?? { id: pk, sequence: "100" };
      const balances = [
        { asset_code: "USDC", asset_issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5", balance: horizonMock.submitted.length ? horizonMock.usdcAfter : horizonMock.usdcBalance },
        { asset_code: "COP", asset_issuer: "GANBN4BRF5IAQOXVAPJ2GW6ZGWMZF6NMJR3DL2SJWE4ZHTUWILWTAUPD", balance: horizonMock.copBalance },
      ];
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
import { convertCopToUsdc, usdcToRegister } from "./cop-to-usdc";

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
  horizonMock.copBalance = "19400";
  wallet.sign.mockClear();
});

describe("convertir COP de Pollar a USDC", () => {
  it("si no hay ruta en el mercado, lo dice sin jerga", async () => {
    await expect(convertCopToUsdc(wallet, "20000")).rejects.toThrow(/no.*ruta|no.*mercado|no.*cambio/i);
  });

  it("si Horizon se cae al buscar la ruta, lo dice y no envía nada", async () => {
    horizonMock.shouldFailPaths = true;
    await expect(convertCopToUsdc(wallet, "20000")).rejects.toThrow(/red|conexi/i);
    expect(horizonMock.submitted).toHaveLength(0);
  });

  it("si la cuenta aún no tiene COP, lo dice y espera (no manda una tx que va a fallar)", async () => {
    horizonMock.copBalance = "0";
    await expect(convertCopToUsdc(wallet, "20000")).rejects.toThrow(/aún no te llegó|espera/i);
    expect(horizonMock.submitted).toHaveLength(0);
  });

  it("convierte el COP pedido para que coincida con lo que la persona ve en el recibo", async () => {
    horizonMock.paths = [{ destination_amount: "23.9987025", path: [{ asset_type: "native" }] }];
    horizonMock.copBalance = "20000"; // saldo justo
    horizonMock.usdcAfter = "23.9987025";
    const got = await convertCopToUsdc(wallet, "20000");
    expect(got.cop).toBe("20000");
  });

  it("si el saldo real es menor que lo pedido (comisión), convierte lo que llegó para no fallar", async () => {
    horizonMock.paths = [{ destination_amount: "23.0987025", path: [] }];
    horizonMock.copBalance = "19400"; // Pollar cobró 600 de comisión
    horizonMock.usdcAfter = "23.0987025";
    const got = await convertCopToUsdc(wallet, "20000");
    expect(got.cop).toBe("19400");
  });

  it("si la cuenta tiene COP de pagos anteriores, solo convierte lo pedido esta vez (no acumula)", async () => {
    horizonMock.paths = [{ destination_amount: "11.9500000", path: [] }];
    horizonMock.copBalance = "58200"; // tres pagos previos de 19.400 cada uno
    horizonMock.usdcAfter = "11.9500000";
    const got = await convertCopToUsdc(wallet, "10000");
    expect(got.cop).toBe("10000"); // no 58200
  });

  it("registra el monto real recibido, no el cotizado, cuando varían por el precio del momento", async () => {
    horizonMock.paths = [{ destination_amount: "24.0000000", path: [] }];
    horizonMock.usdcAfter = "23.5000000";
    const got = await convertCopToUsdc(wallet, "20000");
    expect(got.usdc).toBe("23.5000000");
  });

  it("devuelve el hash del comprobante", async () => {
    horizonMock.paths = [{ destination_amount: "24.0000000", path: [] }];
    horizonMock.usdcAfter = "24.0000000";
    const got = await convertCopToUsdc(wallet, "20000");
    expect(got.hash).toBe("h-ok");
  });

  it("si Horizon lanza pero el saldo sí subió (504/timeout con la tx ya en la red), no se rinde", async () => {
    horizonMock.paths = [{ destination_amount: "24.0000000", path: [] }];
    horizonMock.submitThrows = true;
    horizonMock.usdcAfter = "23.5000000";
    const got = await convertCopToUsdc(wallet, "20000");
    expect(got.usdc).toBe("23.5000000");
  });

  it("si Horizon lanza y el saldo no subió, lo dice y no finge éxito", async () => {
    horizonMock.paths = [{ destination_amount: "24.0000000", path: [] }];
    horizonMock.submitThrows = true;
    horizonMock.usdcAfter = "0";
    await expect(convertCopToUsdc(wallet, "20000")).rejects.toThrow(/no aceptó|dinero sigue/i);
  });
});

describe("cuánto se registra en Truway", () => {
  it("si el mercado de prueba entrega de más, registra el equivalente de los pesos con la TRM", () => {
    // $4.550 a la TRM de $3.523,12 son 1,29 dólares, aunque el mercado de testnet entregó 10,92.
    expect(usdcToRegister("4550", "10.9200000", "3523.12")).toBe("1.291469");
  });

  it("si el mercado entrega menos que el equivalente, registra lo que llegó", () => {
    expect(usdcToRegister("4550", "1.0000000", "3523.12")).toBe("1");
  });

  it("los pesos de una donación completa del sandbox ($19.400) dan 5,51 dólares", () => {
    expect(usdcToRegister("19400", "48.1000000", "3523.12")).toBe("5.5064829");
  });
});

void POLLAR;
void nativeToScVal; void scValToNative; void xdr;
