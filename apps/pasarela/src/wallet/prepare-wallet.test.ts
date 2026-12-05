import { beforeEach, describe, expect, it, vi } from "vitest";
import { USDC_ISSUER } from "../lib/network";
import { prepareWallet } from "./prepare-wallet";
import type { Wallet } from "./types";

const KEY = "GBGS46GSNUBTNWKZ5L6FDEBTJ4DSGMHA6J5PSS6N5ZDJ2OJTBKMFJ4MH";

const m = vi.hoisted(() => ({
  loadAccount: vi.fn(),
  submitTransaction: vi.fn(),
}));
vi.mock("../lib/network", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/network")>()),
  horizon: () => ({ loadAccount: m.loadAccount, submitTransaction: m.submitTransaction }),
}));

const sign = vi.fn(async (xdr: string) => xdr);
const wallet: Wallet = { kind: "freighter", publicKey: KEY, sign };
const usdcLine = (balance: string) => ({ asset_type: "credit_alphanum4", asset_code: "USDC", asset_issuer: USDC_ISSUER, balance });
const account = (balances: unknown[]) => ({ balances, accountId: () => KEY, sequenceNumber: () => "1", incrementSequenceNumber: () => undefined });
const notFound = () => Object.assign(new Error("Not Found"), { response: { status: 404 } });

beforeEach(() => {
  m.loadAccount.mockReset();
  m.submitTransaction.mockReset().mockResolvedValue({ hash: "x" });
  sign.mockClear();
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true })));
});

describe("preparar la billetera de quien dona", () => {
  it("una cuenta lista (con dólares digitales activados y saldo) no necesita nada", async () => {
    m.loadAccount.mockResolvedValue(account([{ asset_type: "native", balance: "100" }, usdcLine("50")]));
    await prepareWallet(wallet, "USDC", "12.5");
    expect(fetch).not.toHaveBeenCalled();
    expect(sign).not.toHaveBeenCalled();
  });

  it("si la cuenta no existe en la red de pruebas, le pide saldo de prueba y la activa", async () => {
    m.loadAccount.mockRejectedValueOnce(notFound()).mockResolvedValue(account([{ asset_type: "native", balance: "10000" }]));
    await prepareWallet(wallet, "XLM", "12.5");
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining(`addr=${KEY}`));
    expect(sign).toHaveBeenCalledOnce();
    expect(m.submitTransaction).toHaveBeenCalledOnce();
  });

  it("si solo falta activar los dólares digitales, firma esa activación con la billetera", async () => {
    m.loadAccount.mockResolvedValue(account([{ asset_type: "native", balance: "100" }]));
    await prepareWallet(wallet, "XLM", "12.5");
    expect(fetch).not.toHaveBeenCalled();
    expect(sign).toHaveBeenCalledOnce();
    expect(m.submitTransaction).toHaveBeenCalledOnce();
  });

  it("si Friendbot falla lo explica", async () => {
    m.loadAccount.mockRejectedValue(notFound());
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false })));
    await expect(prepareWallet(wallet, "XLM", "12.5")).rejects.toThrow("saldo de prueba");
  });

  it("donar en dólares digitales sin saldo suficiente sugiere donar con lumens", async () => {
    m.loadAccount.mockResolvedValue(account([{ asset_type: "native", balance: "100" }, usdcLine("3")]));
    await expect(prepareWallet(wallet, "USDC", "12.5")).rejects.toThrow("lumens");
  });

  it("sin dólares digitales activados, avisa que elija lumens antes de pedir ninguna firma", async () => {
    m.loadAccount.mockRejectedValueOnce(notFound()).mockResolvedValue(account([{ asset_type: "native", balance: "10000" }]));
    await expect(prepareWallet(wallet, "USDC", "12.5")).rejects.toThrow("lumens");
    expect(fetch).toHaveBeenCalledOnce();
    expect(sign).not.toHaveBeenCalled();
    expect(m.submitTransaction).not.toHaveBeenCalled();
  });

  it("donar con lumens no exige saldo en dólares digitales", async () => {
    m.loadAccount.mockResolvedValue(account([{ asset_type: "native", balance: "100" }, usdcLine("0")]));
    await expect(prepareWallet(wallet, "XLM", "12.5")).resolves.toBeUndefined();
  });

  it("un error de red que no es 'cuenta inexistente' no se disfraza", async () => {
    m.loadAccount.mockRejectedValue(new Error("sin red"));
    await expect(prepareWallet(wallet, "USDC", "1")).rejects.toThrow("sin red");
  });
});
