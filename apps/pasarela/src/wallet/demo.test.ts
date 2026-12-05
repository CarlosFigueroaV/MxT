// @vitest-environment happy-dom
import { Account, Transaction, TransactionBuilder, Keypair } from "@stellar/stellar-sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NETWORK } from "../lib/network";
import { createDemo, restoreDemo, type DemoStep } from "./demo";

const submitted = vi.hoisted(() => ({ txs: [] as unknown[] }));

vi.mock("../lib/network", async (importOriginal) => {
  const original = await importOriginal<typeof import("../lib/network")>();
  return {
    ...original,
    horizon: () => ({
      loadAccount: async (id: string) => new Account(id, "5"),
      submitTransaction: async (tx: unknown) => {
        submitted.txs.push(tx);
        return { hash: "h", ledger: 1 };
      },
    }),
  };
});

beforeEach(() => {
  sessionStorage.clear();
  submitted.txs = [];
});
afterEach(() => vi.unstubAllGlobals());

describe("cuenta de prueba", () => {
  it("la fundación: Friendbot, activa dólares digitales y queda guardada en la pestaña", async () => {
    const friendbot = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", friendbot);
    const steps: DemoStep[] = [];
    const wallet = await createDemo("cobrar", (s) => steps.push(s));
    expect(steps).toEqual(["crear", "fondear", "activar", "listo"]);
    expect(friendbot).toHaveBeenCalledWith(`${NETWORK.friendbotUrl}/?addr=${wallet.publicKey}`);
    const tx = submitted.txs[0] as Transaction;
    expect(tx.operations.map((o) => o.type)).toEqual(["changeTrust"]);
    expect(restoreDemo("cobrar")?.publicKey).toBe(wallet.publicKey);
    expect(restoreDemo("pagar")).toBeNull();
  });

  it("quien dona además cambia 100 lumens a dólares digitales", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
    const wallet = await createDemo("pagar", () => undefined);
    const tx = submitted.txs[0] as Transaction;
    expect(tx.operations.map((o) => o.type)).toEqual(["changeTrust", "pathPaymentStrictSend"]);
    expect(tx.operations[1]).toMatchObject({ sendAmount: "100.0000000", destination: wallet.publicKey });
  });

  it("si Friendbot falla no guarda nada y lo dice", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    await expect(createDemo("cobrar", () => undefined)).rejects.toThrow("No pudimos darte saldo de prueba");
    expect(restoreDemo("cobrar")).toBeNull();
  });

  it("la cuenta restaurada firma transacciones de testnet", async () => {
    const kp = Keypair.random();
    sessionStorage.setItem("mxt.demo.pagar", kp.secret());
    const wallet = restoreDemo("pagar")!;
    const tx = new TransactionBuilder(new Account(kp.publicKey(), "1"), { fee: "100", networkPassphrase: NETWORK.passphrase }).setTimeout(30).build();
    const signed = TransactionBuilder.fromXDR(await wallet.sign(tx.toXDR()), NETWORK.passphrase);
    expect(signed.signatures).toHaveLength(1);
    expect(wallet.kind).toBe("demo");
  });
});
