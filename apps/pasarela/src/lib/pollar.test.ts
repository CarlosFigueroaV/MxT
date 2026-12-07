// @vitest-environment happy-dom
import { Account, Asset, BASE_FEE, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const wallet = { kind: "demo" as const, publicKey: Keypair.random().publicKey(), sign: vi.fn(async (xdr: string) => xdr) };

/**
 * Mockeamos `horizon()` para que `ensureCopTrustline` encuentre la línea ya puesta y salga sin tocar
 * la red. Así los tests siguen enfocados en SEP-10 y el flujo del depósito, no en abrir trustlines.
 */
vi.mock("./network", async (orig) => ({
  ...(await orig<typeof import("./network")>()),
  horizon: () => ({
    serverURL: "https://horizon-testnet.stellar.org/",
    loadAccount: async () => ({
      balances: [{ asset_type: "credit_alphanum4", asset_code: "COP", asset_issuer: "GANBN4BRF5IAQOXVAPJ2GW6ZGWMZF6NMJR3DL2SJWE4ZHTUWILWTAUPD", balance: "0" }],
    }),
  }),
}));

import { POLLAR, startDeposit, waitForCop } from "./pollar";

const NET = "Test SDF Network ; September 2015";
/** Un XDR válido para que `new Transaction(xdr, passphrase)` lo acepte en las pruebas. */
const challengeXdr = (): string =>
  new TransactionBuilder(new Account(Keypair.random().publicKey(), "0"), { fee: BASE_FEE, networkPassphrase: NET })
    .addOperation(Operation.manageData({ name: "auth", value: "x" }))
    .setTimeout(300).build().toXDR();

beforeEach(() => {
  vi.restoreAllMocks();
  wallet.sign.mockClear();
});

describe("iniciar depósito en Pollar", () => {
  it("autentica con SEP-10 y pide la URL interactiva del depósito", async () => {
    const fetchMock = vi.fn()
      // SEP-10 reto
      .mockResolvedValueOnce(new Response(JSON.stringify({
        transaction: challengeXdr(),
        network_passphrase: NET,
      }), { status: 200 }))
      // SEP-10 token
      .mockResolvedValueOnce(new Response(JSON.stringify({ token: "jwt-de-prueba" }), { status: 200 }))
      // SEP-24 depósito
      .mockResolvedValueOnce(new Response(JSON.stringify({
        type: "interactive_customer_info_needed",
        url: "https://sandbox-anchor.pollar.xyz/interactive/abc?token=xyz",
        id: "abc-123",
      }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    // Firmar devuelve el mismo XDR (simulación); la firma real no importa en esta prueba.
    const got = await startDeposit(wallet, "10000");
    expect(got.url).toContain("sandbox-anchor.pollar.xyz/interactive/");
    expect(got.id).toBe("abc-123");
    expect(fetchMock.mock.calls[0]?.[0]).toContain("/auth?account=" + wallet.publicKey);
    expect(fetchMock.mock.calls[2]?.[0]).toContain("/transfer24/transactions/deposit/interactive");
    expect(wallet.sign).toHaveBeenCalledOnce();
  });

  it("si el ancla no deja autenticar, avisa en español sin jerga técnica", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response("caído", { status: 503 })));
    await expect(startDeposit(wallet, "10000")).rejects.toThrow(/sandbox|disponible|intenta/i);
  });

  it("si la conexión con el ancla se corta, no muestra «Failed to fetch» sino un mensaje claro", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(startDeposit(wallet, "10000")).rejects.toThrow("El sandbox de Pollar no está disponible");
  });

  it("rechaza montos fuera del rango del sandbox (4.000 a 20.000 COP)", async () => {
    vi.stubGlobal("fetch", vi.fn());
    await expect(startDeposit(wallet, "3000")).rejects.toThrow(/entre 4\.000 y 20\.000/);
    await expect(startDeposit(wallet, "25000")).rejects.toThrow(/entre 4\.000 y 20\.000/);
  });
});

describe("esperar a que llegue el COP", () => {
  const COP = new Asset("COP", POLLAR.copIssuer);

  it("vuelve con el saldo nuevo de COP cuando sube", async () => {
    const balances = [
      [{ asset_type: "credit_alphanum4", asset_code: "COP", asset_issuer: COP.issuer, balance: "0.0000000" }],
      [{ asset_type: "credit_alphanum4", asset_code: "COP", asset_issuer: COP.issuer, balance: "9600.0000000" }],
    ];
    const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ balances: balances.shift() ?? [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const got = await waitForCop(wallet.publicKey, "0", { pollMs: 5, maxTries: 10 });
    expect(got).toBe("9600.0000000");
  });

  it("si la red se corta un momento (pestaña en segundo plano en el celular), sigue esperando", async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        balances: [{ asset_type: "credit_alphanum4", asset_code: "COP", asset_issuer: COP.issuer, balance: "19400.0000000" }],
      }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(waitForCop(wallet.publicKey, "0", { pollMs: 1, maxTries: 5 })).resolves.toBe("19400.0000000");
  });

  it("si el tiempo se agota, avisa que el pago no llegó", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ balances: [] }), { status: 200 })));
    await expect(waitForCop(wallet.publicKey, "0", { pollMs: 1, maxTries: 3 })).rejects.toThrow(/no llegó|no ha llegado/i);
  });

  it("si Pollar dice 'completed', pregunta en seguida el saldo y no espera al siguiente intento", async () => {
    // Dos consultas en paralelo por cada intento: saldo y SEP-24.
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("horizon-testnet")) return new Response(JSON.stringify({ balances: [{ asset_type: "credit_alphanum4", asset_code: "COP", asset_issuer: COP.issuer, balance: "0" }] }), { status: 200 });
      if (url.includes("transfer24/transaction?id=")) return new Response(JSON.stringify({ transaction: { status: "completed" } }), { status: 200 });
      return new Response("not found", { status: 404 });
    });
    // El saldo sube en la segunda consulta tras "completed"; así validamos que el segundo loop lo encuentra.
    let calls = 0;
    const saldoSubido = "9600.0000000";
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes("transfer24/transaction?id=")) return new Response(JSON.stringify({ transaction: { status: "completed" } }), { status: 200 });
      if (url.includes("horizon-testnet")) {
        calls++;
        const bal = calls > 1 ? saldoSubido : "0";
        return new Response(JSON.stringify({ balances: [{ asset_type: "credit_alphanum4", asset_code: "COP", asset_issuer: COP.issuer, balance: bal }] }), { status: 200 });
      }
      return new Response("not found", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const got = await waitForCop(wallet.publicKey, "0", { pollMs: 50, maxTries: 3, depositId: "abc", token: "jwt" });
    expect(got).toBe(saldoSubido);
  });

  it("si Pollar marca el depósito como fallido (p. ej. tope diario superado), avisa de inmediato sin esperar al tiempo límite", async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("transfer24/transaction?id=")) {
        return new Response(JSON.stringify({ transaction: { status: "error", message: "Superaste el tope diario de COP 80000.00 para esta cuenta" } }), { status: 200 });
      }
      return new Response(JSON.stringify({ balances: [] }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const start = Date.now();
    await expect(waitForCop(wallet.publicKey, "0", { pollMs: 5000, maxTries: 300, depositId: "abc", token: "jwt" }))
      .rejects.toThrow("Superaste el tope diario de COP 80000.00 para esta cuenta");
    expect(Date.now() - start).toBeLessThan(500);
  });
});
